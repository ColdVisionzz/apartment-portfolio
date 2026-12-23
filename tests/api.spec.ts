import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve } from '@hono/node-server'
import { expect, test, type Page } from '@playwright/test'
import { build, type Rollup } from 'vite'
import { createApp, type Parts } from '../server/app'
import type { Activity } from '../server/days'

const MINUTE = 60_000, WEBHOOK = 'https://discord.invalid/api/webhooks/1/very-secret-token'
const FORECAST = {
  current: { time: '2026-12-22T12:00', temperature_2m: -2.5, weather_code: 71, wind_speed_10m: 14.2, is_day: 1 },
  daily: { time: ['2026-12-22'], sunrise: ['2026-12-22T08:43'], sunset: ['2026-12-22T14:48'] },
}
const NONE = { temperature: null, code: null, wind: null, isDay: null, sunrise: null, sunset: null, state: 'none' }

/** The app with a pretend clock, log and network. `answer` is what the network says next. */
function setup(env: Parts['env'] = { DISCORD_WEBHOOK_URL: WEBHOOK }, dist?: string) {
  const s = { now: 1e12, log: [] as string[], calls: [] as { url: string; init?: RequestInit }[], answer: (async () => Response.json(FORECAST)) as (init?: RequestInit) => Promise<Response> }
  const app = createApp({
    clock: () => s.now, log: l => s.log.push(l), env, dist,
    fetch: async (url, init) => { s.calls.push({ url: String(url), init }); return s.answer(init) },
  })
  const weather = async () => (await app.request('/api/weather')).json()
  const post = (body: unknown, o: { ip?: string; headers?: Record<string, string>; raw?: string } = {}) => app.request('http://site.test/api/note', {
    method: 'POST', body: o.raw ?? JSON.stringify(body), headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', host: 'site.test', ...o.headers },
  }, { incoming: { socket: { remoteAddress: o.ip ?? '10.0.0.1' } } })
  return Object.assign(s, { app, weather, post, sent: (i = 0) => JSON.parse(s.calls[i].init!.body as string) })
}

// ---------- weather ----------

test('weather: the right address, the agreed shape, and one question per 15 minutes', async () => {
  const s = setup()
  const live = { temperature: -2.5, code: 71, wind: 14.2, isDay: true, sunrise: '2026-12-22T08:43', sunset: '2026-12-22T14:48', state: 'live' }
  expect(await s.weather()).toEqual(live)
  s.now += 15 * MINUTE - 1
  expect(await s.weather()).toEqual(live)
  expect(s.calls.map(c => c.url)).toEqual(['https://api.open-meteo.com/v1/forecast?latitude=59.33&longitude=18.07&current=temperature_2m,weather_code,wind_speed_10m,is_day&daily=sunrise,sunset&timezone=Europe/Stockholm'])
  s.now += 1
  s.answer = async () => Response.json({ ...FORECAST, current: { ...FORECAST.current, temperature_2m: 4 } })
  expect(await s.weather()).toEqual({ ...live, temperature: 4 })
  expect(s.calls.length).toBe(2)
})

test('weather: a crowd arriving at once is one question', async () => {
  const s = setup()
  let reply!: (r: Response) => void
  s.answer = () => new Promise(r => { reply = r })
  const crowd = Array.from({ length: 50 }, () => s.weather())
  await expect.poll(() => s.calls.length).toBe(1)
  reply(Response.json(FORECAST))
  expect(new Set((await Promise.all(crowd)).map(w => w.state))).toEqual(new Set(['live']))
  expect(s.calls.length).toBe(1)
})

test('weather: after a failure the last good answer, asked again after a minute', async () => {
  const s = setup()
  await s.weather()
  s.now += 16 * MINUTE
  s.answer = async () => { throw new TypeError('fetch failed') }
  expect(await s.weather()).toMatchObject({ temperature: -2.5, state: 'stale' })
  s.now += MINUTE - 1
  expect(await s.weather()).toMatchObject({ state: 'stale' })
  expect(s.calls.length).toBe(2)
  s.now += 1
  s.answer = async () => Response.json(FORECAST)
  expect(await s.weather()).toMatchObject({ state: 'live' })
  expect(s.calls.length).toBe(3)
})

test('weather: an answer more than three hours old is no answer', async () => {
  const s = setup()
  await s.weather()
  s.answer = async () => { throw new TypeError('fetch failed') }
  s.now += 3 * 60 * MINUTE - 1
  expect(await s.weather()).toMatchObject({ temperature: -2.5, state: 'stale' })
  s.now += MINUTE
  expect(await s.weather()).toEqual(NONE)
})

const bad: [string, () => Response][] = [
  ['an error', () => new Response('no', { status: 500 })], ['no JSON', () => new Response('<html>')], ['null', () => Response.json(null)],
  ['no current weather', () => Response.json({ daily: FORECAST.daily })], ['text for a number', () => Response.json({ ...FORECAST, current: { ...FORECAST.current, temperature_2m: '3' } })],
  ['a strange time', () => Response.json({ ...FORECAST, daily: { sunrise: ['<b>'], sunset: ['x'] } })],
]
for (const [what, answer] of bad) test(`weather: ${what} from upstream counts as none`, async () => {
  const s = setup()
  s.answer = async () => answer()
  expect(await s.weather()).toEqual(NONE)
  await s.weather()
  expect(s.calls.length).toBe(1)
})

test('weather: gives up after 5 seconds', async () => {
  const s = setup(), start = Date.now()
  // The timer keeps this process awake; the server has its own socket for that.
  s.answer = init => new Promise((_, no) => { const t = setTimeout(() => {}, 9000); init!.signal!.onabort = () => { clearTimeout(t); no(init!.signal!.reason) } })
  expect(await s.weather()).toEqual(NONE)
  expect(Date.now() - start).toBeGreaterThan(4500)
  expect(Date.now() - start).toBeLessThan(7000)
})

// ---------- contributions on GitHub ----------

const HOUR = 60 * MINUTE, TWO = { GITHUB_LOGINS: 'secret-home, secret-work', GITHUB_TOKEN: 'ghp_secret_shared' }
type Asked = { login: string; from: string; to: string; token: string }
/** The app with a pretend GitHub. `count` says how many contributions an account made on a day; it may also return a whole answer or throw. */
function github(env: Parts['env'], now: string, count: (login: string, date: string) => number | string | null = login => (login === 'secret-home' ? 1 : 10)) {
  const s = setup(env), g = Object.assign(s, { asked: [] as Asked[], count, whole: null as null | ((login: string) => Response | Promise<Response>) })
  s.now = Date.parse(now)
  s.answer = async init => {
    const { variables } = JSON.parse(init!.body as string)
    g.asked.push({ ...variables, token: new Headers(init!.headers).get('authorization')! })
    return await g.whole?.(variables.login) ?? calendar(variables, g.count)
  }
  return Object.assign(g, { activity: async () => (await s.app.request('/api/activity')).json() as Promise<Activity> })
}
/** Whole weeks, as GitHub sends them, so there are days before and after what was asked for. */
function calendar({ login, from, to }: Omit<Asked, 'token'>, count: (login: string, date: string) => unknown) {
  const DAY = 24 * HOUR, weeks = [], sunday = Date.parse(from) - new Date(from).getUTCDay() * DAY
  for (let t = sunday; t < Date.parse(to); t += 7 * DAY) weeks.push({ contributionDays: Array.from({ length: 7 }, (_, i) => new Date(t + i * DAY).toISOString().slice(0, 10)).map(date => ({ date, contributionCount: count(login, date) })) })
  return Response.json({ data: { user: { contributionsCollection: { contributionCalendar: { weeks } } } } })
}

test('activity: every day from the first of last month to today, summed over both accounts, and nothing else', async () => {
  const s = github(TWO, '2026-12-23T12:00:00Z', (login, date) => (login === 'secret-home' ? Number(date.slice(8)) : 100)), a = await s.activity()
  expect(Object.keys(a).sort()).toEqual(['days', 'state', 'today'])
  expect(a).toMatchObject({ today: '2026-12-23', state: 'live' })
  expect(a.days.length).toBe(30 + 23)
  expect([a.days[0], a.days[29], a.days[30], a.days.at(-1)]).toEqual([{ date: '2026-11-01', total: 101 }, { date: '2026-11-30', total: 130 }, { date: '2026-12-01', total: 101 }, { date: '2026-12-23', total: 123 }])
  expect(s.calls.map(c => c.url)).toEqual(Array(2).fill('https://api.github.com/graphql'))
  expect(s.asked).toEqual(['secret-home', 'secret-work'].map(login => ({ login, from: '2026-11-01T00:00:00Z', to: '2026-12-23T23:59:59Z', token: 'Bearer ghp_secret_shared' })))
  for (const c of s.calls) expect(JSON.parse(c.init!.body as string).query).not.toContain('secret') // the name only goes in as a variable
})

test('activity: one question per account and hour, also for a crowd', async () => {
  const s = github(TWO, '2026-12-23T12:00:00Z')
  const crowd = await Promise.all(Array.from({ length: 50 }, () => s.activity()))
  expect(new Set(crowd.map(a => a.state))).toEqual(new Set(['live'])); expect(s.calls.length).toBe(2)
  s.now += HOUR - 1; await s.activity(); expect(s.calls.length).toBe(2)
  s.now += 1; s.count = () => 3
  expect((await s.activity()).days.at(-1)!.total).toBe(6); expect(s.calls.length).toBe(4)
})

test('activity: a token of its own for an account, by its place in the list', async () => {
  const s = github({ GITHUB_LOGINS: 'a,b,c', GITHUB_TOKEN: 'shared', GITHUB_TOKEN_2: 'own' }, '2026-12-23T12:00:00Z')
  expect((await s.activity()).state).toBe('live')
  expect(s.asked.map(a => `${a.login} ${a.token}`)).toEqual(['a Bearer shared', 'b Bearer own', 'c Bearer shared'])
  const each = github({ GITHUB_LOGINS: 'a,b', GITHUB_TOKEN_1: 'one', GITHUB_TOKEN_2: 'two' }, '2026-12-23T12:00:00Z')
  expect((await each.activity()).state).toBe('live')
})

for (const [what, env] of Object.entries({ 'no settings': {}, 'no token': { GITHUB_LOGINS: 'secret-home' }, 'no accounts': { GITHUB_TOKEN: 'ghp_secret' }, 'empty lines in .env': { GITHUB_LOGINS: ' , ', GITHUB_TOKEN: '' }, 'a token for one of two': { GITHUB_LOGINS: 'secret-home,secret-work', GITHUB_TOKEN_1: 'ghp_secret' } }))
  test(`activity: ${what} is an ordinary calendar, and GitHub is never asked`, async () => {
    const s = github(env, '2026-12-23T12:00:00Z')
    expect(await s.activity()).toEqual({ today: '2026-12-23', days: [], state: 'none' })
    expect(s.calls.length).toBe(0); expect(s.log.join()).not.toMatch(/secret/)
  })

test('activity: when GitHub fails the last good answer, asked again after a minute; with none, no numbers', async () => {
  const s = github(TWO, '2026-12-23T12:00:00Z'), good = await s.activity()
  s.now += HOUR; s.whole = () => new Response('', { status: 401 })
  expect(await s.activity()).toEqual({ ...good, state: 'stale' })
  s.now += MINUTE - 1; await s.activity(); expect(s.calls.length).toBe(4)
  s.now += 1; s.whole = null
  expect(await s.activity()).toEqual(good); expect(s.calls.length).toBe(6)
  expect(s.log).toEqual(['activity: status 401'])
  const never = github(TWO, '2026-12-23T12:00:00Z'); never.whole = () => { throw new TypeError('fetch failed') }
  expect(await never.activity()).toEqual({ today: '2026-12-23', days: [], state: 'none' })
})

test('activity: one account failing is never half a sum', async () => {
  const s = github(TWO, '2026-12-23T12:00:00Z')
  s.whole = login => (login === 'secret-work' ? new Response('', { status: 502 }) : null!)
  expect(await s.activity()).toMatchObject({ days: [], state: 'none' })
  s.now += MINUTE; s.whole = null
  expect((await s.activity()).days.at(-1)!.total).toBe(11)
  s.now += HOUR; s.count = () => 50; s.whole = login => (login === 'secret-work' ? new Response('', { status: 502 }) : null!)
  const old = await s.activity()
  expect(old.state).toBe('stale'); expect(old.days.at(-1)!.total).toBe(11)
})

const strange: [string, (login: string) => Response][] = [
  ['no JSON', () => new Response('<html>')], ['null', () => Response.json(null)], ['errors beside the data', () => Response.json({ errors: [{ message: 'secret-home' }], data: { user: null } })],
  ['an account that is not there', () => Response.json({ data: { user: null } })], ['a week that is no week', () => Response.json({ data: { user: { contributionsCollection: { contributionCalendar: { weeks: [null] } } } } })],
  ['days missing', () => Response.json({ data: { user: { contributionsCollection: { contributionCalendar: { weeks: [] } } } } })],
  ...['5', -1, 1.5, null, 1e9].map((n): [string, () => Response] => [`a count of ${JSON.stringify(n)}`, () => calendar({ login: '', from: '2026-11-01T00:00:00Z', to: '2026-12-23T23:59:59Z' }, () => n)]),
]
for (const [what, whole] of strange) test(`activity: ${what} from GitHub counts as no answer`, async () => {
  const s = github(TWO, '2026-12-23T12:00:00Z'); s.whole = whole
  expect(await s.activity()).toEqual({ today: '2026-12-23', days: [], state: 'none' })
  expect(s.log.length).toBe(1); expect(s.log[0]).not.toContain('secret')
})

test('activity: midnight is midnight in Stockholm, and a new day is asked for at once', async () => {
  // 22:59 and 23:00 UTC are both 31 December to GitHub, but not here.
  const s = github(TWO, '2026-12-31T22:59:00Z'), before = await s.activity()
  expect([before.today, before.days[0].date, before.days.at(-1)!.date]).toEqual(['2026-12-31', '2026-11-01', '2026-12-31'])
  s.now += MINUTE
  const after = await s.activity()
  expect([after.today, after.days[0].date, after.days.at(-1)!.date, after.days.length, after.state]).toEqual(['2027-01-01', '2026-12-01', '2027-01-01', 32, 'live'])
  expect(s.asked.at(-1)).toMatchObject({ from: '2026-12-01T00:00:00Z', to: '2027-01-01T23:59:59Z' })
  // In summer the clock is two hours ahead.
  expect((await github(TWO, '2026-06-30T21:59:59Z').activity()).today).toBe('2026-06-30')
  expect((await github(TWO, '2026-06-30T22:00:00Z').activity()).today).toBe('2026-07-01')
})

test('activity: a day GitHub has not begun is 0, and an old answer shows no day it knows nothing about', async () => {
  const s = github(TWO, '2026-11-30T22:30:00Z'); await s.activity()
  s.now += HOUR; s.whole = () => new Response('', { status: 500 }) // 1 December here
  const old = await s.activity()
  expect([old.today, old.state, old.days[0].date, old.days.at(-1)!.date]).toEqual(['2026-12-01', 'stale', '2026-11-01', '2026-11-30'])
  await s.activity(); expect(s.calls.length).toBe(4) // not again for every visitor
  s.now += 31 * 24 * HOUR // so long that nothing it knew is on the calendar any more
  expect(await s.activity()).toEqual({ today: '2027-01-01', days: [], state: 'none' })
  s.whole = null; s.now += MINUTE
  s.whole = login => Response.json({ data: { user: { contributionsCollection: { contributionCalendar: { weeks: [{ contributionDays: Array.from({ length: 31 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, contributionCount: 2 })) }] } } } } })
  const first = await s.activity()
  expect([first.state, first.days.at(-1)]).toEqual(['live', { date: '2027-01-01', total: 0 }])
})

test('activity: gives up after 5 seconds', async () => {
  const s = github(TWO, '2026-12-23T12:00:00Z'), start = Date.now()
  s.answer = init => new Promise((_, no) => { const t = setTimeout(() => {}, 9000); init!.signal!.onabort = () => { clearTimeout(t); no(init!.signal!.reason) } })
  expect((await s.activity()).state).toBe('none')
  expect(Date.now() - start).toBeGreaterThan(4500); expect(Date.now() - start).toBeLessThan(7000)
})

test('activity: no account, repository or token in the answer, its headers or the log, whatever goes wrong', async () => {
  const leaky = 'secret-home ghp_secret_shared secret/repository'
  for (const whole of [null, () => new Response(leaky, { status: 401, statusText: 'secret-home' }), () => new Response(leaky), () => { throw new TypeError(leaky) }, () => { throw leaky }, () => Response.json({ errors: [{ message: leaky }] })]) {
    const s = github(TWO, '2026-12-23T12:00:00Z'); s.whole = whole
    const r = await s.app.request('/api/activity')
    expect(r.status).toBe(200); expect(r.headers.get('cache-control')).toBe('no-store')
    expect(await r.text() + [...r.headers].join() + s.log.join()).not.toMatch(/secret|ghp_/)
  }
})

// ---------- the note ----------

test('note: 1 to 500 characters, counted as a person counts', async () => {
  const s = setup()
  let ip = 0
  const status = async (text: unknown, more = {}) => (await s.post({ text, ...more }, { ip: `10.0.1.${ip++}` })).status
  const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}'
  for (const no of ['', '   \n ', '\u200b\u200b', '\0', 'x'.repeat(501), '\u{1F642}'.repeat(501), 'a' + '\u0301'.repeat(5000), 5, null, undefined, ['x']]) expect(await status(no), JSON.stringify(no)?.slice(0, 40)).toBe(400)
  expect(s.calls.length).toBe(0)
  for (const yes of ['x', 'x'.repeat(500), `  ${'x'.repeat(500)}\n`, '\u{1F642}'.repeat(500), family + 'x'.repeat(499)]) expect(await status(yes), yes.slice(0, 40)).toBe(200)
  expect(await status('x', { name: 'n'.repeat(60), contact: 'c'.repeat(120) })).toBe(200)
  expect(await status('x', { name: 'n'.repeat(61) })).toBe(400)
  expect(await status('x', { contact: 'c'.repeat(121) })).toBe(400)
  expect(await status('x', { name: {} })).toBe(400)
})

test('note: only JSON, only small, only from our own page', async () => {
  const s = setup()
  const status = async (o: Parameters<typeof s.post>[1]) => (await s.post({ text: 'hi' }, o)).status
  expect(await status({ headers: { 'content-type': 'text/plain' } })).toBe(400)
  expect(await status({ raw: '{' })).toBe(400)
  expect(await status({ raw: 'null' })).toBe(400)
  expect(await status({ raw: JSON.stringify({ text: 'hi', pad: 'x'.repeat(70_000) }) })).toBe(400)
  expect(await status({ headers: { 'sec-fetch-site': 'cross-site' } })).toBe(403)
  expect(await status({ headers: { 'sec-fetch-site': 'same-site' } })).toBe(403)
  const plain = (origin?: string) => s.app.request('http://site.test/api/note', { method: 'POST', body: '{"text":"hi"}', headers: { 'content-type': 'application/json', host: 'site.test', ...(origin && { origin }) } })
  expect((await plain()).status).toBe(403)
  expect((await plain('null')).status).toBe(403)
  expect((await plain('http://evil.test')).status).toBe(403)
  expect(s.calls.length).toBe(0)
  expect((await plain('http://site.test')).status).toBe(200)
})

test('note: the hidden field looks like success and sends nothing', async () => {
  const s = setup(), r = await s.post({ text: 'Cheap pills', website: 'http://spam.test' })
  expect([r.status, await r.json()]).toEqual([200, { ok: true }])
  expect(s.calls.length).toBe(0)
})

test('note: five per ten minutes for one visitor', async () => {
  const s = setup()
  const status = async (ip: string, xff?: string) => (await s.post({ text: 'hi' }, { ip, headers: xff ? { 'x-forwarded-for': xff } : {} })).status
  for (let i = 0; i < 5; i++) { expect(await status('10.0.0.1', `1.1.1.${i}`)).toBe(200); s.now += MINUTE }
  expect(await status('10.0.0.1', '9.9.9.9')).toBe(429) // the header is not believed
  expect(await status('::ffff:10.0.0.1')).toBe(429)
  expect(await status('10.0.0.2')).toBe(200)
  s.now += 5 * MINUTE // ten since the first
  expect(await status('10.0.0.1')).toBe(200)
  expect(await status('10.0.0.1')).toBe(429)
  for (let i = 0; i < 5; i++) expect(await status(`2001:db8::${i + 1}`)).toBe(200)
  expect(await status('2001:db8:0:0:ffff::1')).toBe(429) // same home
  expect(await status('2001:db8:0:1::1')).toBe(200)
})

test('note: sixty an hour from everybody together, and robots don\'t use them up', async () => {
  const s = setup(), status = async (i: number, more = {}) => (await s.post({ text: 'hi', ...more }, { ip: `10.1.${i >> 8}.${i & 255}` })).status
  for (let i = 0; i < 80; i++) expect(await status(i, { website: 'x' })).toBe(200)
  for (let i = 100; i < 160; i++) expect(await status(i)).toBe(200)
  expect(await status(200)).toBe(429)
  expect(s.calls.length).toBe(60)
  s.now += 60 * MINUTE
  expect(await status(201)).toBe(200)
})

test('note: behind a trusted proxy the last forwarded address counts', async () => {
  const s = setup({ DISCORD_WEBHOOK_URL: WEBHOOK, TRUST_PROXY: '1' })
  const status = async (xff: string) => (await s.post({ text: 'hi' }, { headers: { 'x-forwarded-for': xff } })).status
  for (let i = 0; i < 5; i++) expect(await status(`6.6.6.${i}, 1.2.3.4`)).toBe(200)
  expect(await status('7.7.7.7, 1.2.3.4')).toBe(429)
  expect(await status('1.2.3.4, 5.6.7.8')).toBe(200)
})

test('note: what Discord gets is plain text that can ping nobody', async () => {
  const s = setup()
  await s.post({ text: '  @everyone <@1> **bold** ``` [x](http://y.test)\r\n\u0007\u202Eline\u0000 two ', name: '`Anna`\n# x', contact: 'anna_b on Mastodon' })
  const { embeds: [embed], allowed_mentions, ...rest } = s.sent()
  expect(allowed_mentions).toEqual({ parse: [] })
  expect(rest).toEqual({}) // nothing in `content`
  expect(embed.description).toBe('```\n@everyone <@1> **bold** `\u200b`\u200b`\u200b [x](http://y.test)\nline two\n```')
  expect(embed.fields).toEqual([{ name: 'Name', value: '```\n`\u200bAnna`\u200b # x\n```' }, { name: 'Contact', value: '```\nanna_b on Mastodon\n```' }])
  expect(new URL(s.calls[0].url).searchParams.get('wait')).toBe('true')
})

test('note: the longest note stays inside what Discord accepts', async () => {
  const s = setup()
  await s.post({ text: '`'.repeat(500), name: '`'.repeat(60), contact: '`'.repeat(120) })
  await s.post({ text: '`' + '\u{1F642}\u200D'.repeat(499) + '\u{1F642}', name: 'n' })
  await s.post({ text: '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}'.repeat(437) }) // 3,496 units
  expect(s.calls.length).toBe(3)
  for (let i = 0; i < 3; i++) {
    const { description, fields } = s.sent(i).embeds[0]
    expect(description.length).toBeLessThanOrEqual(4096)
    for (const f of fields) expect(f.value.length).toBeLessThanOrEqual(1024)
  }
})

test('note: without a webhook it is logged in development and fails in production', async () => {
  const dev = setup({ NODE_ENV: 'development' })
  expect((await dev.post({ text: 'Hello', name: 'Anna' })).status).toBe(200)
  expect(dev.log.join()).toContain('Hello')
  for (const env of [{ NODE_ENV: 'production' }, {}, { DISCORD_WEBHOOK_URL: '' }]) {
    const live = setup(env), r = await live.post({ text: 'Hello' })
    expect([r.status, (await r.json()).ok]).toEqual([503, false])
    expect(live.log.join()).not.toContain('Hello')
  }
})

test('note: when Discord fails the visitor hears it, and the webhook stays secret', async () => {
  const failures: [string, () => Promise<Response>][] = [
    [WEBHOOK, async () => new Response(`bad ${WEBHOOK}`, { status: 404 })], [WEBHOOK, async () => new Response('', { status: 429 })],
    [WEBHOOK, async () => { throw new TypeError(`Failed to parse URL from ${WEBHOOK}`) }], ['very-secret-token, not a url', async () => Response.json({})],
  ]
  for (const [hook, answer] of failures) for (const NODE_ENV of ['development', 'production']) {
    const s = setup({ DISCORD_WEBHOOK_URL: hook, NODE_ENV })
    s.answer = answer
    const r = await s.post({ text: 'hi' }), body = await r.text()
    expect([r.status, JSON.parse(body).ok]).toEqual([503, false])
    expect(s.log.length).toBe(1)
    expect(body + [...r.headers].join() + s.log.join()).not.toMatch(/secret|discord\.invalid/)
  }
})

// ---------- files ----------

test.describe('the site', () => {
  let dir = '', server: Server, base = ''
  const get = (path: string, headers = {}) => fetch(base + path, { headers })
  test.beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'site-'))
    for (const d of ['cv', 'assets', 'clips', 'models']) mkdirSync(join(dir, 'dist', d), { recursive: true })
    const put = (f: string, s: string) => writeFileSync(join(dir, f), s)
    put('.env', 'SECRET=1'); put('dist/index.html', '<p>door'); put('dist/cv/index.html', '<p>cv'); put('dist/assets/a-1b2c.js', 'let a=1;'.repeat(500)); put('dist/clips/a.mp4', '0123456789'); put('dist/models/a.glb', 'glTF')
    await new Promise<void>(ok => { server = serve({ fetch: setup({}, join(dir, 'dist')).app.fetch, port: 0 }, i => { base = `http://localhost:${i.port}`; ok() }) as Server })
  })
  test.afterAll(() => { server.close(); rmSync(dir, { recursive: true }) })

  test('pages, types and caching', async () => {
    for (const path of ['/cv', '/cv/', '/cv?x=1']) { const r = await get(path); expect([r.status, await r.text()]).toEqual([200, '<p>cv']) }
    const page = await get('/')
    expect(page.headers.get('content-type')).toMatch(/^text\/html/)
    expect(page.headers.get('cache-control')).toBe('no-cache')
    expect(page.headers.get('content-security-policy')).toContain("default-src 'self'")
    expect(page.headers.get('x-content-type-options')).toBe('nosniff')
    expect((await get('/api/nothing')).headers.get('x-content-type-options')).toBe('nosniff')
    const js = await get('/assets/a-1b2c.js')
    expect(js.headers.get('content-type')).toMatch(/javascript/)
    expect(js.headers.get('cache-control')).toContain('immutable')
    expect(js.headers.get('content-encoding')).toBe('gzip')
    expect((await js.text()).length).toBe(4000)
    expect((await get('/models/a.glb')).headers.get('content-type')).toBe('model/gltf-binary')
    expect((await get('/', { 'if-modified-since': page.headers.get('last-modified')! })).status).toBe(304)
    for (const path of ['/nothing', '/%2e%2e/.env', '/..%2f.env', '/api/nothing', '/assets/']) expect((await get(path)).status, path).toBe(404)
  })

  test('video can be asked for in pieces', async () => {
    const whole = await get('/clips/a.mp4')
    expect([whole.status, whole.headers.get('accept-ranges'), whole.headers.get('content-type')]).toEqual([200, 'bytes', 'video/mp4'])
    for (const [range, want, text] of [['bytes=0-1', 'bytes 0-1/10', '01'], ['bytes=4-', 'bytes 4-9/10', '456789'], ['bytes=-3', 'bytes 7-9/10', '789']]) {
      const r = await get('/clips/a.mp4', { range })
      expect([r.status, r.headers.get('content-range'), await r.text()]).toEqual([206, want, text])
    }
    expect((await get('/clips/a.mp4', { range: 'bytes=50-' })).status).toBe(416)
  })
})

// ---------- the form, in a browser, against a real server ----------

declare const Note: { openNote(root: HTMLElement, say: (line: string) => void): void }

test.describe('the form', () => {
  let js = '', css = ''
  test.beforeAll(async () => {
    const [{ output }] = await build({ configFile: false, publicDir: false, logLevel: 'error', build: { write: false, lib: { entry: 'src/ui/note.ts', formats: ['iife'], name: 'Note' } } }) as Rollup.RollupOutput[]
    for (const o of output) if (o.type === 'chunk') js += o.code; else css += o.source
  })
  const servers: Server[] = []
  test.afterEach(() => { for (const s of servers.splice(0)) s.close() })

  async function open(page: Page) {
    const s = setup()
    s.app.get('/', c => c.html(`<!doctype html><meta name="viewport" content="width=device-width"><style>${css}</style><body style="background:#6d543b"><button onclick="Note.openNote(document.body, l => said.textContent = l)">slot</button><p id="said"></p><script>${js.replaceAll('</script', '<\\/script')}</script>`))
    const server = serve({ fetch: s.app.fetch, port: 0 }) as Server
    servers.push(server)
    await new Promise(ok => server.once('listening', ok))
    await page.goto(`http://localhost:${(server.address() as AddressInfo).port}/`)
    await page.getByRole('button', { name: 'slot' }).click()
    return s
  }
  const slip = (page: Page) => page.getByRole('dialog', { name: 'A note for the letter slot' })
  const message = (page: Page) => page.getByLabel('Message')
  const LANDED = "It landed on the floor. I'll find it."

  test('by keyboard: write, post, and the line comes only after the server said yes', async ({ page }) => {
    const s = await open(page)
    let accept!: () => void
    s.answer = () => new Promise(r => { accept = () => r(Response.json({})) })
    await expect(message(page)).toBeFocused()
    await page.keyboard.type('Hello there')
    await page.keyboard.press('Tab'); await page.keyboard.type('Anna')
    await page.keyboard.press('Tab'); await page.keyboard.type('anna on Mastodon')
    await page.keyboard.press('Tab'); await expect(page.getByRole('button', { name: 'Close' })).toBeFocused()
    await page.keyboard.press('Tab'); await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Posting' })).toBeFocused()
    await page.keyboard.press('Enter') // a second press does nothing
    await expect.poll(() => s.calls.length).toBe(1)
    await expect(page.locator('#said')).toBeEmpty()
    accept()
    await expect(page.locator('#said')).toHaveText(LANDED)
    await expect(slip(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'slot' })).toBeFocused()
    expect(s.calls.length).toBe(1)
    expect(s.sent().embeds[0].fields.length).toBe(2)
    await page.keyboard.press('Enter')
    await expect(message(page)).toHaveValue('')
  })

  test('a failure keeps the text and points to LinkedIn', async ({ page }) => {
    const s = await open(page)
    s.answer = async () => new Response('', { status: 500 })
    await message(page).fill('Please keep me')
    await page.getByRole('button', { name: 'Post it' }).click()
    await expect(page.getByRole('alert')).toContainText("It didn't get through.")
    await expect(slip(page).getByRole('link', { name: 'LinkedIn' })).toHaveAttribute('href', 'https://www.linkedin.com/in/rustam-nurgushev/')
    await expect(message(page)).toHaveValue('Please keep me')
    await page.route('**/api/note', r => r.abort()) // offline
    await page.getByRole('button', { name: 'Post it' }).click()
    await expect(page.getByRole('alert')).toContainText("It didn't get through.")
    await expect(page.locator('#said')).toBeEmpty()
    await page.unroute('**/api/note')
    s.answer = async () => Response.json({})
    await page.getByRole('button', { name: 'Post it' }).click()
    await expect(page.locator('#said')).toHaveText(LANDED)
  })

  test('too long and empty never leave the page', async ({ page }) => {
    const s = await open(page)
    await page.getByRole('button', { name: 'Post it' }).click()
    await expect(page.getByRole('alert')).toHaveText('There is nothing on it yet.')
    await expect(message(page)).toBeFocused()
    await message(page).fill('x'.repeat(449))
    await expect(page.locator('.left')).toBeEmpty()
    await message(page).fill('\u{1F642}'.repeat(480))
    await expect(page.locator('.left')).toHaveText('20 left')
    await message(page).fill('x'.repeat(512))
    await expect(page.locator('.left')).toHaveText('12 too many')
    await page.getByRole('button', { name: 'Post it' }).click()
    await expect(page.getByRole('alert')).toHaveText('It has to fit in 500 characters.')
    await expect(message(page)).toHaveValue('x'.repeat(512))
    expect(s.calls.length).toBe(0)
  })

  test('Esc closes it and what was written is still there next time; the trap for robots is out of reach', async ({ page }) => {
    await open(page)
    await message(page).fill('Half a thought')
    await expect(page.locator('[name=website]')).toBeHidden()
    expect(await slip(page).getByRole('textbox').count()).toBe(3)
    await page.keyboard.press('Escape')
    await expect(slip(page)).toHaveCount(0)
    await page.getByRole('button', { name: 'slot' }).click()
    await expect(message(page)).toHaveValue('Half a thought')
  })

  test('on a phone, everything fits above the keyboard', async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 915 })
    await open(page)
    const inside = async (bottom: number) => {
      for (const c of await slip(page).locator('button, textarea, .line input').all()) {
        await c.scrollIntoViewIfNeeded()
        const b = (await c.boundingBox())!
        expect(b.y).toBeGreaterThanOrEqual(0); expect(b.y + b.height).toBeLessThanOrEqual(bottom); expect(b.x + b.width).toBeLessThanOrEqual(412)
        expect(b.height).toBeGreaterThanOrEqual(40)
      }
    }
    await inside(915)
    // What Chrome on Android does: the page keeps its size and only the visual viewport shrinks.
    await page.evaluate(() => {
      Object.defineProperty(visualViewport!, 'height', { get: () => 500 })
      visualViewport!.dispatchEvent(new Event('resize'))
    })
    await inside(500)
  })
})
