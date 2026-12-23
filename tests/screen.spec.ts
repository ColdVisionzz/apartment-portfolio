import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'
import type {} from '../src/engine/stage'

// Rustam's laptop showed half letters. So this looks at the letters themselves, on the way in, on arrival and while the view leans.
// npm test keeps the pictures in test-results/. SCREEN_SHOTS=<folder> puts them somewhere else.
const SIZES: [w: number, h: number, dpr: number][] = [[1440, 900, 1], [1440, 900, 1.25], [1440, 900, 1.5], [1280, 800, 2], [412, 915, 2.625], [915, 412, 2.625], [1037, 683, 1.5], [1713, 767, 1]]
const LOOKS = { 'on-the-way': { glide: .72 }, arriving: { glide: .9 }, there: {}, 'lean-left': { yaw: 5, pitch: 2 }, 'lean-right': { yaw: -5, pitch: -2 } }

const WINDOWS = { 'greeting.txt': '', cv: '', blog: 'http://localhost:4175' } // the sample posts are on an address of their own

/** Boxes round every line in the open window as shares of the picture, and how dark the painted picture is there. */
const linesOf = (page: Page, id: string) => page.evaluate(id => {
  const desk = document.querySelector<HTMLElement>('.desk')!, was = desk.style.transform
  desk.style.transform = 'none'
  const at = desk.getBoundingClientRect(), r = document.createRange(), all: { x: number; y: number; w: number; h: number }[] = []
  const panes = [...desk.querySelectorAll<HTMLElement>(`[data-win="${id}"] .text`)].filter(p => p.offsetWidth)
  for (const pane of panes) for (const p of pane.querySelectorAll('p,li,h3,h4,h5,dt,dd,nav span')) {
    r.selectNodeContents(p); const see = pane.getBoundingClientRect()
    for (const b of r.getClientRects()) {
      if (b.y < see.y || b.bottom > see.bottom || p.closest('[aria-current]') || p.querySelector('p,li,button') || (p as HTMLElement).closest('pre')) continue
      const y = (b.y - at.y) / at.height, h = b.height / at.height, x = (b.x - at.x) / at.width, w = b.width / at.width, last = all.at(-1)
      if (last && Math.abs(last.y - y) < h / 2) last.w = Math.max(last.w, x + w - last.x); else if (w > .1) all.push({ x, y, w, h })
    }
  }
  desk.style.transform = was
  return all
}, id)
/** Average darkness of a line, against the paper just above it. `to` takes a share of the picture to a pixel. */
async function ink(png: Buffer, to: (u: number, v: number) => [number, number], l: { x: number; y: number; w: number; h: number }) {
  const { data, info } = await sharp(png).greyscale().raw().toBuffer({ resolveWithObject: true })
  let sum = 0, n = 0; const seen: number[] = []
  for (let i = 0; i <= 600; i++) for (let j = 0; j <= 24; j++) {
    const [x, y] = to(l.x + l.w * i / 600, l.y + l.h * j / 24).map(Math.floor)
    const c = data[(y * info.width + x) * info.channels]; if (c === undefined) continue
    seen.push(c); sum += c; n++
  }
  const paper = seen.sort((a, b) => a - b)[Math.floor(n * .9)]
  return 1 - sum / n / paper
}

for (const [width, height, deviceScaleFactor] of SIZES) test.describe(`${width}x${height} at ${deviceScaleFactor}`, () => {
  test.use({ viewport: { width, height }, deviceScaleFactor })
  for (const [id, at] of Object.entries(WINDOWS)) test(`every line of ${id} is whole, before, during and after the move and while the view leans`, async ({ page, browserName }, info) => {
    test.skip(id !== 'greeting.txt' && (![1440, 412, 915].includes(width) || deviceScaleFactor === 1.25), 'the greeting shows the odd sizes')
    await page.goto(`${at}/?still=1#pc`); await page.waitForFunction(() => window.__READY === true && window.__STAGE!.state().home, undefined, { timeout: 60_000 })
    if (id !== 'greeting.txt') await page.locator(`.desk [data-open="${id}"]:visible`).first().click()
    if (id === 'blog' && width !== 1440) await page.locator('nav button').first().click()
    await page.mouse.move(0, 0); await page.waitForTimeout(300)
    const lines = await linesOf(page, id), picture = Buffer.from((await page.evaluate(() => (window.__STAGE!.screen.uniforms.map.value!.image as HTMLCanvasElement).toDataURL('image/png'))).split(',')[1], 'base64')
    expect(lines.length).toBeGreaterThan(5)
    for (const [name, look] of Object.entries(LOOKS)) {
      const corners = await page.evaluate(l => { const s = window.__STAGE!; s.screen.uniforms.cursor.value.set(0, 0, 0, 0); s.look(l); return s.corners('screen_pc')! }, look) // without the cursor, which is not in the painted picture
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))) // Firefox shows a canvas one frame late
      const m = await page.evaluate(c => window.__STAGE!.screen && (() => { // the same matrix the HTML gets
        const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = c, ax = x1 - x2, ay = y1 - y2, bx = x3 - x2, by = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, d = ax * by - bx * ay
        const g = (sx * by - bx * sy) / d, k = (ax * sy - sx * ay) / d
        return [x1 - x0 + g * x1, x3 - x0 + k * x3, x0, y1 - y0 + g * y1, y3 - y0 + k * y3, y0, g, k]
      })(), corners)
      const to = (u: number, v: number): [number, number] => { const w = m[6] * u + m[7] * v + 1; return [(m[0] * u + m[1] * v + m[2]) / w * deviceScaleFactor, (m[3] * u + m[4] * v + m[5]) / w * deviceScaleFactor] }
      const png = await page.screenshot({ path: `${process.env.SCREEN_SHOTS ?? info.outputDir}/${browserName}-${id}-${name}-${width}x${height}@${deviceScaleFactor}.png` })
      // On the way there a part of the screen can still be outside the picture of a standing phone. Only what is inside counts, in both pictures.
      const inside = lines.map(l => { let w = l.w; while (w > 0 && Math.max(to(l.x + w, l.y)[0], to(l.x + w, l.y + l.h)[0]) >= width * deviceScaleFactor) w -= .01; return { ...l, w } })
      expect(inside.filter(l => l.w > .1).length).toBe(lines.length)
      const should = await Promise.all(inside.map(l => ink(picture, (u, v) => [u * 2048, v * 1536], l))), got = await Promise.all(inside.map(l => ink(png, to, l)))
      // Not to the digit: the glass bulges and has shade of its own, and at 9 px, on the way, thin strokes blur into the paper. Lines that vanished would be near 0.
      got.forEach((g, i) => { expect.soft(g / should[i], `${name}, line ${i + 1}`).toBeGreaterThan(name === 'on-the-way' ? .5 : .6); expect.soft(g / should[i], `${name}, line ${i + 1}`).toBeLessThan(1.4) })
    }
  })
})
