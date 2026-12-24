import { expect, test, type Page } from '@playwright/test'
import type {} from '../src/engine/stage'

// No physical object is ever sharp: everything in the flat and the stairwell is made of the same big pixels, also in the hand and close up.
// Only the picture on the computer's glass is finer, as Rustam approved it.
const SIZES = [[1440, 900, 1], [412, 915, 2], [915, 412, 2]] as const
const VIEWS = ['door', 'noticeboard', 'hub', 'cereal', 'bookshelf', 'figurines', 'tv', 'diplomas', 'window', 'calendar', 'pc']
const HELD: [view: string, ids: string[]][] = [['door', ['cv']], ['cereal', ['cereal']], ['bookshelf', [1, 2, 3, 4].map(n => `book_${n}`)], ['figurines', [1, 2, 3, 4].map(n => `figurine_${n}`)]]
const open = async (page: Page, url: string) => { await page.goto(url); await page.waitForFunction(() => window.__READY === true && window.__STAGE!.state().home, undefined, { timeout: 60_000 }) }
const go = async (page: Page, view: string) => { await page.evaluate(v => { location.hash = v }, view); await expect.poll(() => page.evaluate(() => { const s = window.__STAGE!.state(); return `${s.view} ${s.held} ${s.moving}` })).toBe(`${view} null false`) }
/** How many screen pixels of the canvas differ from the corner of the big pixel they belong to, not counting the computer's glass when it is close. */
const finer = (page: Page) => page.evaluate(() => {
  const s = window.__STAGE!; s.look({ fresh: true })
  const from = document.querySelector('canvas')!, { width: w, height: h } = from, c = document.createElement('canvas'), k = s.state().shift.scale; c.width = w; c.height = h
  const g = c.getContext('2d')!; g.drawImage(from, 0, 0)
  const d = new Uint32Array(g.getImageData(0, 0, w, h).data.buffer), b = s.state().view === 'pc' ? s.outline('screen_pc')! : null, r = w / from.getBoundingClientRect().width
  let n = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[y * w + x] !== d[(y - y % k) * w + x - x % k] && !(b && x >= b.x * r - k && x <= (b.x + b.width) * r + k && y >= b.y * r - k && y <= (b.y + b.height) * r + k)) n++
  return { n, k, colours: new Set(d).size }
})

for (const [width, height, deviceScaleFactor] of SIZES) test.describe(`${width}x${height}`, () => {
  test.use({ viewport: { width, height }, deviceScaleFactor })
  test('every view, lit and unlit, is made of the big pixels of the room and nothing finer', async ({ page }) => {
    test.setTimeout(120_000)
    await open(page, '/?still=1')
    for (const v of VIEWS) {
      await go(page, v)
      const p = await finer(page); expect(p.k).toBeGreaterThan(1); expect(p.colours, v).toBeGreaterThan(40); expect(p.n, v).toBe(0)
      for (const id of v === 'door' ? ['ad', 'slot', 'cv'] : v === 'noticeboard' ? ['ad'] : []) { await page.evaluate(i => window.__STAGE!.highlight(i), id); expect((await finer(page)).n, `${v}, ${id} lit`).toBe(0); await page.evaluate(() => window.__STAGE!.highlight(null)) }
    }
  })
  test('so is every object in the hand, on its way there, and turned', async ({ page }) => {
    test.setTimeout(120_000)
    await open(page, '/?still=1')
    for (const [view, ids] of HELD) for (const id of ids) {
      await go(page, view); await page.evaluate(i => window.__STAGE!.hold(i, 0, 0), id); expect(await page.evaluate(() => window.__STAGE!.state().held)).toBe(id)
      for (const way of [0, .5, 1]) { await page.evaluate(w => window.__STAGE!.carry(w), way); expect((await finer(page)).n, `${id} at ${way}`).toBe(0) }
      await page.evaluate(() => window.__STAGE!.turn(35, 20)); expect((await finer(page)).n, `${id} turned`).toBe(0)
      await page.evaluate(() => window.__STAGE!.putBack())
    }
  })
  test('"Read" is in plain sight and opens the text of the box, the books and the CV', async ({ page }) => {
    await open(page, '/?still=1')
    for (const [view, ids] of HELD.slice(0, 3)) for (const id of ids) {
      await go(page, view); await page.evaluate(i => window.__STAGE!.activate(i), id)
      const read = page.getByRole('button', { name: 'Read', exact: true }); await expect(read).toBeInViewport({ ratio: 1 })
      const b = (await read.boundingBox())!; console.log(`${width}x${height} ${id}: Read ${Math.round(b.width)}x${Math.round(b.height)} at ${Math.round(b.x)},${Math.round(b.y)}`)
      await read.click(); const text = page.getByRole('dialog'); await expect(text).toBeVisible(); expect((await text.innerText()).length, id).toBeGreaterThan(80)
      await page.keyboard.press('Escape'); await expect(text).toBeHidden()
      await page.evaluate(() => window.__STAGE!.putBack())
    }
  })
})
