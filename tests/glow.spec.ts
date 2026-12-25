import { expect, test, type Page } from '@playwright/test'
import { label, lines, TOYS } from '../src/content/content'
import type {} from '../src/engine/stage'

const open = async (page: Page, url: string) => { await page.goto(url); await page.waitForFunction(() => window.__READY === true) }
const state = (page: Page) => page.evaluate(() => window.__STAGE!.state())
const go = async (page: Page, view: string) => { await page.evaluate(v => { location.hash = `#${v}` }, view); await page.waitForFunction(v => { const s = window.__STAGE!.state(); return window.__READY && s.view === v && !s.moving }, view) }

// ---------- only what matters lights up ----------
const n = (id: string, count: number) => Array.from({ length: count }, (_, i) => `${id}_${i + 1}`)
const toys = TOYS.map(t => `figurine_${t}`)
/** What may light up, in each view. Everything else in the room never does. */
const LIT: Record<string, string[]> = {
  door: ['cv', 'slot', 'handle', 'light', 'noticeboard', 'ad'], noticeboard: ['ad'], hub: ['bookshelf', 'diplomas', 'window', 'calendar', 'cereal', 'pc', 'figurines', 'tv'], cereal: ['cereal'], pc: [], bookshelf: n('book', 4),
  figurines: toys, tv: ['button_up', 'button_down'], diplomas: n('frame', 9), window: [], calendar: ['page'],
}
/** Which of them a thing in the scene belongs to, by the names of itself and what it is part of. */
const OWNER: Record<string, Record<string, string>> = {
  door: { cv: 'cv', slot: 'slot', flap_slot: 'slot', sticker: 'slot', handle: 'handle', 'prop:light_button': 'light', 'prop:noticeboard': 'noticeboard', cv_ad: 'ad' }, noticeboard: { cv_ad: 'ad' },
  hub: { 'prop:bookcase': 'bookshelf', ...Object.fromEntries(n('prop:book', 4).map(b => [b, 'bookshelf'])), 'prop:frames': 'diplomas', window: 'window', pane: 'window', 'prop:calendar': 'calendar', 'prop:cereal': 'cereal', 'prop:pc': 'pc', 'prop:shelf': 'figurines', ...Object.fromEntries(toys.map(t => `prop:${t}`).map(b => [b, 'figurines'])), 'prop:tv': 'tv', 'prop:tv_stand': 'tv' },
  cereal: { 'prop:cereal': 'cereal' }, pc: {}, bookshelf: Object.fromEntries(n('book', 4).map(b => [`prop:${b}`, b])), figurines: Object.fromEntries(toys.map(b => [`prop:${b}`, b])),
  tv: { button_up: 'button_up', button_down: 'button_down' }, diplomas: Object.fromEntries(n('frame', 9).map(f => [f, f])), window: {}, calendar: { 'prop:calendar': 'page' },
}
for (const [w, h] of [[1440, 900], [412, 915]]) test(`every object in every view at ${w}x${h}: only the listed ones have a highlight, a name, a pointer or a place in the tab order`, async ({ page }) => {
  test.setTimeout(260_000)
  await page.setViewportSize({ width: w, height: h })
  await open(page, '/?still=1')
  let walked = 0
  for (const [view, allowed] of Object.entries(LIT)) {
    if (view !== 'door') await go(page, view)
    expect((await page.evaluate(() => window.__STAGE!.hotspots())).map(s => s.id).sort(), view).toEqual([...allowed].sort())
    const stops = await page.locator('.hud .spots > *').evaluateAll(l => l.map(b => b.getAttribute('aria-label')))
    expect(stops.sort(), view).toEqual(allowed.map(label).sort())
    // Asked for by name, by click or by focus, nothing else answers either.
    for (const id of ['books', 'curtains', 'radiator', 'chair', 'mug', 'plant', 'bed', 'lamp', 'strip', 'floor', 'stain', 'vhs', 'desk']) {
      expect(await page.evaluate(id => { window.__STAGE!.highlight(id); const s = window.__STAGE!.state(); return [s.lit, Object.keys(s.glow)] }, id), `${view}: ${id}`).toEqual([null, []])
    }
    const places = h > w && ['hub', 'figurines'].includes(view) ? [0, 1, 2] : h > w && ['diplomas'].includes(view) ? [0, 1] : [0]
    for (const slide of places) {
      // One point on every object that can be seen, found by looking through a grid of the picture.
      const points = await page.evaluate(([slide, owners]) => {
        window.__STAGE!.look(innerHeight > innerWidth ? { slide: slide as number } : {})
        const seen = new Map<string, { x: number; y: number; owner: string | null; depth: number }>(), step = Math.max(8, innerWidth / 110)
        for (let y = step / 2; y < innerHeight; y += step) for (let x = step / 2; x < innerWidth; x += step) {
          const chain = window.__STAGE!.under(x, y); if (!chain) continue
          const owner = chain.map(c => (owners as Record<string, string>)[c]).find(Boolean) ?? null, key = `${chain.join('<')}#${owner}`
          const was = seen.get(key); if (!was || Math.random() < .2) seen.set(key, { x, y, owner, depth: (was?.depth ?? 0) + 1 })
        }
        return [...seen].map(([key, p]) => ({ key, ...p }))
      }, [slide, OWNER[view]] as const)
      expect(points.length, view).toBeGreaterThan(['pc', 'door', 'calendar'].includes(view) ? 1 : 3)
      for (const p of points) {
        if (await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName !== 'CANVAS', p)) continue // one of the page's own controls
        await page.mouse.move(p.x, p.y)
        const now = await page.evaluate(() => { const { lit, glow } = window.__STAGE!.state(); return { lit, glow: Object.keys(glow), word: document.querySelector('.hud .word')!.textContent, cursor: document.querySelector('canvas')!.style.cursor } })
        expect(now, `${view} ${slide}: ${p.key} at ${p.x},${p.y}`).toEqual(p.owner ? { lit: p.owner, glow: p.owner === 'page' ? [] : [p.owner], word: p.owner === 'page' ? '' : label(p.owner), cursor: 'pointer' } : { lit: null, glow: [], word: '', cursor: '' })
        walked++
      }
      await page.mouse.move(-1, -1)
    }
  }
  console.log(`${w}x${h}: ${walked} objects walked over`)
  expect(walked).toBeGreaterThan(60)
})

test('things that never light up still answer a click with a dry line, and ordinary books do nothing', async ({ page }) => {
  await open(page, '/?still=1#hub')
  const click = (part: string) => page.evaluate(part => {
    for (let y = innerHeight / 4; y < innerHeight; y += 10) for (let x = 5; x < innerWidth; x += 10) if (window.__STAGE!.under(x, y)?.includes(part)) return { x, y }
    return null
  }, part).then(async p => { expect(p, part).not.toBeNull(); await page.mouse.click(p!.x, p!.y) })
  for (const [part, line] of [['prop:radiator', lines.radiator], ['prop:chair', lines.chair], ['curtains', lines.curtains], ['prop:mug', lines.mug]]) {
    await click(part); await expect(page.locator('.hud .word')).toHaveText(line)
    expect(await state(page)).toMatchObject({ view: 'hub', lit: null, held: null })
  }
  await go(page, 'bookshelf'); await click('books')
  await expect(page.locator('.hud .word')).toHaveText('')
  expect(await state(page)).toMatchObject({ view: 'bookshelf', lit: null, held: null })
})

test('every line has its own colour, light, and never the same as what is beside it', async ({ page }) => {
  await open(page, '/?still=1')
  for (const [view, all] of Object.entries(LIT)) {
    const ids = all.filter(id => id !== 'page') // the calendar's page has a pointer and no light
    if (view !== 'door') await go(page, view)
    const colours = await page.evaluate(() => window.__STAGE!.colours())
    expect(new Set(ids.map(id => colours[id])).size, view).toBe(ids.length)
    for (const id of ids) { const [r, g, b] = [1, 3, 5].map(i => parseInt(colours[id].slice(i, i + 2), 16)); expect(.2126 * r + .7152 * g + .0722 * b, id).toBeGreaterThan(160) }
  }
})

// ---------- the idle hint ----------
/** Notes how strongly everything glows, every frame, and when the last input came. */
const watch = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { seen: { t: number; glow: Record<string, number> }[]; input: number }; w.seen = []
  for (const e of ['pointermove', 'pointerdown', 'pointerup']) addEventListener(e, () => { w.input = performance.now() }, true)
  const f = () => { w.seen.push({ t: performance.now(), glow: window.__STAGE!.state().glow }); requestAnimationFrame(f) }; f()
})
const seen = (page: Page) => page.evaluate(() => (window as unknown as { seen: { t: number; glow: Record<string, number> }[] }).seen)
const glowing = async (page: Page) => Object.values((await state(page)).glow).filter(l => l === 1).length

for (const phone of [false, true]) test.describe(phone ? 'hint on a phone' : 'hint on a computer', () => {
  test.use(phone ? { viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true } : { viewport: { width: 800, height: 520 } }) // small, so a slow machine keeps time
  for (const [view, least] of [['hub', phone ? 4 : 8], ['door', 5], ['bookshelf', 4], ['figurines', phone ? 2 : 6]] as const) test(`${view}: after a second one thing after another lights up and stays lit, and any input fades them together`, async ({ page }) => {
    test.setTimeout(90_000)
    // The page's clock goes on only when told to, so this measures the hint and not how fast a processor without a graphics card can draw.
    await page.clock.install()
    await open(page, `/#${view}`)
    await page.waitForFunction(() => window.__STAGE!.state().home, undefined, { timeout: 30_000 })
    await page.clock.pauseAt(await page.evaluate(() => Date.now()) + 500)
    // An input that opens nothing starts the clock. The one before it puts out a hint that came while the page was still loading.
    const nudge = (x: number) => phone ? page.touchscreen.tap(206, 880) : page.mouse.move(x, 515)
    await nudge(400); await page.clock.runFor(500)
    expect((await state(page)).glow).toEqual({})
    await watch(page); await nudge(401)
    const start = await page.evaluate(() => (window as unknown as { input: number }).input)
    await page.clock.runFor(2300)
    const all = await glowing(page)
    expect(all).toBeGreaterThanOrEqual(least)
    expect(await page.locator('.hud .word').textContent()).toBe('') // colours, not words
    const film = await seen(page), counted = film.filter(f => f.t >= start), first = new Map<string, number>()
    let lit: string[] = []
    for (const { t, glow } of counted) {
      const now = Object.keys(glow)
      expect(now).toEqual(expect.arrayContaining(lit)) // whatever has come stays
      for (const id of now) if (!first.has(id)) first.set(id, t)
      lit = now
    }
    const times = [...first.values()], gaps = times.slice(1).map((t, i) => t - times[i])
    expect(times[0] - start).toBeGreaterThan(950)
    expect(times[0] - start).toBeLessThan(1100)
    for (const g of gaps) { expect(g).toBeGreaterThan(75); expect(g).toBeLessThan(125) } // a tenth of a second, give or take a frame
    // One quick wave: everything is fully lit within about a second of the first.
    expect(counted.find(f => Object.values(f.glow).filter(l => l === 1).length === first.size)!.t - times[0]).toBeLessThan(1000)
    // From left to right, as things stand in the room.
    const across = await page.evaluate(ids => ids.map(id => { const b = window.__STAGE!.box(id)!; return Math.max(0, b.x) + Math.min(innerWidth, b.x + b.width) }), [...first.keys()])
    expect(across).toEqual([...across].sort((a, b) => a - b))
    expect(all).toBe(first.size)
    // Input.
    if (phone) await page.touchscreen.tap(206, 880); else await page.mouse.move(404, 517)
    await page.clock.runFor(500)
    expect((await state(page)).glow).toEqual({})
    const out = (await seen(page)).slice(film.length).map(f => Object.values(f.glow)).filter(l => l.length)
    for (const l of out) expect(Math.max(...l) - Math.min(...l)).toBeLessThan(.001) // together
  })
})

test('hint: never while something is held or read, and only where there is a choice', async ({ page }) => {
  await open(page, '/#cereal')
  await page.waitForTimeout(2500)
  expect((await state(page)).glow).toEqual({}) // one thing is no choice
  await open(page, '/?n#bookshelf')
  await page.evaluate(() => window.__STAGE!.activate('book_1'))
  await page.waitForTimeout(2500)
  expect(await state(page)).toMatchObject({ held: 'book_1', glow: {} })
  await page.getByRole('button', { name: 'Read', exact: true }).click()
  await page.waitForTimeout(2500)
  expect((await state(page)).glow).toEqual({})
})

test('hint: with reduced motion everything lights up at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.install() // as above: a slow machine must not light up before we watch
  await open(page, '/#hub'); await page.clock.pauseAt(await page.evaluate(() => Date.now()) + 500)
  await page.mouse.move(400, 515); await page.clock.runFor(500); expect((await state(page)).glow).toEqual({}); await watch(page)
  await page.clock.runFor(2000); expect(await glowing(page)).toBe(8)
  expect(new Set((await seen(page)).map(f => Object.values(f.glow).join())).size).toBe(2) // nothing, then all
})

// ---------- movement in fractions of a room pixel ----------
test('the picture moves in screen pixels, not in whole room pixels', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 915 })
  await open(page, '/#hub')
  const film = await page.evaluate(async () => {
    const all: { scale: number; x: number; y: number; phase: number[] }[] = []
    for (let i = 0; i <= 60; i++) { window.__STAGE!.look({ slide: 1 + i / 600 }); all.push(window.__STAGE!.state().shift) }
    return all
  })
  const { scale } = film[0]
  expect(scale).toBeGreaterThan(1)
  // Where the picture lies on the screen: whole room pixels it has moved, less what it is shifted back.
  const at = film.map(f => Math.ceil(f.phase[0]) * scale - 0 - f.x), steps = at.slice(1).map((v, i) => Math.abs(v - at[i]))
  expect(Math.abs(at.at(-1)! - at[0])).toBeGreaterThan(10)
  expect(new Set(film.map(f => f.x)).size).toBe(scale) // every fraction is used
  expect(Math.max(...steps)).toBeLessThanOrEqual(Math.ceil(Math.abs(at.at(-1)! - at[0]) / 60) + 1)
})

// ---------- the TV ----------
for (const [w, h] of [[1440, 900], [1280, 800], [1037, 683], [412, 915], [390, 844], [360, 640], [915, 412]]) test(`tv: straight on, in the middle and big at ${w}x${h}`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h })
  await open(page, '/?still=1#tv')
  const { box, glass } = await page.evaluate(() => ({ box: window.__STAGE!.outline('prop:tv')!, glass: window.__STAGE!.corners('screen_tv')! }))
  const wide = box.width / w, tall = box.height / h
  if (w > h) { expect(tall).toBeGreaterThan(.84); expect(tall).toBeLessThan(.92) } // the box has depth: to the eye the set fills 80%
  else { expect(wide).toBeGreaterThan(.87); expect(wide).toBeLessThan(.94) }
  expect(Math.abs(box.x + box.width / 2 - w / 2)).toBeLessThan(w * .02); expect(Math.abs(box.y + box.height / 2 - h * (w > h ? .5 : .6))).toBeLessThan(h * .03) // lower on a phone, so the figurines above it are whole
  const [a, b, c, d] = glass
  for (const [p, q, axis] of [[a, b, 1], [d, c, 1], [a, d, 0], [b, c, 0]] as const) expect(Math.abs(p[axis] - q[axis])).toBeLessThan(w * .01)
})
