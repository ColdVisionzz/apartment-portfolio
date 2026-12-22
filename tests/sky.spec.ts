import { expect, test } from '@playwright/test'
import { sky, stockholm, sun, type Answer } from '../src/world/sky'

const known = (a: Partial<Answer> = {}): Answer => ({ code: 0, sunrise: '2026-12-22T08:44', sunset: '2026-12-22T14:49', state: 'live', ...a })
const at = (iso: string) => new Date(iso) // with an offset, so the zone of the machine doesn't matter
const clock = (h: number, m: number) => h * 60 + m
const near = (a: number, b: number) => expect(Math.abs(a - b), `${a} against ${b}`).toBeLessThanOrEqual(5)

test('a live answer decides both the light and the weather', () => {
  expect(sky(known(), at('2026-12-22T12:00+01:00'))).toEqual({ time: 'day', weather: 'clear' })
  expect(sky(known({ code: 63 }), at('2026-12-22T21:00+01:00'))).toEqual({ time: 'night', weather: 'rain' })
  expect(sky(known(), at('2026-12-22T03:00+01:00')).time).toBe('night')
})

test('dusk is forty minutes on both sides of sunrise and of sunset', () => {
  for (const [time, light] of [['08:03', 'night'], ['08:04', 'dusk'], ['08:44', 'dusk'], ['09:24', 'dusk'], ['09:25', 'day'], ['14:08', 'day'], ['14:09', 'dusk'], ['15:29', 'dusk'], ['15:30', 'night']])
    expect(sky(known(), at(`2026-12-22T${time}+01:00`)).time, time).toBe(light)
})

test('weather codes', () => {
  const of = (code: number) => sky(known({ code }), at('2026-12-22T12:00+01:00')).weather
  for (const [codes, weather] of [[[0, 1], 'clear'], [[2, 3], 'cloud'], [[45, 48], 'fog'], [[51, 57, 61, 65, 67, 80, 82, 95, 99], 'rain'], [[71, 75, 77, 85, 86], 'snow'], [[10], 'cloud']] as const)
    for (const c of codes) expect(of(c), String(c)).toBe(weather)
})

test('an old answer still counts, by the clock', () => {
  expect(sky(known({ state: 'stale', code: 75, sunrise: '2026-12-20T08:43', sunset: '2026-12-20T14:48' }), at('2026-12-22T14:50+01:00'))).toEqual({ time: 'dusk', weather: 'snow' })
})

test('no answer: grey, with the light Stockholm really has', () => {
  const none: Answer = { code: null, sunrise: null, sunset: null, state: 'none' }
  for (const a of [null, none]) {
    expect(sky(a, at('2026-12-22T12:00+01:00'))).toEqual({ time: 'day', weather: 'cloud' })
    expect(sky(a, at('2026-12-22T14:55+01:00'))).toEqual({ time: 'dusk', weather: 'cloud' })
    expect(sky(a, at('2026-12-22T18:00+01:00'))).toEqual({ time: 'night', weather: 'cloud' })
    expect(sky(a, at('2026-06-21T20:30+02:00'))).toEqual({ time: 'day', weather: 'cloud' })
    expect(sky(a, at('2026-06-22T00:30+02:00'))).toEqual({ time: 'night', weather: 'cloud' })
  }
  // Half an answer is used for the half it has.
  expect(sky(known({ sunrise: 'soon', sunset: null }), at('2026-12-22T12:00+01:00'))).toEqual({ time: 'day', weather: 'clear' })
})

test('sunrise and sunset without help: June and December', () => {
  const [up, down] = sun(at('2026-06-21T12:00Z')), [rise, set] = sun(at('2026-12-21T12:00Z'))
  near(up, clock(3, 31)); near(down, clock(22, 8)) // summer time
  near(rise, clock(8, 44)); near(set, clock(14, 48))
})

test('always Stockholm, whatever zone the visitor is in', () => {
  const was = process.env.TZ
  try {
    for (const zone of ['Pacific/Auckland', 'America/Los_Angeles', 'UTC']) {
      process.env.TZ = zone
      expect(stockholm(at('2026-12-22T11:30Z')), zone).toBe(clock(12, 30))
      expect(stockholm(at('2026-07-01T22:30Z')), zone).toBe(clock(0, 30))
      expect(sky(null, at('2026-12-22T23:30Z')).time, zone).toBe('night')
      expect(sky(known(), at('2026-12-22T11:30Z')).time, zone).toBe('day')
    }
  } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was }
})
