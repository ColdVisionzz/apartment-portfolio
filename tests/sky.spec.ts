import { expect, test } from '@playwright/test'
import { WINDOW } from '../src/render/sound-style'
import { heard, sky, stockholm, sun, type Answer } from '../src/world/sky'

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

/** What is heard at `time` on 22 December, with the sun up from 08:44 to 14:49 and `wind` in m/s. */
const there = (code: number | null, time = '12:00', wind = 2) => { const a = known({ code, wind: wind * 3.6 }), now = at(`2026-12-22T${time}+01:00`); return heard(sky(a, now), a, now) }
test('the window: two strengths of rain, and wind when it blows hard', () => {
  for (const c of [51, 55, 61, 63, 80, 81]) expect(there(c), String(c)).toMatchObject({ rain: 1, downpour: 0, birds: false, glass: WINDOW.glass })
  for (const c of [65, 67, 82, 95, 96, 99]) expect(there(c), String(c)).toMatchObject({ rain: 0, downpour: 1 })
  expect(there(0)).toMatchObject({ rain: 0, downpour: 0, wind: 0 })
  expect([0, 7.9, 8, 11, 14, 30].map(w => there(61, '12:00', w).wind)).toEqual([0, 0, .5, .75, 1, 1])
  // In a snowstorm it is the wind that is heard.
  expect(there(75, '12:00', 14)).toMatchObject({ wind: 1, glass: WINDOW.glass })
})
test('the window: snow and fog are nearly silent', () => {
  for (const c of [73, 45]) for (const t of ['09:00', '12:00', '23:00']) expect(there(c, t)).toMatchObject({ rain: 0, downpour: 0, wind: 0, birds: false, cars: false, glass: WINDOW.muffled })
  expect(there(73).city).toBeLessThan(there(0).city / 2)
})
test('the window: birds from sunrise until ten when it is clear or nearly, and never in the afternoon', () => {
  for (const [time, sing] of [['08:43', false], ['08:44', true], ['09:59', true], ['10:00', false], ['14:00', false], ['20:00', false], ['02:00', false]] as const) expect(there(1, time).birds, time).toBe(sing)
  expect([0, 1, 2, 3, 45, 61, 73].map(c => there(c, '09:15').birds)).toEqual([true, true, true, false, false, false, false])
  const now = at('2026-06-21T04:30+02:00') // no answer, and light for an hour already
  expect(heard({ time: 'day', weather: 'clear' }, null, now).birds).toBe(true)
  expect(heard(sky(null, now), null, now).birds).toBe(false) // a grey day by the clock
})
test('the window: the city by day, half of it and a car at night', () => {
  for (const [time, day] of [['05:59', false], ['06:00', true], ['20:59', true], ['21:00', false], ['23:30', false], ['02:00', false]] as const) { const h = there(3, time); expect(h.city, time).toBe(day ? 1 : WINDOW.city.night); expect(h.cars, time).toBe(!day) }
})
test('the window: a weather or time asked for in the address wins', () => {
  const clear = known(), now = at('2026-12-22T09:15+01:00')
  expect(heard({ time: 'day', weather: 'rain' }, clear, now)).toMatchObject({ rain: 1, downpour: 0, birds: false }) // no code for it: light
  expect(heard({ time: 'day', weather: 'rain' }, known({ code: 65 }), now)).toMatchObject({ rain: 0, downpour: 1 })
  expect(heard({ time: 'night', weather: 'clear' }, clear, now, true)).toMatchObject({ city: WINDOW.city.night, cars: true, birds: false })
  expect(heard({ time: 'day', weather: 'clear' }, clear, now, true)).toMatchObject({ city: 1, cars: false, birds: false })
})
