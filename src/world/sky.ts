import { WINDOW } from '../render/sound-style'

export type Time = 'day' | 'dusk' | 'night'
export type Weather = 'clear' | 'cloud' | 'rain' | 'snow' | 'fog'
export type Sky = { time: Time; weather: Weather }
export const TIMES: Time[] = ['day', 'dusk', 'night'], WEATHERS: Weather[] = ['clear', 'cloud', 'rain', 'snow', 'fog']
/** What /api/weather says, as far as the window cares. */
export type Answer = { code: number | null; /** km/h, as Open-Meteo gives it. */ wind?: number | null; sunrise: string | null; sunset: string | null; state: 'live' | 'stale' | 'none' }

const DUSK = 40, DAY = 1440 // minutes
const LAT = 59.33, LON = 18.07, rad = Math.PI / 180
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const minutes = (s: unknown) => { const m = typeof s === 'string' && /(?:^|T)(\d\d):(\d\d)/.exec(s); return m ? +m[1] * 60 + +m[2] : null }
const wrap = (m: number) => ((m % DAY) + DAY) % DAY

/** Minutes past midnight in Stockholm, whatever zone the visitor is in. */
export const stockholm = (now: Date) => minutes(clock.format(now))!

/** Sunrise and sunset in Stockholm, minutes past midnight there. Within a few minutes of the almanac. */
export function sun(now: Date): [rise: number, set: number] {
  const day = (Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - Date.UTC(now.getUTCFullYear(), 0, 1)) / 864e5
  const g = 2 * Math.PI / 365 * day
  const late = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g) - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g)) // sundial against clock
  const tilt = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g) - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g) - .002697 * Math.cos(3 * g) + .00148 * Math.sin(3 * g)
  const half = Math.acos(Math.cos(90.833 * rad) / (Math.cos(LAT * rad) * Math.cos(tilt)) - Math.tan(LAT * rad) * Math.tan(tilt)) / rad
  const noon = 720 - 4 * LON - late + stockholm(now) - (now.getUTCHours() * 60 + now.getUTCMinutes())
  return [wrap(Math.round(noon - 4 * half)), wrap(Math.round(noon + 4 * half))]
}

/** WMO weather codes. */
function weather(code: number): Weather {
  if (code <= 1) return 'clear'
  if (code <= 3) return 'cloud'
  if (code === 45 || code === 48) return 'fog'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  return code >= 51 ? 'rain' : 'cloud'
}

/** The light and the weather outside right now. Without an answer it is a grey day, or night, by the clock. */
export function sky(answer: Answer | null, now: Date): Sky {
  const known = answer && answer.state !== 'none' ? answer : null, about = sun(now), t = stockholm(now)
  // Only the clock part counts, so yesterday's answer still works.
  const rise = minutes(known?.sunrise) ?? about[0], set = minutes(known?.sunset) ?? about[1]
  const near = (m: number) => Math.min(wrap(t - m), wrap(m - t)) <= DUSK
  return { time: near(rise) || near(set) ? 'dusk' : t > rise && t < set ? 'day' : 'night', weather: typeof known?.code === 'number' ? weather(known.code) : 'cloud' }
}

/** What can be heard at the window: how loud each of these is, 0 to 1, whether birds and cars pass, and how dull the glass makes it, Hz. */
export type Heard = Record<'rain' | 'downpour' | 'wind' | 'city', number> & { birds: boolean; cars: boolean; glass: number }
/** A time asked for by name, in minutes past midnight. */
const NAMED: Record<Time, number> = { day: 12 * 60, dusk: 18 * 60, night: 23 * 60 }

/** The sounds that go with `shown`, what is seen outside. `named` when its time was asked for and isn't now. */
export function heard(shown: Sky, answer: Answer | null, now: Date, named = false): Heard {
  const known = answer && answer.state !== 'none' ? answer : null, t = named ? NAMED[shown.time] : stockholm(now), rise = minutes(known?.sunrise) ?? sun(now)[0]
  // A code only counts for the weather that is shown.
  const code = typeof known?.code === 'number' && weather(known.code) === shown.weather ? known.code : null
  const { from, full } = WINDOW.wind, wind = (known?.wind ?? 0) / 3.6, { city } = WINDOW
  const rain = shown.weather === 'rain', heavy = rain && WINDOW.heavy.some(c => c === code), hushed = shown.weather === 'snow' || shown.weather === 'fog'
  const day = t >= city.from * 60 && t < city.until * 60, blows = wind >= from
  return {
    rain: Number(rain && !heavy), downpour: Number(heavy),
    wind: blows ? Math.min(1, .5 + .5 * (wind - from) / (full - from)) : 0,
    city: (day ? 1 : city.night) * (hushed ? city.hushed : 1),
    birds: (shown.weather === 'clear' || code === 2) && t >= rise && t < WINDOW.morning * 60,
    cars: !day && !hushed,
    glass: hushed && !blows ? WINDOW.muffled : WINDOW.glass,
  }
}
