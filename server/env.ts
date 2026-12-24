import { createApp } from './app.ts'

/** The app with the real clock, console and network. FAKE_UPSTREAM=1 replaces the network, for tests and screenshots. */
export function realApp(extra: { NODE_ENV?: string; FAKE_UPSTREAM?: string } = {}, dist?: string) {
  try { process.loadEnvFile() } catch { /* there is no .env */ }
  const env: NodeJS.ProcessEnv = { ...process.env, ...extra }, fake = env.FAKE_UPSTREAM === '1'
  if (fake) {
    for (const k of Object.keys(env)) if (k.startsWith('GITHUB_')) delete env[k] // the real ones stay out of it
    Object.assign(env, { DISCORD_WEBHOOK_URL: 'https://discord.invalid/', GITHUB_LOGINS: 'made-up-home, made-up-work', GITHUB_TOKEN: 'made-up-token' })
  }
  // The pretend clock starts at the same moment every time, so the calendar in a picture is the same on any day. FAKE_CLOCK=real keeps today's date, for trying the site out.
  const start = Date.now(), clock = fake && env.FAKE_CLOCK !== 'real' ? () => Date.parse('2026-12-23T12:00:00Z') + Date.now() - start : Date.now
  return createApp({ fetch: fake ? pretend : fetch, clock, env, log: console.log, dist })
}

/** A calm, cloudy winter day, a Discord that accepts everything, and a GitHub with invented contributions. */
const pretend: typeof fetch = async (url, init) => {
  if (String(url).startsWith('https://discord.invalid/')) return Response.json({})
  if (String(url).startsWith('https://api.github.com/')) return Response.json(contributions(JSON.parse(String(init?.body)).variables))
  return Response.json({
    current: { temperature_2m: 1.5, weather_code: 3, wind_speed_10m: 9, is_day: 1 },
    daily: { sunrise: ['2026-12-22T08:43'], sunset: ['2026-12-22T14:48'] },
  })
}

/** Weekdays with more and less in them, quiet weekends, and the same every time. */
function contributions({ login, from, to }: { login: string; from: string; to: string }) {
  const contributionDays = []
  for (let t = Date.parse(from); t < Date.parse(to); t += 86_400_000) {
    const day = new Date(t).getUTCDay(), chance = Math.abs(Math.sin(t / 86_400_000 * 12.9898 + login.charCodeAt(login.length - 1) * 7) * 43758.5453) % 1
    contributionDays.push({ date: new Date(t).toISOString().slice(0, 10), contributionCount: Math.floor(day % 6 ? chance ** 2 * 15 : Math.max(0, chance * 8 - 5)) })
  }
  return { data: { user: { contributionsCollection: { contributionCalendar: { weeks: [{ contributionDays }] } } } } }
}
