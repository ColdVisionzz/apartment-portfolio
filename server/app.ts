import { serveStatic } from '@hono/node-server/serve-static'
import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { compress } from 'hono/compress'
import { secureHeaders } from 'hono/secure-headers'
import { monthBefore, stockholm, type Activity } from './days.ts'
import { LIMITS, tooLong } from './limits.ts'

export interface Parts {
  fetch: typeof fetch
  /** Milliseconds, like Date.now. */
  clock: () => number
  env: Record<string, string | undefined>
  /** Never gets the webhook URL, a token or an account's name. Gets the text of a note only in development without a webhook. */
  log: (line: string) => void
  /** The built site. Left out in vite dev, where Vite serves the files. */
  dist?: string
}

export interface Weather {
  temperature: number | null; code: number | null; wind: number | null; isDay: boolean | null
  sunrise: string | null; sunset: string | null; state: 'live' | 'stale' | 'none'
}

const MINUTE = 60_000
const FORECAST = 'https://api.open-meteo.com/v1/forecast?latitude=59.33&longitude=18.07&current=temperature_2m,weather_code,wind_speed_10m,is_day&daily=sunrise,sunset&timezone=Europe/Stockholm'

export function createApp(parts: Parts) {
  const app = new Hono()
  // An error's message can contain the webhook URL, so only its name is written down.
  app.onError((e, c) => { parts.log(`${c.req.path}: ${e.name}`); return c.json({ ok: false, error: 'Something broke.' }, 500) })
  if (parts.dist) safe(app)
  app.use('/api/*', async (c, next) => { await next(); c.header('Cache-Control', 'no-store') })
  const weather = weatherSource(parts)
  app.get('/api/weather', async c => c.json(await weather()))
  const activity = activitySource(parts)
  app.get('/api/activity', async c => c.json(await activity()))
  noteRoute(app, parts)
  app.all('/api/*', c => c.json({ ok: false, error: 'Not found.' }, 404))
  if (parts.dist) site(app, parts.dist)
  return app
}

// ---------- weather ----------

function weatherSource({ fetch, clock, log }: Parts) {
  let last: Omit<Weather, 'state'> | null = null, heard = -Infinity, fresh = false, askAgain = -Infinity
  let asking: Promise<void> | null = null

  async function ask() {
    try {
      const r = await fetch(FORECAST, { signal: AbortSignal.timeout(5000) })
      if (!r.ok) throw new Error(`status ${r.status}`)
      last = readForecast(await r.json())
      heard = clock()
      fresh = true
      askAgain = clock() + 15 * MINUTE
    } catch (e) {
      log(`weather: ${e instanceof Error ? e.message : 'failed'}`)
      fresh = false
      askAgain = clock() + MINUTE
    }
  }

  return async (): Promise<Weather> => {
    if (clock() >= askAgain) await (asking ??= ask().finally(() => { asking = null }))
    if (last && clock() - heard < 3 * 60 * MINUTE) return { ...last, state: fresh ? 'live' : 'stale' }
    return { temperature: null, code: null, wind: null, isDay: null, sunrise: null, sunset: null, state: 'none' }
  }
}

function readForecast(json: any) {
  const now = json?.current, sunrise = json?.daily?.sunrise?.[0], sunset = json?.daily?.sunset?.[0]
  const number = (v: unknown, min: number, max: number) => typeof v === 'number' && v >= min && v <= max
  const time = (v: unknown) => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?$/.test(v)
  if (!number(now?.temperature_2m, -70, 70) || !number(now.weather_code, 0, 99) || !number(now.wind_speed_10m, 0, 500)
    || (now.is_day !== 0 && now.is_day !== 1) || !time(sunrise) || !time(sunset)) throw new Error('unexpected answer')
  return {
    temperature: now.temperature_2m as number, code: now.weather_code as number, wind: now.wind_speed_10m as number,
    isDay: now.is_day === 1, sunrise: sunrise as string, sunset: sunset as string,
  }
}

// ---------- contributions on GitHub ----------

const GITHUB = 'https://api.github.com/graphql'
const CONTRIBUTIONS = 'query($login: String!, $from: DateTime!, $to: DateTime!) { user(login: $login) { contributionsCollection(from: $from, to: $to) { contributionCalendar { weeks { contributionDays { date contributionCount } } } } } }'

/** Contributions per day, summed over all accounts. Only dates and sums leave this function: no account names, and nothing GitHub says goes in the log. */
function activitySource({ fetch, clock, env, log }: Parts) {
  const accounts = (env.GITHUB_LOGINS ?? '').split(',').map(login => login.trim())
    .map((login, i) => ({ login, token: (env[`GITHUB_TOKEN_${i + 1}`] || env.GITHUB_TOKEN)?.trim() })).filter(a => a.login) // the number is the place in the list, also after an empty one
  const ready = accounts.length > 0 && accounts.every(a => a.token)
  if (accounts.length && !ready) log('activity: an account has no token')
  let last: Activity['days'] | null = null, fresh = false, askAgain = -Infinity, asked = '' // the day it was last asked
  let asking: Promise<void> | null = null

  async function count({ login, token }: (typeof accounts)[number], first: string, today: string) {
    const r = await fetch(GITHUB, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'wall-calendar' },
      body: JSON.stringify({ query: CONTRIBUTIONS, variables: { login, from: `${first}T00:00:00Z`, to: `${today}T23:59:59Z` } }),
    })
    if (!r.ok) throw new Refused(`status ${r.status}`)
    return readDays(await r.json(), first, today)
  }

  async function ask(today: string) {
    asked = today
    try {
      const first = `${monthBefore(today.slice(0, 7))}-01`
      // One account missing would make every sum too small, so then there is no new answer at all.
      const all = await Promise.all(accounts.map(a => count(a, first, today)))
      last = all[0].map(({ date }, i) => ({ date, total: all.reduce((sum, days) => sum + days[i].total, 0) }))
      fresh = true
      askAgain = clock() + 60 * MINUTE
    } catch (e) {
      log(`activity: ${e instanceof Refused ? e.message : e instanceof Error ? e.name : 'failed'}`) // another error's message could hold anything
      fresh = false
      askAgain = clock() + MINUTE
    }
  }

  return async (): Promise<Activity> => {
    if (ready && (clock() >= askAgain || asked !== stockholm(clock()))) await (asking ??= ask(stockholm(clock())).finally(() => { asking = null }))
    const today = stockholm(clock()), first = `${monthBefore(today.slice(0, 7))}-01`
    const days = (last ?? []).filter(d => d.date >= first && d.date <= today)
    return { today, days, state: !days.length ? 'none' : fresh ? 'live' : 'stale' }
  }
}

/** An error whose words are our own, so they may be written down. */
class Refused extends Error {}

/** Every day from `first` to `today`, or an error when one is missing or strange. GitHub counts in UTC, so just after midnight here it may not have started on today yet. */
function readDays(json: any, first: string, today: string): Activity['days'] {
  const weeks = json?.errors ? null : json?.data?.user?.contributionsCollection?.contributionCalendar?.weeks
  const found = new Map<string, number>([[today, 0]])
  if (!Array.isArray(weeks)) throw new Refused('unexpected answer')
  for (const d of weeks.flatMap(w => (Array.isArray(w?.contributionDays) ? w.contributionDays : [null]))) {
    if (typeof d?.date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(d.date) || !Number.isInteger(d.contributionCount) || d.contributionCount < 0 || d.contributionCount > 100_000) throw new Refused('unexpected answer')
    found.set(d.date, d.contributionCount)
  }
  const days: Activity['days'] = []
  for (let t = Date.parse(first); t <= Date.parse(today); t += 24 * 60 * MINUTE) {
    const date = new Date(t).toISOString().slice(0, 10), total = found.get(date)
    if (total === undefined) throw new Refused('days are missing')
    days.push({ date, total })
  }
  return days
}

// ---------- the note ----------

/** Plain text: no control characters, no invisible direction switches, no halves of characters. */
const clean = (s: string) => s
  .replace(/\r\n?|[\u2028\u2029]/g, '\n').replace(/\t/g, ' ')
  .replace(/(?!\n)[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/gu, '').trim()

/** Inside a code block Discord shows everything as typed: no markdown, links or mentions. A backtick could end the block, so none may touch. */
const literal = (s: string) => '```\n' + s.replaceAll('`', '`\u200b') + '\n```'

function noteRoute(app: Hono, { fetch, clock, env, log }: Parts) {
  const allowed = rateLimit(clock, 5, 10 * MINUTE)
  const room = rateLimit(clock, 60, 60 * MINUTE) // from everybody together, so many addresses can't flood the channel
  const no = (c: Context, status: 400 | 403 | 429 | 503, error: string) => c.json({ ok: false, error }, status)

  app.post('/api/note',
    async (c, next) => sameOrigin(c) ? next() : no(c, 403, 'Notes can only be posted from the site itself.'),
    // The longest allowed note, with every character escaped, is far below this.
    bodyLimit({ maxSize: 64 * 1024, onError: c => no(c, 400, 'The note is too long.') }),
    async c => {
      if (!/^application\/json\s*(;|$)/i.test(c.req.header('content-type') ?? '')) return no(c, 400, 'Send JSON.')
      const body = await c.req.json().catch(() => null)
      if (typeof body !== 'object' || body === null) return no(c, 400, 'Send JSON.')
      const { text, name = '', contact = '', website = '' } = body as Record<string, unknown>
      if (typeof text !== 'string' || typeof name !== 'string' || typeof contact !== 'string') return no(c, 400, 'Send text.')

      const note = { text: clean(text), name: clean(name).replaceAll('\n', ' '), contact: clean(contact).replaceAll('\n', ' ') }
      if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(note.text)) return no(c, 400, 'The note is empty.')
      for (const key of ['text', 'name', 'contact'] as const) if (tooLong(note[key], LIMITS[key])) return no(c, 400, `The ${key} is too long.`)

      if (!allowed(visitor(c, env))) { c.header('Retry-After', '600'); return no(c, 429, 'Too many notes. Wait ten minutes.') }
      if (website !== '') return c.json({ ok: true }) // a robot: let it think it worked
      if (!room('everybody')) { c.header('Retry-After', '3600'); return no(c, 429, 'The mailbox is full. Try again in an hour.') }

      const webhook = env.DISCORD_WEBHOOK_URL
      if (!webhook) {
        if (env.NODE_ENV !== 'development') { log('note: no webhook is set'); return no(c, 503, 'Notes are not working right now.') }
        log(`note, not sent because no webhook is set:\n${note.text}\nName: ${note.name || '-'}\nContact: ${note.contact || '-'}`)
        return c.json({ ok: true })
      }
      return await send(webhook, note) ? c.json({ ok: true }) : no(c, 503, 'Notes are not working right now.')
    })

  async function send(webhook: string, note: { text: string; name: string; contact: string }) {
    const fields = [['Name', note.name], ['Contact', note.contact]].filter(([, v]) => v).map(([name, v]) => ({ name, value: literal(v) }))
    try {
      const url = new URL(webhook)
      url.searchParams.set('wait', 'true') // without it Discord doesn't say when a message was not saved
      const r = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ embeds: [{ title: 'A note through the letter slot', description: literal(note.text), fields }], allowed_mentions: { parse: [] } }),
      })
      if (!r.ok) log(`note: Discord answered ${r.status}`)
      return r.ok
    } catch (e) {
      log(`note: Discord could not be reached (${e instanceof Error ? e.name : 'unknown'})`) // never the message, it can hold the URL
      return false
    }
  }
}

/** Browsers send Sec-Fetch-Site over https and on localhost, and Origin with every POST. A request with neither is not from a browser. */
function sameOrigin(c: Context) {
  const site = c.req.header('sec-fetch-site'), origin = c.req.header('origin')
  if (site) return site === 'same-origin'
  return !!origin && URL.canParse(origin) && new URL(origin).host === c.req.header('host')
}

function visitor(c: Context, env: Parts['env']) {
  // The last address is the one our own proxy added. The visitor can write anything in the others.
  const forwarded = /^(1|true)$/.test(env.TRUST_PROXY ?? '') ? c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim() : ''
  const ip = (forwarded || c.env?.incoming?.socket?.remoteAddress || 'unknown').replace(/^::ffff:/, '')
  if (!ip.includes(':')) return ip
  // One home gets a whole /64 of IPv6 addresses, so it counts as one visitor.
  const [head, tail] = ip.split('::'), left = head.split(':'), right = tail?.split(':') ?? []
  if (tail !== undefined) while (left.length + right.length < 8) left.push('0')
  return [...left, ...right].slice(0, 4).join(':')
}

function rateLimit(clock: () => number, max: number, span: number) {
  const seen = new Map<string, number[]>()
  return (who: string) => {
    const now = clock(), times = (seen.get(who) ?? []).filter(t => now - t < span)
    if (times.length >= max) return false
    seen.delete(who) // so the map stays in order of last use
    seen.set(who, [...times, now])
    // ponytail: at most 10,000 visitors remembered, the oldest forgotten first. A shared store if there is ever more than one server.
    if (seen.size > 10_000) seen.delete(seen.keys().next().value!)
    return true
  }
}

// ---------- the site ----------

function safe(app: Hono) {
  app.use(secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"], // /cv carries its own styles, and the HUD places things with them
      imgSrc: ["'self'", 'data:', 'blob:'], connectSrc: ["'self'", 'data:', 'blob:'], fontSrc: ["'self'", 'data:'], mediaSrc: ["'self'", 'blob:'],
      objectSrc: ["'none'"], baseUri: ["'none'"], formAction: ["'self'"], frameAncestors: ["'none'"],
    },
    xFrameOptions: 'DENY',
    referrerPolicy: 'same-origin', // with no-referrer some browsers hide the Origin that the note route checks
    // These only mean something over https. On a phone at http://192.168.x.x they are ignored with a warning.
    strictTransportSecurity: false, crossOriginOpenerPolicy: false, originAgentCluster: false,
  }))
}

function site(app: Hono, root: string) {
  app.use(async (c, next) => {
    await next()
    const since = Date.parse(c.req.header('if-modified-since') ?? ''), changed = Date.parse(c.res.headers.get('last-modified') ?? '')
    if (c.res.status !== 200 || !(changed <= since)) return
    await c.res.body?.cancel()
    c.res = new Response(null, { status: 304, headers: c.res.headers })
  })
  app.use(compress())
  app.use(serveStatic({
    root,
    onFound: (_, c) => {
      c.header('Accept-Ranges', 'bytes')
      c.header('Cache-Control', c.req.path.startsWith('/assets/') ? 'public, max-age=31536000, immutable'
        : c.req.path.startsWith('/clips/') ? 'public, max-age=3600' : 'no-cache')
    },
  }))
  app.notFound(c => c.text('Nothing here.', 404))
}
