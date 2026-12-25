import { expect, test, type Page } from '@playwright/test'
import { existsSync, readFileSync, statSync } from 'node:fs'
import list from '../src/content/audio.json' with { type: 'json' }
import type {} from '../src/engine/stage'
import { DUCK, EFFECTS, MUSIC, WINDOW } from '../src/render/sound-style'

// Everything here is measured. Music, TV and effects each as they go into the mix, and `left` and `right` on what leaves the limiter.
// The clips are half a minute of one steady tone, so levels can be compared. `tone` does the same to the music.
const files: Record<string, string[]> = list.files
const VIEWS = /ViewId = (.*)/.exec(readFileSync('src/types.ts', 'utf8'))![1].match(/\w+/g)!, STAIRWELL = ['door', 'noticeboard'], INSIDE = VIEWS.filter(v => !STAIRWELL.includes(v))
const FAR = Object.entries(EFFECTS).filter(([, e]) => 'far' in e).map(([n]) => n) // only at the window
const dB = (v: number) => (v ? 20 * Math.log10(v) : -Infinity), say = (v: number) => (v ? dB(v).toFixed(1) : 'silent').padStart(8)

const heard = (page: Page, n = 32768) => page.evaluate(n => window.__STAGE!.sound.state(n), n)
const clip = (page: Page, file = 'clip-sound') => page.route('**/clips/*', r => r.fulfill({ path: `tests/${file}.mp4`, contentType: 'video/mp4' }))
/** A minute of 440 Hz at the music's own level. */
function tone(page: Page) {
  const rate = 8000, n = 61 * rate, b = Buffer.alloc(44 + n * 2)
  b.write('RIFF'); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34)
  b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(4600 * Math.sin(2 * Math.PI * 440 * i / rate)), 44 + i * 2)
  return page.route('**/audio/music.mp3', r => r.fulfill({ body: b, contentType: 'audio/wav' }))
}
const ready = (page: Page) => page.waitForFunction(() => window.__READY === true && window.__STAGE!.state().home, null, { timeout: 60_000 })
const open = async (page: Page, url: string) => { await page.goto(url); await ready(page) }
const press = (page: Page) => page.keyboard.press('Tab') // a click could land on something
const settled = (page: Page, view: string) => page.waitForFunction(v => { const s = window.__STAGE!.state(); return s.view === v && !s.moving }, view, { timeout: 30_000 })
const go = async (page: Page, view: string) => { await page.evaluate(v => { location.hash = v }, view); await settled(page, view) }
/** Every file is in and unpacked. */
const loaded = (page: Page) => page.waitForFunction(n => { const s = window.__STAGE!.sound.state(); return s.context === 'running' && Object.keys(s.count).length === n }, Object.keys(files).length + 2, { timeout: 30_000 }) // and the stairwell and the music
const playing = async (page: Page) => { await loaded(page); await page.waitForFunction(() => { const s = window.__STAGE!.state().tv; return s?.phase === 'play' && !s.paused && s.time > 0 }, null, { timeout: 30_000 }) }
/** The real track has soft passages: its loudest moment within some seconds. */
const music = async (page: Page) => { let most = 0; for (let i = 0; i < 8; i++) { most = Math.max(most, (await heard(page)).music.rms); await page.waitForTimeout(600) } return most }
/** Longer than any fade. */
const rest = (page: Page) => page.waitForTimeout(1300)
const on = (page: Page, v: boolean) => page.evaluate(v => window.__STAGE!.sound.set(v), v)
/** The names of what is played from here on. */
const names = (page: Page) => page.evaluate(() => { const w = window as unknown as { played: string[] }, { sound } = window.__STAGE!, play = sound.play; w.played = []; sound.play = (n: string, wait?: number) => { w.played.push(n); return play(n, wait) } })
const played = (page: Page) => page.evaluate(() => (window as unknown as { played: string[] }).played.splice(0))
const asks = (page: Page) => { const all: string[] = []; page.on('request', r => { const f = /\/audio\/(.*)/.exec(r.url()); if (f) all.push(f[1]) }); return all }

test.setTimeout(150_000)
test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 800, height: 500 }) })

test('every view: music everywhere inside and none in the stairwell, the TV only in front of it', async ({ page }) => {
  await clip(page); await tone(page) // the track itself has soft passages, so one look at it says little
  await open(page, '/'); await press(page); await loaded(page)
  const rows = [`${'view'.padEnd(20)}   music      TV effects     out   dB`]
  const measure = async (name: string) => { await rest(page); const s = await heard(page), out = Math.hypot(s.left.rms, s.right.rms) / Math.SQRT2; rows.push(`${name.padEnd(20)}${say(s.music.rms)}${say(s.tv.rms)}${say(s.effects.rms)}${say(out)}`); return s }
  const none = (s: Awaited<ReturnType<typeof heard>>, name: string) => { expect(s.music.peak, `music, ${name}`).toBe(0); expect(dB(s.tv.rms), `TV, ${name}`).toBeLessThan(-70) }
  none(await measure('door'), 'door')
  await page.evaluate(() => window.__STAGE!.activate('slot')); await page.waitForFunction(() => { const s = window.__STAGE!.state(); return s.close && !s.moving })
  none(await measure('door, slot close up'), 'slot')
  if (VIEWS.includes('noticeboard')) { await go(page, 'noticeboard'); none(await measure('noticeboard'), 'noticeboard') }
  let hub = 0
  for (const view of INSIDE) {
    await go(page, view); if (view === INSIDE[0]) await playing(page)
    const s = await measure(view)
    if (view === 'hub') hub = s.music.rms
    if (view === 'tv') { expect(dB(s.tv.rms)).toBeGreaterThan(-45); expect(Math.max(s.left.peak, s.right.peak)).toBeLessThan(.13); expect(dB(s.music.rms)).toBeLessThan(dB(s.tv.rms) - 15) }
    else { expect(dB(s.tv.rms), `TV in ${view}`).toBeLessThan(-70); expect(dB(s.music.rms), `music in ${view}`).toBeGreaterThan(-40); expect(dB(s.music.rms), `music in ${view}`).toBeLessThan(-32) }
  }
  expect(hub).toBeGreaterThan(0)
  await go(page, 'door'); none(await measure('door again'), 'door again')
  console.log(rows.join('\n'))
})

test('to the TV and back the two cross without a gap or a jump, and a direct link fades in', async ({ page }) => {
  await clip(page); await tone(page)
  await open(page, '/#hub'); await press(page); await playing(page); await rest(page)
  const walk = (to: string) => page.evaluate(async to => {
    const { sound, state } = window.__STAGE!, all: [number, number, number][] = [], from = performance.now(), look = () => { const s = sound.state(1024); all.push([Math.round(performance.now() - from), s.music.rms, s.tv.rms]) }
    look(); location.hash = to
    while (performance.now() - from < 3000) { await new Promise(r => setTimeout(r, 20)); look() }
    return { all, view: state().view }
  }, to)
  for (const to of ['tv', 'hub']) {
    const { all, view } = await walk(to), sum = all.map(([, m, t]) => Math.hypot(m, t)), ends = [sum[0], sum.at(-1)!], [, m0, t0] = all[0], [, m1, t1] = all.at(-1)!
    expect(view).toBe(to)
    console.log(`to ${to}: music ${say(m0)} ->${say(m1)}, TV ${say(t0)} ->${say(t1)}, together never under ${say(Math.min(...sum))} or over ${say(Math.max(...sum))} dB`)
    if (to === 'tv') { expect(dB(m1)).toBeLessThan(dB(m0) - 20); expect(dB(t0)).toBeLessThan(-70) } else { expect(dB(m1)).toBeGreaterThan(dB(m0) + 20); expect(dB(t1)).toBeLessThan(-70) }
    expect(dB(Math.min(...sum))).toBeGreaterThan(dB(Math.min(...ends)) - 2)
    expect(dB(Math.max(...sum))).toBeLessThan(dB(Math.max(...ends)) + 2)
    for (let i = 1; i < all.length; i++) if (all[i][0] - all[i - 1][0] < 60) expect(Math.abs(dB(sum[i]) - dB(sum[i - 1])), `${to} at ${all[i][0]} ms`).toBeLessThan(3)
  }
  await open(page, '/#tv'); await press(page); await playing(page); await rest(page)
  const s = await heard(page)
  expect(dB(s.tv.rms)).toBeGreaterThan(-45); expect(s.muted).toBe(false)
})

for (const name of ['music', 'rain', 'downpour', 'wind', 'city']) test(`the ${name} goes round without a gap`, async ({ page }) => {
  await open(page, '/#hub'); await press(page); await loaded(page)
  await page.waitForFunction(n => window.__STAGE!.sound.track(n), name)
  const r = await page.evaluate(async name => {
    const { buffer, from, to } = window.__STAGE!.sound.track(name)!, rate = buffer.sampleRate, c = new OfflineAudioContext(2, 2 * rate, rate)
    const src = new AudioBufferSourceNode(c, { buffer, loop: true, loopStart: from, loopEnd: to }); src.connect(c.destination); src.start(0, to - 1)
    const out = await c.startRendering(), x = [0, 1].map(i => out.getChannelData(i)), own = buffer.getChannelData(0)
    let run = 0, silence = 0; for (let i = 0; i < x[0].length; i++) { run = Math.abs(x[0][i]) + Math.abs(x[1][i]) < 2e-4 ? run + 1 : 0; silence = Math.max(silence, run) }
    const step = (a: number, b: number) => { let m = 0; for (let i = a; i < b; i++) m = Math.max(m, Math.abs(x[0][i] - x[0][i - 1])); return m }
    const power = (a: number) => { let s = 0; for (let i = a; i < a + rate / 50; i++) s += x[0][i] ** 2; return Math.sqrt(s / (rate / 50)) }
    // What comes after the turn against what the file itself has there: the same music, played on.
    let ab = 0, aa = 0, bb = 0; for (let i = 0; i < .08 * rate; i++) { const a = x[0][rate + i], b = own[Math.round(to * rate) + i]; ab += a * b; aa += a * a; bb += b * b }
    return { seconds: to - from, length: buffer.duration, silence: silence / rate * 1000, seam: step(rate - 4, rate + 5), near: step(rate - rate / 10, rate + rate / 10), before: power(rate - rate / 50), after: power(rate), alike: ab / Math.sqrt(aa * bb) }
  }, name)
  console.log(`${name}: goes round every ${r.seconds.toFixed(3)} s, longest silence ${r.silence.toFixed(1)} ms, step at the turn ${r.seam.toFixed(4)} (largest near it ${r.near.toFixed(4)}), ${say(r.before)} dB before and ${say(r.after)} dB after, ${r.alike.toFixed(3)} alike`)
  expect(r.length).toBeGreaterThan(r.seconds + (name === 'music' ? 5 : .2))
  expect(r.silence).toBeLessThan(5)
  expect(r.seam).toBeLessThanOrEqual(r.near)
  expect(Math.abs(dB(r.before) - dB(r.after))).toBeLessThan(12)
  if (name === 'music') expect(r.alike).toBeGreaterThan(.98) // what comes after the turn in the others is only as long as the coding needs
  else expect(Math.abs(dB(r.before) - dB(r.after))).toBeLessThan(4)
})

test('nothing sounds before the first press, a press or a key starts it, and the picture runs either way', async ({ page }) => {
  await clip(page)
  await page.addInitScript(() => { const Own = window.AudioContext, w = window as unknown as { made: number }; w.made = 0; window.AudioContext = class extends Own { constructor() { super(); w.made++ } } })
  const made = () => page.evaluate(() => (window as unknown as { made: number }).made), time = () => page.evaluate(() => window.__STAGE!.state().tv!.time)
  await open(page, '/#hub')
  const was = await time(); await expect.poll(time, { timeout: 20_000 }).toBeGreaterThan(was)
  expect(await heard(page)).toMatchObject({ context: 'none', muted: true, left: { peak: 0 }, right: { peak: 0 } })
  expect(await made()).toBe(0)
  await page.mouse.click(400, 490) // the floor
  await playing(page); await rest(page)
  expect(await music(page)).toBeGreaterThan(.004)
  expect(await made()).toBe(1)
  const then = await time(); await expect.poll(time, { timeout: 20_000 }).toBeGreaterThan(then) // silent in the room, but it runs
  await page.reload(); await ready(page); await press(page); await loaded(page); await rest(page)
  expect(await music(page)).toBeGreaterThan(.004)
})

test('the files: small enough, all there, and none loads before the door can be used or while the sound is off', async ({ page }) => {
  const size = (f: string) => statSync(`public/audio/${f}`).size, all = Object.values(files).flat(), far = FAR.flatMap(n => files[n]), sum = (list: string[]) => list.reduce((s, f) => s + size(f), 0)
  console.log(`music ${(size('music.mp3') / 1e6).toFixed(2)} MB, ${all.length - far.length} effect files ${((sum(all) - sum(far)) / 1024).toFixed(0)} KB, ${far.length} for the window ${(sum(far) / 1024).toFixed(0)} KB`)
  expect(size('music.mp3')).toBeLessThan(4e6) // not in the repository: `npm run audio` makes it from assets-raw/
  expect(sum(all) - sum(far)).toBeLessThan(400 * 1024)
  expect(sum(far)).toBeLessThan(700 * 1000)
  for (const name of Object.keys(EFFECTS)) if (!['stairwell', 'sigh'].includes(name)) expect(files[name]?.length && files[name].every(f => existsSync(`public/audio/${f}`)), name).toBeTruthy()
  // The room is held back until the test has looked.
  let free = () => {}; const gate = new Promise<void>(r => { free = r })
  await page.route('**/models/shelf.glb', async r => { await gate; await r.continue() })
  const got = asks(page)
  await page.goto('/'); await page.waitForFunction(() => window.__READY === true); await page.waitForTimeout(800)
  expect(got).toEqual([])
  await press(page)
  await page.waitForFunction(() => window.__STAGE!.sound.state().count.lock)
  const door = Object.entries(EFFECTS).filter(([, e]) => 'soon' in e).flatMap(([n]) => files[n])
  expect([...got].sort()).toEqual(door.sort())
  expect(door.reduce((s, f) => s + size(f), 0)).toBeLessThan(80 * 1024)
  expect(await page.evaluate(() => window.__STAGE!.state().home)).toBe(false)
  free(); await loaded(page)
  expect(got.indexOf('music.mp3')).toBe(all.length - far.length); expect([...got.slice(-far.length)].sort()).toEqual([...far].sort()); expect(got.length).toBe(all.length + 1)
  await on(page, false); got.length = 0
  await page.reload(); await ready(page); await press(page); await go(page, 'hub'); await page.waitForTimeout(800)
  expect(got).toEqual([])
  await on(page, true); await loaded(page)
  expect(got.length).toBe(all.length + 1)
})

test('the switch silences everything, and the choice survives a reload', async ({ page }) => {
  await clip(page)
  await open(page, '/#tv'); await press(page); await playing(page); await rest(page)
  expect((await heard(page)).tv.rms).toBeGreaterThan(.004)
  await on(page, false); await rest(page)
  await page.evaluate(() => window.__STAGE!.sound.play('lock')); await page.waitForTimeout(300)
  let s = await heard(page, 4096); expect(Math.max(s.left.peak, s.right.peak)).toBeLessThan(1e-4)
  await page.reload(); await ready(page); await press(page); await go(page, 'hub')
  expect(await heard(page)).toMatchObject({ on: false, context: 'none', muted: true, left: { peak: 0 } })
  await on(page, true); await loaded(page); await rest(page)
  s = await heard(page); expect(s.on).toBe(true); expect(await music(page)).toBeGreaterThan(.004)
})

test('the button is there in every view, at the door and on the way in, works by keyboard, and says what it is set to', async ({ page }) => {
  await clip(page)
  await open(page, '/')
  const button = page.locator('.hud .sound')
  await expect(button).toHaveText('Sound on')
  await button.focus(); await page.keyboard.press('Enter')
  await expect(button).toHaveText('Sound off'); expect((await heard(page)).context).toBe('none') // not even a blip
  await page.reload(); await ready(page)
  await expect(button).toHaveText('Sound off')
  for (const view of VIEWS) { await go(page, view); await expect(button).toBeVisible(); expect(await button.evaluate(b => { const r = b.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b }), view).toBe(true) }
  await go(page, 'bookshelf'); await page.evaluate(() => window.__STAGE!.activate('book_1')); await expect(button).toBeVisible()
  await button.click(); await expect(button).toHaveText('Sound on')
  await loaded(page); await rest(page)
  expect(await music(page)).toBeGreaterThan(.002)
})

test('a hidden tab is silent, and the sound comes back with it', async ({ page }) => {
  await clip(page); await tone(page)
  await open(page, '/#tv'); await press(page); await playing(page); await rest(page)
  const before = await heard(page), hidden = (on: boolean) => page.evaluate(on => { Object.defineProperty(document, 'hidden', { value: on, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }, on)
  await hidden(true)
  await expect.poll(() => heard(page)).toMatchObject({ context: 'suspended', left: { peak: 0 }, right: { peak: 0 } })
  expect(await page.evaluate(() => window.__STAGE!.state().tv!.paused)).toBe(true)
  await hidden(false); await playing(page); await rest(page)
  expect((await heard(page)).tv.rms / before.tv.rms).toBeCloseTo(1, 0)
})

test('lower while something is held and read, and back up when it is put down', async ({ page }) => {
  await clip(page); await tone(page)
  await open(page, '/#cereal'); await press(page); await loaded(page); await rest(page)
  const now = async () => { await rest(page); return (await heard(page)).music.rms }, before = await now()
  await page.evaluate(() => window.__STAGE!.activate('cereal'))
  const held = await now(); expect(held / before).toBeCloseTo(DUCK.volume, 1)
  await page.locator('[data-do=read]').click(); await expect(page.locator('dialog.read')).toBeVisible()
  expect(await now() / before).toBeCloseTo(DUCK.volume, 1)
  await page.keyboard.press('Escape')
  await page.evaluate(() => window.__STAGE!.putBack())
  expect(await now() / before).toBeCloseTo(1, 1)
  await go(page, 'diplomas'); await page.evaluate(() => window.__STAGE!.activate('frame_1'))
  expect(await now() / before).toBeCloseTo(DUCK.volume, 1)
  expect(before).toBeCloseTo(MUSIC.volume * .0993, 3)
})

test('the TV: a soft burst of static between channels, and a faint hum under a silent film', async ({ page }) => {
  await clip(page, 'clip') // no sound track
  await open(page, '/#tv'); await press(page); await loaded(page); await rest(page)
  const loudest = await page.evaluate(async () => {
    const { sound, activate } = window.__STAGE!, end = performance.now() + 1000
    let most = 0
    activate('button_up')
    while (performance.now() < end) { await new Promise(r => setTimeout(r, 15)); most = Math.max(most, sound.state(2048).tv.peak) }
    return most
  })
  console.log(`static: peak ${say(loudest)} dB`)
  expect(dB(loudest)).toBeGreaterThan(-50); expect(dB(loudest)).toBeLessThan(-18)
  // Round and round, so no next channel stops the hum.
  await page.evaluate(() => { setInterval(() => { document.querySelector('video')!.loop = true; window.__STAGE!.sound.hum(true) }, 20) }); await rest(page)
  const { tv } = await heard(page, 4096)
  expect(dB(tv.rms)).toBeGreaterThan(-60); expect(dB(tv.peak)).toBeLessThan(-26)
})

test('every small sound can be heard, none is louder than the TV, and the sigh is a gap', async ({ page }) => {
  await clip(page)
  await open(page, '/#tv'); await press(page); await playing(page); await rest(page)
  const tv = (await heard(page)).left
  await go(page, 'door'); await rest(page)
  const once = Object.keys(files).filter(n => !['hum', 'fan', 'static', 'sigh', ...FAR].includes(n))
  const all = await page.evaluate(async once => {
    const { sound } = window.__STAGE!, count = sound.state().count, rows: [string, number, number, number][] = []
    const most = async () => { const end = performance.now() + 750; let rms = 0, peak = 0; while (performance.now() < end) { await new Promise(r => setTimeout(r, 15)); const { left } = sound.state(2400); rms = Math.max(rms, left.rms); peak = Math.max(peak, left.peak) } return [rms, peak] as const }
    rows.push(['(nothing)', 0, ...await most()])
    for (const n of once) { let rms = 0, peak = 0; for (let i = 0; i < Math.max(2, count[n]); i++) { sound.play(n); const m = await most(); rms = Math.max(rms, m[0]); peak = Math.max(peak, m[1]) } rows.push([n, count[n], rms, peak]) }
    return rows
  }, once)
  console.log(['sound          files  loudest 50 ms    peak   dB', ...all.map(([n, c, rms, peak]) => `${n.padEnd(16)}${c}       ${say(rms)}${say(peak)}`), `the TV                  ${say(tv.rms)}${say(tv.peak)}`].join('\n'))
  const [, , quiet, still] = all.shift()!
  for (const [n, , rms, peak] of all) { expect(Math.max(rms / quiet, peak / still), n).toBeGreaterThan(1.3); expect(rms, n).toBeLessThan(tv.rms); expect(dB(peak), n).toBeLessThan(-20); expect(dB(rms), n).toBeGreaterThan(-46) }
  expect(await page.evaluate(() => ['sigh', 'nonsense', 'toString', ''].map(n => window.__STAGE!.sound.play(n)))).toEqual([false, false, false, false])
})

test('things sound when they are used, and lighting them up is silent', async ({ page }) => {
  await clip(page)
  await open(page, '/'); await press(page); await loaded(page); await names(page)
  const act = (id: string) => page.evaluate(id => window.__STAGE!.activate(id), id), light = async (ids: string[]) => { for (const id of ids) await page.evaluate(id => window.__STAGE!.highlight(id), id); await page.evaluate(() => window.__STAGE!.highlight(null)) }
  await light(['handle', 'slot', 'light', 'cv']); expect(await played(page)).toEqual([])
  await act('light'); expect(await played(page)).toEqual(['timer'])
  await act('slot'); expect(await played(page)).toEqual(['flap']); await page.waitForFunction(() => !window.__STAGE!.state().moving)
  await act('note'); expect(await played(page)).toEqual(['paper']); await page.keyboard.press('Escape')
  await go(page, 'hub'); await go(page, 'door'); await played(page)
  await act('handle')
  const way = await played(page)
  expect(way.slice(0, 3)).toEqual(['lock', 'door', 'sigh']); expect(way.slice(3).join(' ')).toMatch(/^(stone )+(lino ?)+$/)
  await settled(page, 'hub'); expect(await played(page)).toEqual(['shut'])
  await light(['tv', 'pc', 'cereal']); expect(await played(page)).toEqual([])
  for (const [view, id, up, down] of [['cereal', 'cereal', ['box', 'card'], ['box', 'card_down']], ['bookshelf', 'book_1', ['slide', 'book'], ['book_down']], ['figurines', 'figurine_door', ['plastic'], ['plastic_down']], ['figurines', 'figurine_player', ['plastic'], ['plastic_down']], ['figurines', 'figurine_suitcase', ['plastic'], ['plastic_down']]] as const) {
    await go(page, view); await act(id); expect(await played(page), id).toEqual(up)
    await page.waitForTimeout(700); await page.evaluate(() => window.__STAGE!.putBack()); await page.waitForFunction(() => !window.__STAGE!.state().held); expect(await played(page), id).toEqual(down)
  }
  await go(page, 'diplomas'); await act('frame_1'); expect(await played(page)).toEqual(['frame'])
  await go(page, 'tv'); await act('button_up'); expect(await played(page)).toEqual(['button'])
})

// ---------- at the window ----------
type Air = { code: number; wind?: number; at: string }
/** Stockholm in December, sunrise 08:44: `code` as in the weather answer, `wind` in m/s, `at` the time on the clock. */
async function weather(page: Page, air: Air) {
  await page.clock.setFixedTime(new Date(`2026-12-22T${air.at}:00+01:00`))
  await answer(page, air)
}
async function answer(page: Page, air: Air) {
  await page.unroute('**/api/weather'); await page.route('**/api/weather', r => r.fulfill({ json: { temperature: 1, code: air.code, wind: (air.wind ?? 2) * 3.6, isDay: true, sunrise: '2026-12-22T08:44', sunset: '2026-12-22T14:49', state: 'live' } }))
}
/** Birds and cars come as soon (0) or as late (.999) as they ever do. Not before the room is built: three.js needs real chance for its names. */
const chance = (page: Page, v: number) => page.evaluate(v => { Math.random = () => v }, v)
/** The loudest twentieth of a second at the window within some seconds. */
const loudest = (page: Page, seconds: number) => page.evaluate(async s => { const end = performance.now() + s * 1000; let most = 0; while (performance.now() < end) { await new Promise(r => setTimeout(r, 20)); most = Math.max(most, window.__STAGE!.sound.state(2400).window.rms) } return most }, seconds)
/** The weather has changed all the way. */
const changed = (page: Page) => page.waitForTimeout(6000 * WINDOW.change)
const HEARD: Record<string, Air> = {
  'light rain': { code: 61, at: '12:00' }, 'heavy rain': { code: 65, at: '12:00' }, 'hard wind': { code: 3, wind: 14, at: '12:00' }, 'clear morning': { code: 0, at: '09:15' },
  'clear afternoon': { code: 0, at: '14:00' }, snow: { code: 73, at: '12:00' }, fog: { code: 45, at: '12:00' }, 'clear evening': { code: 0, at: '21:30' }, 'clear night': { code: 0, at: '02:00' },
}

test('the window: how loud every weather is there, in the room and in the stairwell', async ({ page }) => {
  test.setTimeout(400_000)
  await clip(page); await tone(page)
  const rows = [`${'dB'.padEnd(18)}  window  loudest   music      TV |    room   music | stairwell`], at: Record<string, number> = {}, inRoom: Record<string, number> = {}
  let tv = 0, music = 0
  for (const [name, air] of Object.entries(HEARD)) {
    await weather(page, air); await page.goto('about:blank'); await open(page, '/#window'); await chance(page, 0); await press(page); await loaded(page); await changed(page)
    const bird = await loudest(page, ['clear morning', 'clear evening', 'clear night'].includes(name) ? 14 : 1)
    await chance(page, .999); await page.waitForTimeout(12_000) // what has come is over
    const s = await heard(page); at[name] = dB(s.window.rms); music = dB(s.music.rms)
    expect(dB(s.tv.rms), `TV, ${name}`).toBeLessThan(-70)
    await go(page, 'hub'); await rest(page); const r = await heard(page); inRoom[name] = dB(r.window.rms)
    await go(page, 'door'); await rest(page); const d = await heard(page)
    expect(d.window.peak, `stairwell, ${name}`).toBeLessThan(1e-5)
    if (name !== 'heavy rain') expect(r.window.peak, `room, ${name}`).toBeLessThan(1e-4)
    rows.push(`${name.padEnd(18)}${say(s.window.rms)} ${say(bird)}${say(s.music.rms)}${say(s.tv.rms)} |${say(r.window.rms)}${say(r.music.rms)} | ${say(d.window.rms)}`)
    if (name === 'heavy rain') { await go(page, 'tv'); await playing(page); await rest(page); tv = dB((await heard(page)).tv.rms) }
  }
  console.log([...rows, `the TV in front of it ${tv.toFixed(1)}`].join('\n'))
  for (const [name, v] of Object.entries(at)) { expect(v, name).toBeLessThan(tv - 3); expect(v, name).toBeLessThan(music + 2); expect(v, `${name} is there`).toBeGreaterThan(-75) }
  expect(at['heavy rain']).toBeGreaterThan(at['light rain'] + 3)
  for (const n of ['snow', 'fog']) expect(at[n], n).toBeLessThan(at['light rain'] - 15)
  expect(inRoom['heavy rain']).toBeLessThan(at['heavy rain'] - 12); expect(inRoom['heavy rain']).toBeGreaterThan(-65)
  for (const n of ['clear evening', 'clear night']) expect(at[n], n).toBeLessThan(at['clear afternoon'] - 4)
})

test('the window: a bird on a clear morning and a car at night, neither at noon, and not all the time', async ({ page }) => {
  await clip(page); await tone(page)
  for (const [name, wait] of [['clear morning', 14], ['clear night', 14], ['clear afternoon', 14]] as const) {
    await weather(page, HEARD[name]); await page.goto('about:blank'); await open(page, '/#hub'); await chance(page, .999); await press(page); await loaded(page); await changed(page)
    await go(page, 'window'); await rest(page)
    const quiet = await loudest(page, 2)
    await go(page, 'hub'); await chance(page, 0); await go(page, 'window')
    const most = await loudest(page, wait)
    console.log(`${name}: ${say(quiet)} dB before anything passes, ${say(most)} at the loudest`)
    if (name === 'clear afternoon') expect(dB(most)).toBeLessThan(dB(quiet) + 3)
    else { expect(dB(most)).toBeGreaterThan(dB(quiet) + 5); expect(dB(most)).toBeLessThan(-34) }
  }
})

test('the window: it comes and goes with the camera, the music makes room, the weather can change, and the switch and a hidden tab silence it', async ({ page }) => {
  await clip(page); await tone(page)
  await page.addInitScript(() => { const own = window.setInterval, w = window as unknown as { again: () => void }; window.setInterval = ((f: () => void, ms: number) => { if (ms === 15 * 60_000) w.again = f; return own(f, ms) }) as typeof setInterval })
  // The real clock: a set one brings its own setInterval.
  await answer(page, HEARD['light rain']); await open(page, '/#hub'); await press(page); await loaded(page); await changed(page)
  const walk = (to: string) => page.evaluate(async to => {
    const { sound } = window.__STAGE!, all: number[] = [], end = performance.now() + 3000
    location.hash = to
    while (performance.now() < end) { await new Promise(r => setTimeout(r, 25)); all.push(sound.state(2048).window.rms) }
    return all
  }, to)
  const before = await heard(page), come = await walk('window'), there = await heard(page), gone = await walk('hub')
  for (const [to, w] of [['window', come], ['hub', gone]] as const) console.log(`to ${to}, ${w.length} looks: ${w.filter((_, i) => i % 6 === 0).map(v => say(v).trim()).join(' ')}`)
  expect(come[0]).toBeLessThan(1e-4); expect(gone.at(-1)).toBeLessThan(1e-4)
  for (const w of [come, gone]) expect(w.filter(v => v > there.window.rms * .1 && v < there.window.rms * .7).length, 'on the way').toBeGreaterThan(2)
  expect(there.music.rms / before.music.rms).toBeCloseTo(WINDOW.music, 1)
  await rest(page); expect((await heard(page)).music.rms / before.music.rms).toBeCloseTo(1, 1)
  await go(page, 'window'); await rest(page)
  const change = async (air: Air) => { await answer(page, air); await page.evaluate(() => (window as unknown as { again: () => void }).again()); await changed(page); return dB((await heard(page)).window.rms) }
  const light = dB((await heard(page)).window.rms), heavy = await change(HEARD['heavy rain']), fog = await change(HEARD.fog)
  console.log(`standing there: ${light.toFixed(1)} dB in light rain, ${heavy.toFixed(1)} when it gets heavy, ${fog.toFixed(1)} in the fog after it`)
  expect(heavy).toBeGreaterThan(light + 3); expect(fog).toBeLessThan(light - 15)
  await change(HEARD['heavy rain'])
  await on(page, false); await rest(page); expect((await heard(page, 4096)).window.peak).toBeLessThan(1e-4)
  await on(page, true); await rest(page); expect(dB((await heard(page)).window.rms)).toBeGreaterThan(heavy - 3)
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) })
  await expect.poll(() => heard(page)).toMatchObject({ context: 'suspended', window: { peak: 0 }, left: { peak: 0 } })
})

test('the window: ?weather= and ?time= steer what is heard', async ({ page }) => {
  await clip(page); await tone(page)
  await weather(page, { code: 0, at: '12:00' })
  const all: Record<string, number> = {}
  for (const q of ['weather=rain', 'weather=snow', 'time=day', 'time=night']) { await page.goto('about:blank'); await open(page, `/?${q}#window`); await chance(page, .999); await press(page); await loaded(page); await changed(page); all[q] = dB((await heard(page)).window.rms) }
  console.log(Object.entries(all).map(([q, v]) => `?${q} ${v.toFixed(1)} dB`).join(', '))
  expect(all['weather=snow']).toBeLessThan(all['weather=rain'] - 15); expect(all['time=night']).toBeLessThan(all['time=day'] - 4)
})
