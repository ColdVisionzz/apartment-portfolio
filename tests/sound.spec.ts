import { expect, test, type Page } from '@playwright/test'
import type {} from '../src/engine/stage'

// Everything here is measured on what leaves the limiter. The clips are half a minute of one steady tone, so levels can be compared.
const heard = (page: Page) => page.evaluate(() => {
  const s = window.__STAGE!.sound.state()
  return { ...s, level: Math.hypot(...s.rms) }
})
const clip = (page: Page, file = 'clip-sound') => page.route('**/clips/*', r => r.fulfill({ path: `tests/${file}.mp4`, contentType: 'video/mp4' }))
/** Only the TV: the other sounds would blur its level. They have tests of their own at the end. */
const ready = async (page: Page) => { await page.waitForFunction(() => window.__READY === true); await page.evaluate(() => window.__STAGE!.sound.alone()) }
const open = async (page: Page, url: string) => {
  await page.goto(url)
  await ready(page)
}
const press = (page: Page) => page.keyboard.press('Tab') // a click could land on something
const go = async (page: Page, view: string) => {
  await page.evaluate(v => { location.hash = v }, view)
  await page.waitForFunction(v => { const s = window.__STAGE!.state(); return s.view === v && !s.moving }, view)
}
/** The level once it has stopped changing. */
async function level(page: Page) {
  let last = await heard(page), calm = 0 // twice in a row, or a stutter in a fade looks like the end of it
  await expect.poll(async () => { const now = await heard(page), same = now.level > .0005 && Math.abs(now.level / last.level - 1) < .02 && Math.abs(now.pan - last.pan) < .005; last = now; calm = same ? calm + 1 : 0; return calm > 1 }, { intervals: [250], timeout: 15_000 }).toBe(true)
  return last
}
const silent = (page: Page) => expect.poll(async () => (await heard(page)).peak, { timeout: 10_000 }).toEqual([0, 0])
/** The picture really moves on. */
const runs = async (page: Page) => {
  const time = () => page.evaluate(() => window.__STAGE!.state().tv!.time), was = await time()
  await expect.poll(time, { timeout: 15_000 }).toBeGreaterThan(was)
}

test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 800, height: 500 }) })

test('nothing sounds before the first press, the picture runs anyway, and the press starts the sound', async ({ page }) => {
  await clip(page)
  await page.addInitScript(() => { const Own = window.AudioContext, w = window as unknown as { made: number }; w.made = 0; window.AudioContext = class extends Own { constructor() { super(); w.made++ } } })
  const made = () => page.evaluate(() => (window as unknown as { made: number }).made)
  await open(page, '/#tv')
  await runs(page)
  expect(await heard(page)).toMatchObject({ context: 'none', muted: true, peak: [0, 0] })
  expect(await made()).toBe(0)
  await page.mouse.click(400, 480) // the floor
  expect((await level(page)).context).toBe('running')
  expect(await made()).toBe(1)
  await runs(page)
})

test('a key starts it too', async ({ page }) => {
  await clip(page)
  await open(page, '/#tv')
  await page.keyboard.press('Tab')
  await level(page)
})

test('faint and to the right in the room, stronger and straight ahead at the TV, nothing behind the door', async ({ page }) => {
  await clip(page)
  await open(page, '/#hub'); await press(page)
  await page.waitForFunction(() => { const s = window.__STAGE!.state(); return s.view === 'hub' && !s.moving })
  const hub = await level(page)
  expect(hub.pan).toBeGreaterThan(.2)
  expect(hub.rms[1]).toBeGreaterThan(hub.rms[0] * 1.3)
  await go(page, 'tv')
  const tv = await level(page)
  expect(tv.level).toBeGreaterThan(hub.level * 2)
  expect(Math.max(...tv.peak)).toBeLessThan(.12) // background level, also close up
  expect(tv.pan).toBeCloseTo(0, 2)
  expect(tv.rms[1] / tv.rms[0]).toBeCloseTo(1, 1)
  await go(page, 'door')
  await silent(page)
})

test('the switch silences it, and the choice survives a reload', async ({ page }) => {
  await clip(page)
  await open(page, '/#tv'); await press(page); await level(page)
  const set = (on: boolean) => page.evaluate(on => window.__STAGE!.sound.set(on), on)
  await set(false)
  await expect.poll(async () => Math.max(...(await heard(page)).peak)).toBeLessThan(1e-4)
  await page.reload(); await ready(page)
  await press(page); await runs(page)
  expect(await heard(page)).toMatchObject({ on: false, context: 'none', muted: true, peak: [0, 0] })
  await set(true)
  await level(page)
  await page.reload(); await ready(page)
  await press(page)
  expect((await level(page)).on).toBe(true)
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
  for (const view of ['hub', 'pc', 'cereal', 'bookshelf', 'figurines', 'tv', 'diplomas', 'window']) { await go(page, view); await expect(button).toBeVisible(); expect(await button.evaluate(b => { const r = b.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b }), view).toBe(true) }
  await go(page, 'bookshelf'); await page.evaluate(() => window.__STAGE!.activate('book_1')); await expect(button).toBeVisible()
  await button.click(); await expect(button).toHaveText('Sound on')
  await level(page)
})

test('a hidden tab is silent, and the sound comes back with it', async ({ page }) => {
  await clip(page)
  await open(page, '/#tv'); await press(page); const before = await level(page)
  const hidden = (on: boolean) => page.evaluate(on => { Object.defineProperty(document, 'hidden', { value: on, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }, on)
  await hidden(true)
  await expect.poll(() => heard(page)).toMatchObject({ context: 'suspended', peak: [0, 0] })
  expect(await page.evaluate(() => window.__STAGE!.state().tv!.paused)).toBe(true)
  await hidden(false)
  expect((await level(page)).level / before.level).toBeCloseTo(1, 0)
  await runs(page)
})

test('lower while something is held, without stopping, and back up when it is put down', async ({ page }) => {
  await clip(page)
  await open(page, '/#cereal'); await press(page); const before = await level(page)
  await page.evaluate(() => window.__STAGE!.activate('cereal'))
  await expect.poll(async () => (await heard(page)).duck).toBeLessThan(.31)
  const held = await level(page)
  expect(held.level / before.level).toBeGreaterThan(.2); expect(held.level / before.level).toBeLessThan(.4)
  await runs(page)
  await page.evaluate(() => window.__STAGE!.putBack())
  await expect.poll(async () => (await heard(page)).duck).toBeGreaterThan(.97)
  expect((await level(page)).level / before.level).toBeCloseTo(1, 1)
})

test('changing channel gives a short burst of static, and the hum can be heard under a silent film', async ({ page }) => {
  await clip(page, 'clip') // no sound track
  await open(page, '/#tv'); await press(page)
  await expect.poll(async () => { const s = await heard(page); return s.context === 'running' && !s.muted }).toBe(true)
  // Looks every frame, because it is short.
  const loudest = await page.evaluate(async () => {
    const { sound, activate } = window.__STAGE!, end = performance.now() + 1000
    let most = 0
    activate('button_up')
    while (performance.now() < end) { await new Promise(requestAnimationFrame); most = Math.max(most, ...sound.state().peak) }
    return most
  })
  expect(loudest).toBeGreaterThan(.004); expect(loudest).toBeLessThan(.12)
  // Round and round, so no next channel stops the hum.
  await page.evaluate(() => { setInterval(() => { document.querySelector('video')!.loop = true; window.__STAGE!.sound.hum(true) }, 20) })
  const { peak } = await level(page)
  expect(Math.max(...peak)).toBeLessThan(.05)
})

test('the other sounds: the house hums, the stairwell is heard at the door only, and all of it obeys the switch', async ({ page }) => {
  await clip(page, 'clip') // no sound track
  await page.goto('/'); await page.waitForFunction(() => window.__READY === true)
  expect(await heard(page)).toMatchObject({ context: 'none', peak: [0, 0] })
  await press(page)
  const loud = async () => Math.max(...(await heard(page)).peak)
  await expect.poll(loud, { timeout: 15_000 }).toBeGreaterThan(.0005) // the stairwell
  await go(page, 'hub')
  await expect.poll(loud, { timeout: 15_000 }).toBeGreaterThan(.0005) // strip light and fan
  expect(await loud()).toBeLessThan(.15)
  await page.evaluate(() => window.__STAGE!.sound.set(false))
  await expect.poll(loud).toBeLessThan(1e-4)
  await page.evaluate(() => window.__STAGE!.sound.play('lock'))
  await page.waitForTimeout(300)
  expect(await loud()).toBeLessThan(1e-4)
})

test('every small sound can be heard and none is loud, and the sigh is a gap until there is a recording', async ({ page }) => {
  await page.goto('/'); await page.waitForFunction(() => window.__READY === true); await press(page)
  await expect.poll(async () => (await heard(page)).context).toBe('running')
  await expect.poll(() => page.evaluate(() => window.__STAGE!.sound.play('key')), { timeout: 15_000 }).toBe(true) // the last one made
  await page.waitForTimeout(500)
  const peaks = await page.evaluate(async () => {
    const { sound } = window.__STAGE!, most = async () => { const end = performance.now() + 500; let m = 0; while (performance.now() < end) { await new Promise(requestAnimationFrame); m = Math.max(m, ...sound.state().peak) } return m }
    const all: Record<string, number> = { quiet: await most() }
    for (const name of ['lock', 'door', 'timer', 'box', 'key'] as const) { sound.play(name); all[name] = await most() }
    return all
  })
  console.log(JSON.stringify(peaks))
  for (const [name, peak] of Object.entries(peaks)) { expect(peak, name).toBeLessThan(.15); if (name !== 'quiet') expect(peak, name).toBeGreaterThan(peaks.quiet * 1.5) }
  expect(await page.evaluate(() => window.__STAGE!.sound.play('sigh'))).toBe(false)
})
