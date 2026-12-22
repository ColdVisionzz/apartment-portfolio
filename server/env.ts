import { createApp } from './app.ts'

/** The app with the real clock, console and network. FAKE_UPSTREAM=1 replaces the network, for tests and screenshots. */
export function realApp(extra: { NODE_ENV?: string; FAKE_UPSTREAM?: string } = {}, dist?: string) {
  try { process.loadEnvFile() } catch { /* there is no .env */ }
  const env: NodeJS.ProcessEnv = { ...process.env, ...extra }, fake = env.FAKE_UPSTREAM === '1'
  if (fake) env.DISCORD_WEBHOOK_URL = 'https://discord.invalid/'
  return createApp({ fetch: fake ? pretend : fetch, clock: Date.now, env, log: console.log, dist })
}

/** A calm, cloudy winter day, and a Discord that accepts everything. */
const pretend: typeof fetch = async url => String(url).startsWith('https://discord.invalid/') ? Response.json({}) : Response.json({
  current: { temperature_2m: 1.5, weather_code: 3, wind_speed_10m: 9, is_day: 1 },
  daily: { sunrise: ['2026-12-22T08:43'], sunset: ['2026-12-22T14:48'] },
})
