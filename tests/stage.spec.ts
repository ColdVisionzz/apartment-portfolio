import { expect, test, type Page } from '@playwright/test'
import { label, lines, TOYS } from '../src/content/content'
import list from '../src/content/clips.json' with { type: 'json' }
import { shuffled } from '../src/world/shuffle'
import type {} from '../src/engine/stage'

const open = async (page: Page, url: string) => {
  await page.goto(url)
  await page.waitForFunction(() => window.__READY === true)
}
const state = (page: Page) => page.evaluate(() => window.__STAGE!.state())
const word = (page: Page) => page.locator('.hud .word')
/** A point on the object itself: the middle of its box. */
const middle = async (page: Page, id: string) => {
  const b = (await page.evaluate(i => window.__STAGE!.box(i), id))!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}
const EMPTY = { x: 200, y: 150 } // wall, in both views at 1440x900

test('mouse over lights and names an object, empty wall does not, and the pointer follows', async ({ page }) => {
  await open(page, '/?still=1')
  for (const id of ['cv', 'light', 'handle'] as const) {
    const p = await middle(page, id)
    await page.mouse.move(p.x, p.y)
    // The lever's box has a hole in the middle, so look for it along its own arm.
    if (id === 'handle' && (await state(page)).lit !== id) await page.mouse.move(p.x + 5, p.y)
    expect((await state(page)).lit).toBe(id)
    await expect(word(page)).toHaveText(label(id))
    await expect(page.locator('canvas')).toHaveCSS('cursor', 'pointer')
    await page.mouse.move(EMPTY.x, EMPTY.y)
    expect((await state(page)).lit).toBeNull()
    await expect(word(page)).toBeEmpty()
  }
})

test('the box really takes on its colour, and loses it again', async ({ page }) => {
  await open(page, '/?still=1#cereal')
  const shot = () => page.locator('canvas').screenshot(), before = await shot()
  const p = await middle(page, 'cereal')
  await page.mouse.move(p.x, p.y)
  await expect.poll(async () => (await shot()).equals(before)).toBe(false)
  await page.mouse.move(EMPTY.x, EMPTY.y)
  await expect(word(page)).toBeEmpty()
  await expect.poll(async () => (await shot()).equals(before)).toBe(true)
})

test('focus lights the same way as the mouse, with a thin line that a mouse never brings', async ({ page }) => {
  await open(page, '/?still=1#cereal')
  const line = () => page.locator('.hud .spot').first().evaluate(b => getComputedStyle(b).outlineStyle)
  const p = await middle(page, 'cereal'); await page.mouse.move(p.x, p.y); expect(await line()).toBe('none')
  await page.keyboard.press('Tab'); expect(await line()).toBe('solid')
  await page.getByRole('button', { name: label('cereal'), exact: true }).focus()
  expect((await state(page)).lit).toBe('cereal')
  await expect(word(page)).toHaveText(label('cereal'))
})

test('a drag is not a click, a click is', async ({ page }) => {
  await open(page, '/?still=1#cereal')
  const p = await middle(page, 'cereal')
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x + 40, p.y, { steps: 4 }); await page.mouse.move(p.x, p.y, { steps: 4 }); await page.mouse.up()
  expect((await state(page)).held).toBeNull()
  await page.mouse.click(p.x, p.y)
  expect((await state(page)).held).toBe('cereal')
})

test('turns past 360 degrees every way without a stop, and a double click straightens it', async ({ page }) => {
  test.setTimeout(60_000) // 200 mouse moves, each waiting for a frame drawn by the CPU: about 24 s
  await open(page, '/?still=1&hold=cereal#cereal')
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    // 0.45 degrees per px, so 8 drags of 100 px are a full turn. The angle must rise to 180, fall to 0 and rise again.
    const seen: number[] = []
    for (let i = 0; i < 10; i++) {
      await page.mouse.move(720, 450); await page.mouse.down(); await page.mouse.move(720 + dx * 100, 450 + dy * 100, { steps: 5 }); await page.mouse.up()
      seen.push(Math.round((await state(page)).angle))
    }
    expect(seen).toEqual([45, 90, 135, 180, 135, 90, 45, 0, 45, 90])
    await page.mouse.dblclick(720, 450)
    expect(Math.round((await state(page)).angle)).toBe(0)
  }
})

test('put back restores the view exactly', async ({ page }) => {
  await open(page, '/?still=1#cereal')
  const shot = () => page.locator('canvas').screenshot(), before = await shot()
  const p = await middle(page, 'cereal')
  await page.mouse.click(p.x, p.y)
  await page.mouse.move(700, 400); await page.mouse.down(); await page.mouse.move(800, 480, { steps: 4 }); await page.mouse.up()
  await page.mouse.wheel(0, -300)
  await page.getByRole('button', { name: 'Put back' }).click()
  await expect.poll(async () => (await state(page)).held).toBeNull()
  await page.evaluate(() => { (document.activeElement as HTMLElement).blur() })
  await page.mouse.move(EMPTY.x, EMPTY.y)
  await expect.poll(async () => (await shot()).equals(before)).toBe(true)
})

test('lift, coast and put back also finish with motion on', async ({ page }) => {
  await open(page, '/#cereal')
  const p = await middle(page, 'cereal')
  await page.mouse.click(p.x, p.y)
  await expect.poll(async () => (await state(page)).held).toBe('cereal')
  await page.waitForTimeout(800)
  await page.mouse.move(600, 450); await page.mouse.down(); await page.mouse.move(700, 450, { steps: 5 }); await page.mouse.up()
  await page.getByRole('button', { name: 'Put back' }).click()
  await expect.poll(async () => (await state(page)).held, { timeout: 10_000 }).toBeNull()
})

test('the letter slot moves close and Back returns', async ({ page }) => {
  await open(page, '/?still=1')
  const slot = (await page.evaluate(() => window.__STAGE!.box('slot')))!
  await page.mouse.click(slot.x + slot.width / 2, slot.y + slot.height - 8) // the sticker
  expect((await state(page)).close).toBe(true)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  expect((await state(page)).close).toBe(false)
})

test('the light button switches the stairwell off and on', async ({ page }) => {
  await open(page, '/?still=1')
  const p = await middle(page, 'light')
  await page.mouse.click(p.x, p.y)
  expect((await state(page)).dark).toBe(true)
  await page.mouse.click(p.x, p.y)
  expect((await state(page)).dark).toBe(false)
})
test('with the camera leaning, what is lit stays what is under the mouse', async ({ page }) => {
  await open(page, '/')
  const x = () => page.evaluate(() => window.__STAGE!.box('light')!.x)
  const rests = async () => { let before = NaN; await expect.poll(async () => { const was = before; before = await x(); return Math.abs(before - was) < .2 }, { intervals: [200] }).toBe(true) }
  const start = await x()
  await page.mouse.move(5, 5)
  await expect.poll(async () => Math.abs(await x() - start)).toBeGreaterThan(20)
  await rests()
  // Note what is lit inside the mouse event itself, before a frame can move the view.
  await page.evaluate(() => {
    const w = window as unknown as { atMove: (string | null)[] }
    w.atMove = []
    document.querySelector('canvas')!.addEventListener('pointermove', () => w.atMove.push(window.__STAGE!.state().lit))
  })
  const p = await middle(page, 'light')
  await page.mouse.move(p.x, p.y)
  expect(await page.evaluate(() => (window as unknown as { atMove: (string | null)[] }).atMove[0])).toBe('light')
  // No more mouse events: the view slides on under a resting mouse, and the light must let go by itself.
  await expect.poll(async () => { const b = await page.evaluate(() => window.__STAGE!.box('light')!); return p.x < b.x || p.x > b.x + b.width }).toBe(true)
  await rests()
  expect((await state(page)).lit).not.toBe('light')
})

test('browser Back while holding puts everything in order', async ({ page }) => {
  await open(page, '/?still=1')
  await page.evaluate(() => { location.hash = '#cereal' })
  await expect.poll(() => page.evaluate(() => !!window.__READY && !!window.__STAGE!.box('cereal'))).toBe(true)
  const p = await middle(page, 'cereal')
  await page.mouse.click(p.x, p.y)
  expect((await state(page)).held).toBe('cereal')
  await page.goBack()
  await expect.poll(() => page.evaluate(() => !!window.__READY && !!window.__STAGE!.box('cv'))).toBe(true)
  expect((await state(page)).held).toBeNull()
  await expect(page.getByRole('button', { name: 'Put back' })).toBeHidden()
  const cv = await middle(page, 'cv')
  await page.mouse.move(cv.x, cv.y)
  expect((await state(page)).lit).toBe('cv')
  await page.goForward()
  await expect.poll(() => page.evaluate(() => !!window.__READY && !!window.__STAGE!.box('cereal'))).toBe(true)
  await page.mouse.move(p.x, p.y)
  expect((await state(page)).lit).toBe('cereal')
})

for (const slip of ['before the press', 'before the release']) test(`a quick click on the handle counts, though the view leans off it ${slip}`, async ({ page }) => {
  await atDoor(page)
  const x = () => page.evaluate(() => window.__STAGE!.box('handle')!.x)
  await page.mouse.move(5, 700)
  let was = NaN
  await expect.poll(async () => { const b = was; was = await x(); return Math.abs(was - b) < .2 }, { intervals: [200] }).toBe(true)
  // All inside the page, so the handle slides away exactly when it should.
  const lit = await page.evaluate(async slip => {
    const c = document.querySelector('canvas')!, b = window.__STAGE!.box('handle')!, x = b.x + b.width * .9, y = b.y + b.height / 2
    const send = (type: string) => c.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', bubbles: true }))
    const gone = () => new Promise<void>(done => { const frame = () => { const n = window.__STAGE!.box('handle')!; if (x > n.x + n.width) done(); else requestAnimationFrame(frame) }; frame() })
    c.setPointerCapture = () => {} // a made-up pointer can't be captured
    const clock = performance.now.bind(performance), moved = clock()
    send('pointermove')
    const { lit } = window.__STAGE!.state()
    if (slip === 'before the press') await gone()
    performance.now = () => moved + 150 // a quick click, however slow this computer draws
    send('pointerdown')
    performance.now = clock
    if (slip === 'before the release') await gone()
    send('pointerup')
    return lit
  }, slip)
  expect(lit).toBe('handle')
  expect((await state(page)).intro).toBe(true)
})

// ---------- moving between views ----------
const ROOMS = ['pc', 'cereal', 'bookshelf', 'figurines', 'tv', 'diplomas', 'window', 'calendar'] as const
const settled = (page: Page, view: string) => expect.poll(async () => { const s = await state(page); return s.moving ? 'moving' : s.view }, { timeout: 15_000, intervals: [50] }).toBe(view)
type Seen = { pos: number[]; intro: boolean; at: number }
/** Notes the camera in every frame from now on. */
const film = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { film: Seen[]; filming?: true }
  w.film = []
  if (w.filming) return
  w.filming = true
  const frame = () => { const { pos, intro } = window.__STAGE!.state(); w.film.push({ pos, intro, at: performance.now() }); requestAnimationFrame(frame) }
  frame()
})
const filmed = (page: Page) => page.evaluate(() => (window as unknown as { film: Seen[] }).film)
const camera = async (page: Page) => { const { pos, fov } = await state(page); return { pos, fov } }

test('a click in hub glides to the object, and Back glides home', async ({ page }) => {
  await open(page, '/?still=1#tv')
  const there = await camera(page)
  await open(page, '/?glide#hub') // another query, so the page really loads again
  const start = await camera(page), p = await middle(page, 'tv')
  await film(page)
  await page.mouse.click(p.x, p.y)
  await expect(page).toHaveURL(/#tv$/)
  await settled(page, 'tv')
  expect(await camera(page)).toEqual(there)
  const seen = await filmed(page), xs = seen.map(f => f.pos[0])
  expect(new Set(xs.filter(x => x > start.pos[0] + .02 && x < there.pos[0] - .02)).size).toBeGreaterThan(2)
  expect(xs).toEqual([...xs].sort((a, b) => a - b)) // never backwards, never past
  expect(Math.min(...seen.map(f => f.pos[1]))).toBeLessThan(there.pos[1] - .001) // it dips on the way, and settles
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await settled(page, 'hub')
  expect(await camera(page)).toEqual(start)
})

test('changing your mind halfway goes on from where the camera is', async ({ page }) => {
  await open(page, '/#hub')
  const start = await camera(page)
  // Turn round inside a frame, as soon as the glide is well on its way.
  await page.evaluate(() => new Promise<void>(done => {
    const z0 = window.__STAGE!.state().pos[2], frame = () => { const s = window.__STAGE!.state(); if (s.moving && s.pos[2] < z0 - .2) { window.__STAGE!.back(); done() } else requestAnimationFrame(frame) }
    location.hash = '#diplomas'; frame()
  }))
  await expect(page).toHaveURL(/#hub$/)
  await settled(page, 'hub')
  expect(await camera(page)).toEqual(start)
  // Two changes at once: the last one wins, and everything there works.
  await page.evaluate(() => { location.hash = '#window'; location.hash = '#cereal' })
  await settled(page, 'cereal')
  await page.evaluate(() => window.__STAGE!.activate('cereal'))
  expect((await state(page)).held).toBe('cereal')
})

for (const id of ROOMS) test(`${id}: Esc, Back and the browser all lead to hub, and on to the door`, async ({ page }) => {
  await open(page, `/?still=1#${id}`)
  await settled(page, id)
  await page.keyboard.press('Escape'); await settled(page, 'hub')
  await expect(page).toHaveURL(/#hub$/)
  await page.goBack(); await settled(page, id)
  await page.goForward(); await settled(page, 'hub')
  await page.goBack(); await settled(page, id)
  await page.getByRole('button', { name: 'Back', exact: true }).click(); await settled(page, 'hub')
  await page.keyboard.press('Escape'); await settled(page, 'door')
  await expect(page).toHaveURL(/#door$/)
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeHidden()
})

test('hub: mouse and keyboard light and name every object, and Enter goes there', async ({ page }) => {
  await open(page, '/?still=1#hub')
  const shot = () => page.locator('canvas').screenshot(), before = await shot()
  for (const id of ROOMS) {
    const b = (await page.evaluate(i => window.__STAGE!.box(i), id))!
    // Boxes are bigger than what fills them, so walk across this one until the thing itself answers.
    let hit = false
    for (let i = 1; i < 10 && !hit; i++) for (let j = 1; j < 10 && !hit; j++) { await page.mouse.move(b.x + b.width * i / 10, b.y + b.height * j / 10); hit = (await state(page)).lit === id }
    expect(hit, id).toBe(true)
    await expect(word(page)).toHaveText(label(id))
    await expect.poll(async () => (await shot()).equals(before)).toBe(false)
    await page.mouse.move(640, 690) // the bare floor
    expect((await state(page)).lit).toBeNull()
    await page.getByRole('button', { name: label(id), exact: true }).focus()
    expect((await state(page)).lit).toBe(id)
    await expect(word(page)).toHaveText(label(id))
  }
  await page.getByRole('button', { name: label('window'), exact: true }).focus()
  await page.keyboard.press('Enter')
  await settled(page, 'window')
})

test('nothing is drawn while nothing moves', async ({ page }) => {
  await open(page, '/#diplomas') // no TV and no weather in the picture
  const calls = (move: boolean) => page.evaluate(async move => {
    const gl = document.querySelector('canvas')!.getContext('webgl2')!, own = gl.drawElements
    let n = 0
    gl.drawElements = function (...a) { n++; own.apply(this, a) }
    if (move) location.hash = '#bookshelf'
    await new Promise(r => setTimeout(r, 600))
    gl.drawElements = own
    return n
  }, move)
  await expect.poll(async () => Object.values((await state(page)).glow).filter(l => l === 1).length).toBeGreaterThan(2) // the hint has come, and stays
  await page.waitForTimeout(900)
  expect(await calls(false)).toBe(0)
  expect(await calls(true)).toBeGreaterThan(0) // the counter does count
})

// ---------- the TV ----------
type Tuned = { file: string; phase: string; at: number }
const tv = async (page: Page) => (await state(page)).tv!
/** Every clip becomes one of 1.2 seconds, except those `broken`. Returns the files asked for, in order. */
async function clips(page: Page, broken: (file: string) => boolean = () => false) {
  const asked: string[] = []
  await page.route('**/clips/*', r => {
    const file = r.request().url().split('/').pop()!
    if (asked.at(-1) !== file) asked.push(file) // a player may ask for one file in pieces
    return broken(file) ? r.abort() : r.fulfill({ path: 'tests/clip.mp4', contentType: 'video/mp4' })
  })
  return asked
}
/** Notes every change of clip or of static. */
const watch = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { tuned: Tuned[] }; w.tuned = []
  const frame = () => { const { file, phase } = window.__STAGE!.state().tv!, was = w.tuned.at(-1); if (!was || was.file !== file || was.phase !== phase) w.tuned.push({ file, phase, at: performance.now() }); requestAnimationFrame(frame) }
  frame()
})
const tuned = (page: Page) => page.evaluate(() => (window as unknown as { tuned: Tuned[] }).tuned)
const channel = (n: number) => list[(n + list.length) % list.length].file
/** This visit's order, round and round. */
const row = async (page: Page) => { const all = (await tv(page)).row; return (n: number) => all[(n + all.length) % all.length] }

test('TV: every order has each clip once, and never begins with the clip that began the last visit', () => {
  let last = -1; const first = new Set<number>(), orders = new Set<string>()
  for (let visit = 0; visit < 5000; visit++) {
    const all = shuffled(list.length, last)
    expect([...all].sort((a, b) => a - b)).toEqual([...list.keys()])
    expect(all[0]).not.toBe(last)
    last = all[0]; first.add(last); orders.add(all.join())
  }
  expect(first.size).toBe(list.length); expect(orders.size).toBe(5000)
  expect(shuffled(1, 0)).toEqual([0])
})

test('TV: a new order every visit, that begins with another clip than the last one did', async ({ page }) => {
  await clips(page)
  await page.setViewportSize({ width: 640, height: 400 })
  const files = list.map(c => c.file).sort(), orders: string[][] = []
  for (let visit = 0; visit < 4; visit++) {
    await page.goto('about:blank'); await open(page, '/#tv')
    await page.waitForFunction(() => window.__STAGE!.state().tv!.phase === 'play')
    const { row: all } = await tv(page); orders.push(all)
    expect([...all].sort()).toEqual(files)
    expect(await page.evaluate(() => localStorage.getItem('clip'))).toBe(all[0])
    if (visit) { expect(all).not.toEqual(orders[visit - 1]); expect(all[0]).not.toBe(orders[visit - 1][0]) }
  }
  // However the dice fall: when the last visit's clip comes up first, another takes its place.
  await page.evaluate(f => localStorage.setItem('clip', f), files[0])
  await page.reload(); await page.waitForFunction(() => window.__READY === true); expect((await tv(page)).row[0]).not.toBe(files[0])
  // The buttons lead back to the same clips.
  const at = await row(page), start = (await tv(page)).channel
  for (const [id, step] of [['button_up', 1], ['button_up', 2], ['button_down', 1], ['button_down', 0], ['button_down', -1], ['button_up', 0]] as const) { await page.evaluate(id => window.__STAGE!.activate(id), id); expect((await tv(page)).file).toBe(at(start + step)) }
})

test('TV: clips follow each other to their end, one loaded at a time, with static between', async ({ page }) => {
  const asked = await clips(page)
  await page.setViewportSize({ width: 640, height: 400 })
  await open(page, '/#tv'); await watch(page)
  const channel = await row(page)
  await expect.poll(async () => (await tv(page)).file, { timeout: 20_000 }).toBe(channel(3))
  const seen = await tuned(page), plays = seen.filter(t => t.phase === 'play')
  expect(plays.map(t => t.file).slice(0, 3)).toEqual([0, 1, 2].map(channel))
  expect(asked.slice(0, 4)).toEqual([0, 1, 2, 3].map(channel)) // nothing fetched ahead
  for (let i = 1; i < 3; i++) {
    const off = seen.find(t => t.file === channel(i) && t.phase === 'static')!, on = plays[i]
    expect(on.at - off.at).toBeGreaterThan(350) // static
    expect(off.at - plays[i - 1].at).toBeGreaterThan(1100) // the whole clip before it
  }
  expect(await page.locator('video').count()).toBe(1)
})

test('TV: the buttons change channel both ways, through static, and round the end of the list', async ({ page }) => {
  const asked = await clips(page)
  await open(page, '/?still=1#tv')
  expect(await tv(page)).toMatchObject({ file: channel(0), phase: 'play', paused: true })
  await page.getByRole('button', { name: label('button_down'), exact: true }).focus()
  await page.keyboard.press('Enter')
  expect(await tv(page)).toMatchObject({ file: channel(-1), phase: 'static' })
  await expect.poll(async () => (await tv(page)).phase).toBe('play')
  const up = await middle(page, 'button_up')
  await page.mouse.click(up.x, up.y); await page.mouse.click(up.x, up.y)
  await expect.poll(() => tv(page)).toMatchObject({ file: channel(1), phase: 'play' })
  expect(asked[0]).toBe(channel(0)); expect(asked[1]).toBe(channel(-1)); expect(asked.at(-1)).toBe(channel(1))
})

test('TV: a clip that fails is skipped, and when all fail the static stays', async ({ page }) => {
  const first: string[] = await clips(page, f => f === first[1]) // the second one breaks, whichever it is
  await page.setViewportSize({ width: 640, height: 400 })
  await open(page, '/#tv'); await watch(page)
  const channel = await row(page)
  await expect.poll(async () => { const t = await tv(page); return t.file === channel(2) && t.phase }, { timeout: 20_000 }).toBe('play')
  expect(first[1]).toBe(channel(1))
  expect((await tuned(page)).filter(t => t.phase === 'play').map(t => t.file)).not.toContain(channel(1))
  await page.unroute('**/clips/*')
  const asked = await clips(page, () => true)
  await page.evaluate(() => window.__STAGE!.activate('button_up'))
  await expect.poll(() => asked.length).toBe(list.length)
  await page.waitForTimeout(500)
  expect((await tv(page)).phase).toBe('static'); expect(asked.length).toBe(list.length)
})

test('TV: nothing is fetched at the door, and it stands still when nobody can see it', async ({ page }) => {
  test.setTimeout(60_000)
  const asked = await clips(page)
  await atDoor(page)
  await page.waitForTimeout(400)
  expect(asked).toEqual([])
  const runs = async (on: boolean) => { await expect.poll(async () => { const a = (await tv(page)); await page.waitForTimeout(120); const b = await tv(page); return a.phase === 'play' && b.phase === 'play' ? b.time !== a.time : b.paused ? false : null }, { intervals: [50], timeout: 15_000 }).toBe(on) }
  await page.evaluate(() => { location.hash = '#tv' }); await settled(page, 'tv'); await runs(true)
  await page.evaluate(() => { location.hash = '#diplomas' }); await settled(page, 'diplomas'); await runs(false)
  await page.evaluate(() => { location.hash = '#hub' }); await settled(page, 'hub'); await runs(true)
  const hidden = (on: boolean) => page.evaluate(on => { Object.defineProperty(document, 'hidden', { value: on, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }, on)
  await hidden(true); await runs(false); await hidden(false); await runs(true)
  await page.evaluate(() => { location.hash = '#door' }); await settled(page, 'door'); await runs(false)
})

test('TV: with reduced motion it stands on a frame until a button is pressed', async ({ page }) => { // real clips, because a made-up answer can't be wound forward
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, '/#tv')
  await expect.poll(() => tv(page)).toMatchObject({ phase: 'play', paused: true })
  expect((await tv(page)).time).toBeGreaterThan(0)
  const channel = await row(page)
  await page.evaluate(() => window.__STAGE!.activate('button_up'))
  await expect.poll(() => tv(page)).toMatchObject({ file: channel(1), phase: 'play', paused: false })
})

test('TV: a still picture is the same every time', async ({ page }) => {
  const shot = async () => { await open(page, '/?still=1#tv'); return page.evaluate(() => { window.__STAGE!.look({}); return document.querySelector('canvas')!.toDataURL() }) }
  const one = await shot()
  await page.goto('about:blank')
  expect(await shot() === one).toBe(true)
})

// ---------- light and weather ----------
/** How bright the sky in the left pane is, 0 to 255. */
const pane = (page: Page) => page.evaluate(() => {
  window.__STAGE!.look({})
  const src = document.querySelector('canvas')!, c = document.createElement('canvas'), k = src.width / innerWidth
  c.width = c.height = 60
  const g = c.getContext('2d')!; g.drawImage(src, 450 * k, 170 * k, 60 * k, 60 * k, 0, 0, 60, 60)
  const d = g.getImageData(0, 0, 60, 60).data
  let sum = 0
  for (let i = 0; i < d.length; i += 4) sum += (d[i] + d[i + 1] + d[i + 2]) / 3
  return sum / 3600
})

test('?time and ?weather change what is outside', async ({ page }) => {
  const seen: Record<string, number> = {}
  for (const q of ['', 'time=dusk', 'time=night', 'weather=rain', 'weather=snow', 'weather=fog', 'weather=cloud']) { await open(page, `/?still=1&${q}#window`); seen[q] = await pane(page) }
  expect(seen['']).toBeGreaterThan(200)
  expect(seen['time=dusk']).toBeLessThan(seen[''] - 40); expect(seen['time=dusk']).toBeGreaterThan(seen['time=night'] + 30)
  expect(new Set(Object.values(seen).map(v => v.toFixed(1))).size).toBe(7)
})

test('the page does not wait for the weather, the light follows it, and it asks again after a quarter', async ({ page }) => {
  let answer = () => {}, asked = 0
  const wait = new Promise<void>(r => { answer = r })
  await page.clock.install({ time: new Date('2026-12-22T12:00:00+01:00') })
  await page.route('**/api/weather', async r => {
    if (!asked++) await wait
    await r.fulfill({ json: { temperature: 1, code: 0, wind: 2, isDay: true, sunrise: '2026-12-22T08:44', sunset: '2026-12-22T14:49', state: 'live' } })
  })
  await page.goto('/#window')
  await page.waitForFunction(() => window.__READY === true)
  const grey = await pane(page) // clouds, until it knows better
  answer()
  await expect.poll(() => pane(page)).toBeGreaterThan(grey + 5)
  await page.clock.fastForward('15:00')
  await expect.poll(() => asked).toBe(2)
  await page.clock.fastForward(3 * 3600_000) // past sunset
  await expect.poll(() => pane(page)).toBeLessThan(grey - 40)
})

test('rain moves only where the window is in the picture', async ({ page }) => {
  const draws = () => page.evaluate(async () => {
    const gl = document.querySelector('canvas')!.getContext('webgl2')!, own = gl.drawElements
    let n = 0
    gl.drawElements = function (...a) { n++; own.apply(this, a) }
    await new Promise(r => setTimeout(r, 700))
    gl.drawElements = own
    return n
  })
  await open(page, '/?weather=rain#window'); expect(await draws()).toBeGreaterThan(0)
  await page.evaluate(() => { location.hash = '#diplomas' }); await settled(page, 'diplomas'); await page.waitForTimeout(200)
  expect(await draws()).toBe(0)
})

// ---------- close by and in the hand ----------
test('diplomas: a click moves close, Next and Previous go round the wall, Back returns to it', async ({ page }) => {
  await open(page, '/?still=1#diplomas')
  const wall = await camera(page), p = await middle(page, 'frame_1')
  await page.mouse.click(p.x, p.y)
  expect(await state(page)).toMatchObject({ close: true, at: 'frame_1' })
  const seen: number[][] = []
  for (let i = 1; i <= 9; i++) { seen.push((await camera(page)).pos); expect((await state(page)).at).toBe(`frame_${i}`); await page.getByRole('button', { name: 'Next' }).click() }
  expect((await state(page)).at).toBe('frame_1')
  await page.getByRole('button', { name: 'Previous' }).click()
  expect((await state(page)).at).toBe('frame_9')
  expect(new Set(seen.map(String)).size).toBe(9)
  await page.keyboard.press('Escape')
  expect(await state(page)).toMatchObject({ close: false, at: null, view: 'diplomas' })
  expect(await camera(page)).toEqual(wall)
  await expect(page.getByRole('button', { name: 'Next' })).toBeHidden()
})

test('diplomas: a step glides, also halfway through another', async ({ page }) => {
  await open(page, '/#diplomas')
  await page.evaluate(() => window.__STAGE!.activate('frame_1'))
  await expect.poll(async () => (await state(page)).moving, { timeout: 10_000 }).toBe(false)
  await page.evaluate(() => { window.__STAGE!.step(1); window.__STAGE!.step(1) })
  expect((await state(page)).moving).toBe(true)
  await expect.poll(async () => (await state(page)).moving, { timeout: 10_000 }).toBe(false)
  expect((await state(page)).at).toBe('frame_3')
})

for (const [view, what] of [['bookshelf', 'book'], ['figurines', 'figurine']] as const) test(`every ${what} can be held, turned and put back`, async ({ page }) => {
  await open(page, `/?still=1#${view}`)
  const shot = () => page.evaluate(() => { window.__STAGE!.highlight(null); window.__STAGE!.look({ fresh: true }); return document.querySelector('canvas')!.toDataURL() }), before = await shot()
  for (const id of what === 'book' ? [1, 2, 3, 4].map(i => `book_${i}`) : TOYS.map(t => `figurine_${t}`)) {
    const b = (await page.evaluate(id => window.__STAGE!.box(id), id))!
    // The middle of a figurine's box may be a gap.
    for (const f of [.5, .7, .3, .85]) { await page.mouse.move(b.x + b.width / 2, b.y + b.height * f); if ((await state(page)).lit === id) break }
    expect((await state(page)).lit).toBe(id)
    await page.mouse.down(); await page.mouse.up()
    expect((await state(page)).held).toBe(id)
    const x = what === 'figurine' ? 360 : 720 // a figurine is held in the left half, beside its text
    await page.mouse.move(x, 450); await page.mouse.down(); await page.mouse.move(x + 100, 450, { steps: 4 }); await page.mouse.up()
    expect(Math.round((await state(page)).angle)).toBe(45)
    await page.getByRole('button', { name: 'Put back' }).click()
    await expect.poll(async () => (await state(page)).held).toBeNull()
  }
  expect(await shot() === before).toBe(true)
})

for (const [w, h] of [[1440, 900], [412, 915]]) test(`pc: the glass stands straight and large at ${w}x${h}`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h })
  await open(page, '/?still=1#pc')
  const [a, b, c, d] = (await page.evaluate(() => window.__STAGE!.corners('screen_pc')))!
  for (const [p, q, axis] of [[a, b, 1], [d, c, 1], [a, d, 0], [b, c, 0]] as const) expect(Math.abs(p[axis] - q[axis])).toBeLessThan(w * .035)
  const wide = (b[0] - a[0] + c[0] - d[0]) / 2, tall = (d[1] - a[1] + c[1] - b[1]) / 2
  if (w > h) { expect(tall / h).toBeGreaterThan(.6); expect(tall / h).toBeLessThan(.7) } else { expect(wide / w).toBeGreaterThan(.92); expect(wide / w).toBeLessThan(.99); expect(d[1]).toBeLessThan(h * .67) }
})

test('the slot takes a note', async ({ page }) => {
  await open(page, '/?still=1&n#door')
  await expect(page.getByRole('button', { name: label('note') })).toHaveCount(0) // only from close by
  await page.evaluate(() => window.__STAGE!.activate('slot'))
  await page.getByRole('button', { name: label('note') }).focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('dialog[open]')).toBeVisible()
})

// ---------- the way in ----------
/** The room is drawn once out of sight when it is in. Without a graphics card that takes seconds, and reading a pixel waits for it. */
const atDoor = async (page: Page) => {
  await open(page, '/'); await expect.poll(async () => (await state(page)).home, { timeout: 20_000 }).toBe(true)
  await page.evaluate(() => { const gl = document.querySelector('canvas')!.getContext('webgl2')!; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)) })
}
const press = (page: Page) => page.evaluate(() => { window.__STAGE!.activate('handle'); return window.__STAGE!.state() })

test('the handle opens the door: a walk in, under five seconds, that ends exactly at hub, and shorter the next time', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 400 }) // enough frames for the CPU to show the walk
  await open(page, '/?still=1#hub')
  const there = await camera(page)
  await atDoor(page)
  const walk = async () => {
    await film(page)
    await press(page)
    await settled(page, 'hub')
    await expect(page).toHaveURL(/#hub$/)
    const all = await filmed(page), first = all.findIndex(f => f.intro), last = all.findLastIndex(f => f.intro)
    return { frames: all.slice(first, last + 1), time: all[last + 1].at - all[first].at }
  }
  const one = await walk()
  expect(one.time).toBeGreaterThan(3000); expect(one.time).toBeLessThan(5000)
  expect(new Set(one.frames.map(f => f.pos[2].toFixed(1))).size).toBeGreaterThan(5)
  expect(await camera(page)).toEqual(there)
  // The last frame of the walk is already there: no jump.
  expect(Math.hypot(...one.frames.at(-1)!.pos.map((v, i) => v - there.pos[i]))).toBeLessThan(.05)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await settled(page, 'door')
  expect((await walk()).time).toBeLessThan(2500)
})

test('a click ends the intro at once and does nothing else, and later the door is shut again', async ({ page }) => {
  await atDoor(page)
  const door = () => page.evaluate(() => { window.__STAGE!.highlight(null); window.__STAGE!.look({ fresh: true }); return document.querySelector('canvas')!.toDataURL() }), before = await door()
  expect((await press(page)).intro).toBe(true)
  await page.mouse.click(1000, 430) // the TV, once inside
  expect(await state(page)).toMatchObject({ intro: false, view: 'hub', moving: false })
  await expect(page).toHaveURL(/#hub$/)
  await page.evaluate(() => window.__STAGE!.back())
  await settled(page, 'door')
  expect(await door() === before).toBe(true)
})

test('a key ends the intro at once', async ({ page }) => {
  await atDoor(page)
  expect((await press(page)).intro).toBe(true)
  await page.keyboard.press('x')
  expect(await state(page)).toMatchObject({ intro: false, view: 'hub', moving: false })
  await expect(page).toHaveURL(/#hub$/)
})

test('before the room is in, the handle rattles and tells how far it is', async ({ page }) => {
  let release = () => {}
  const wait = new Promise<void>(r => { release = r })
  await page.route('**/desk.glb', async r => { await wait; await r.continue() })
  await open(page, '/')
  expect(await press(page)).toMatchObject({ view: 'door', intro: false, home: false })
  // The other files arrive, so the figure climbs, and stops short of 100.
  await expect.poll(async () => { await press(page); return Number(/(\d+)%/.exec(await word(page).textContent() ?? '')?.[1]) }, { timeout: 15_000 }).toBeGreaterThan(80)
  await expect(word(page)).not.toHaveText(/100%/)
  release()
  await expect.poll(async () => (await state(page)).home, { timeout: 15_000 }).toBe(true)
  expect((await press(page)).intro).toBe(true)
})

test('with reduced motion everything cuts', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await atDoor(page)
  expect(await press(page)).toMatchObject({ view: 'hub', intro: false, moving: false })
  await expect(page).toHaveURL(/#hub$/)
  await film(page)
  await page.evaluate(() => { location.hash = '#bookshelf' })
  await settled(page, 'bookshelf')
  expect(new Set((await filmed(page)).map(f => f.pos.join())).size).toBeLessThanOrEqual(2)
})

test.describe('phone', () => {
  test.use({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true })
  const finger = async (page: Page) => {
    const cdp = await page.context().newCDPSession(page)
    return (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  }

  test('a sliding finger lights without opening, a tap opens', async ({ page }) => {
    await open(page, '/?still=1#cereal')
    const touch = await finger(page), p = await middle(page, 'cereal')
    await touch('touchStart', p.x, 120)
    expect((await state(page)).lit).toBeNull()
    for (let i = 1; i <= 6; i++) await touch('touchMove', p.x, 120 + (p.y - 120) * i / 6)
    expect((await state(page)).lit).toBe('cereal')
    await touch('touchEnd')
    expect(await state(page)).toMatchObject({ lit: null, held: null })
    await page.touchscreen.tap(p.x, p.y)
    expect((await state(page)).held).toBe('cereal')
  })

  test('a finger just beside the paper still gets the paper, not the slot', async ({ page }) => {
    await open(page, '/?still=1')
    const b = (await page.evaluate(() => window.__STAGE!.box('cv')))!, touch = await finger(page)
    await touch('touchStart', b.x + b.width * .15, b.y + b.height + 4) // under its drooping corner; elsewhere the box reaches lower than the paper
    expect((await state(page)).lit).toBe('cv')
    await touch('touchMove', 20, 200); await touch('touchEnd') // slide off, or it opens
    const slot = (await page.evaluate(() => window.__STAGE!.box('slot')))!
    await page.touchscreen.tap(slot.x + slot.width / 2, slot.y + slot.height - 8) // the sticker is still the slot
    expect((await state(page)).close).toBe(true)
  })

  test('hub: a swipe goes from one resting place to the next, stops at both ends, and never opens anything', async ({ page }) => {
    await open(page, '/#hub')
    const touch = await finger(page), slid = async () => (await state(page)).slid
    const swipe = async (from: number, to: number) => { await touch('touchStart', from, 500); for (let i = 1; i <= 8; i++) await touch('touchMove', from + (to - from) * i / 8, 500); await touch('touchEnd') }
    const rests = (at: number) => expect.poll(async () => Math.abs(await slid() - at), { message: `rests at ${at}` }).toBeLessThan(.002)
    await rests(2) // the desk
    await swipe(120, 290); await rests(1)
    await swipe(120, 290); await rests(0)
    await swipe(40, 380); await rests(0)
    for (const at of [1, 2, 3]) { await swipe(290, 120); await rests(at) }
    await swipe(380, 40); await rests(3)
    await swipe(200, 225); await rests(3) // too little to mean the next one
    expect(await state(page)).toMatchObject({ view: 'hub', moving: false, lit: null, glow: {} })
  })

  test('hub: every resting place shows its own things whole and a piece of the next', async ({ page }) => {
    await open(page, '/?still=1#hub')
    const seen = (slide: number) => page.evaluate(slide => {
      window.__STAGE!.look({ slide })
      return Object.fromEntries(window.__STAGE!.hotspots().map(({ id }) => { const b = window.__STAGE!.box(id); return [id, b ? (Math.min(innerWidth, b.x + b.width) - Math.max(0, b.x)) / b.width : 0] }))
    }, slide)
    const left = await seen(0), middle = await seen(1), desk = await seen(2), right = await seen(3)
    expect(left.bookshelf).toBeGreaterThan(.99); expect(left.diplomas).toBeGreaterThan(.1)
    expect(middle.window).toBeGreaterThan(.95); /* the hem of the right curtain runs out of the picture */ expect(middle.bookshelf).toBeGreaterThan(0); expect(middle.bookshelf).toBeLessThan(.5)
    for (const id of ['calendar', 'cereal']) expect(desk[id], id).toBeGreaterThan(.99)
    expect(desk.pc).toBeGreaterThan(.55) // the monitor whole; its case stands on the floor behind the TV
    expect(desk.tv).toBeGreaterThan(0); expect(desk.tv).toBeLessThan(.5)
    for (const id of ['tv', 'figurines']) expect(right[id], id).toBeGreaterThan(.99)
    expect(right.pc).toBeGreaterThan(.1)
  })

  test('hub: while a finger moves nothing is looked up and no button is moved', async ({ page }) => {
    await open(page, '/#hub')
    const touch = await finger(page)
    await page.evaluate(() => {
      const w = window as unknown as { boxes: number; moved: number }; w.boxes = w.moved = 0
      const own = window.__STAGE!.box; window.__STAGE!.box = id => { w.boxes++; return own(id) }
      new MutationObserver(l => { w.moved += l.length }).observe(document.querySelector('.hud .spots')!, { subtree: true, attributes: true })
    })
    await touch('touchStart', 300, 500)
    for (let i = 1; i <= 20; i++) await touch('touchMove', 300 - i * 5, 500)
    expect(await page.evaluate(() => { const { boxes, moved } = window as unknown as { boxes: number; moved: number }; return { boxes, moved } })).toEqual({ boxes: 0, moved: 0 })
    expect((await state(page)).lit).toBeNull()
    await touch('touchEnd')
    await expect.poll(() => page.evaluate(() => (window as unknown as { moved: number }).moved)).toBeGreaterThan(0) // once it rests
  })

  test('hub: a tap goes to what is under the finger', async ({ page }) => {
    await open(page, '/?still=1#hub')
    const p = await middle(page, 'cereal')
    await page.touchscreen.tap(p.x, p.y)
    await settled(page, 'cereal')
  })

  test('walking in shows the whole room once, from one end to the other, and settles at the desk', async ({ page }) => {
    await open(page, '/')
    await page.waitForFunction(() => window.__STAGE!.state().home, undefined, { timeout: 30_000 })
    await page.evaluate(() => { const w = window as unknown as { way: number[] }; w.way = []; const f = () => { const s = window.__STAGE!.state(); if (s.sweep) w.way.push(s.slid); requestAnimationFrame(f) }; f(); window.__STAGE!.activate('handle') })
    await expect.poll(async () => { const s = await state(page); return s.view === 'hub' && !s.sweep && !s.moving }, { timeout: 25_000 }).toBe(true)
    const way = await page.evaluate(() => (window as unknown as { way: number[] }).way), top = way.indexOf(Math.max(...way))
    expect(way[0]).toBeLessThan(.05); expect(way[top]).toBeGreaterThan(2.95)
    way.forEach((v, i) => { if (i) expect(i <= top ? v - way[i - 1] : way[i - 1] - v).toBeGreaterThanOrEqual(-1e-9) }) // there, and back, once
    expect((await state(page)).slid).toBe(2)
    const start = await page.evaluate(() => performance.now())
    await expect.poll(async () => (await state(page)).sweep, { intervals: [100], timeout: 1000 }).toBe(false)
    expect(start).toBeGreaterThan(0)
  })

  test('a finger stops the look round where it is, and the room rests at the nearest place', async ({ page }) => {
    await open(page, '/')
    await page.waitForFunction(() => window.__STAGE!.state().home, undefined, { timeout: 30_000 })
    await page.evaluate(() => { localStorage.setItem('been-home', '1'); window.__STAGE!.activate('handle') })
    await expect.poll(async () => { const s = await state(page); return s.sweep && s.slid > .1 }, { timeout: 20_000, intervals: [50] }).toBe(true)
    const touch = await finger(page)
    await touch('touchStart', 200, 400)
    expect((await state(page)).sweep).toBe(false)
    await touch('touchEnd')
    await expect.poll(async () => (await state(page)).slid % 1).toBeCloseTo(0, 2)
    expect((await state(page)).view).toBe('hub')
  })

  test('hub: focus on something out of the picture brings it in', async ({ page }) => {
    await open(page, '/?still=1#hub')
    expect(await page.evaluate(() => window.__STAGE!.box('diplomas'))).toBeNull()
    await page.getByRole('button', { name: label('diplomas'), exact: true }).focus()
    expect((await state(page)).lit).toBe('diplomas')
    expect(await page.evaluate(() => window.__STAGE!.box('diplomas'))).not.toBeNull()
  })

  for (const [view, first, last] of [['figurines', 'figurine_door', 'figurine_light'], ['diplomas', 'frame_1', 'frame_9']]) test(`${view}: starts at the left, a drag slides to the right end and back, and opens nothing`, async ({ page }) => {
    await open(page, `/#${view}`)
    const touch = await finger(page), whole = (id: string) => page.evaluate(id => { const b = window.__STAGE!.box(id); return !!b && b.x >= 0 && b.x + b.width <= innerWidth }, id)
    /** Until the room has stopped. A swipe goes one stop from where the picture is, and a slow machine draws later than three quick ones. */
    const calm = () => page.evaluate(async () => { let was = NaN, same = 0; while (same < 5) { await new Promise(requestAnimationFrame); const z = window.__STAGE!.state().pos[2]; same = Math.abs(z - was) < 1e-4 ? same + 1 : 0; was = z } })
    const drag = async (from: number, to: number) => { await touch('touchStart', from, 700); for (let i = 1; i <= 8; i++) await touch('touchMove', from + (to - from) * i / 8, 700); await touch('touchEnd'); await calm() }
    expect(await whole(first)).toBe(true); expect(await whole(last)).toBe(false)
    const start = (await camera(page)).pos, yaw = (await state(page)).yaw
    for (let i = 0; i < 3; i++) await drag(380, 40)
    await expect.poll(() => whole(last)).toBe(true)
    expect(await whole(first)).toBe(false); expect((await state(page)).yaw).toBeCloseTo(yaw, 1) // slides, and doesn't lean
    for (let i = 0; i < 3; i++) await drag(40, 380)
    await expect.poll(async () => Math.abs((await camera(page)).pos[2] - start[2])).toBeLessThan(.002)
    expect(await state(page)).toMatchObject({ view, held: null, close: false })
  })

  test('phone pictures are whole: four job books at once, two figurines, and no half diploma', async ({ page }) => {
    /** Things in the picture, and those the edge cuts. A box is a little wider than what it holds. */
    const cut = (slide: number) => page.evaluate(slide => {
      window.__STAGE!.look({ slide })
      const all = window.__STAGE!.hotspots().map(s => ({ id: s.id, b: window.__STAGE!.box(s.id) })).filter(({ id, b }) => b && /^(book|frame|figurine)_/.test(id) && b.x < innerWidth - 4 && b.x + b.width > 4)
      return { seen: all.map(a => a.id), cut: all.filter(({ b }) => b!.x < 0 || b!.x + b!.width > innerWidth).map(a => a.id) }
    }, slide)
    await open(page, '/?still=1#bookshelf')
    expect(await cut(0)).toEqual({ seen: ['book_4', 'book_3', 'book_2', 'book_1'], cut: [] })
    await page.evaluate(() => { location.hash = '#figurines' }); await settled(page, 'figurines')
    for (const i of [0, 1, 2]) expect(await cut(i)).toEqual({ seen: TOYS.slice(2 * i, 2 * i + 2).map(t => `figurine_${t}`), cut: [] })
    await page.evaluate(() => { location.hash = '#diplomas' }); await settled(page, 'diplomas')
    expect(await cut(0)).toEqual({ seen: ['frame_1', 'frame_2', 'frame_4', 'frame_5'], cut: [] }); expect(await cut(1)).toEqual({ seen: ['frame_3', 'frame_6', 'frame_7', 'frame_8', 'frame_9'], cut: [] })
  })

  for (const [view, last, slide] of [['figurines', 'figurine_light', 3], ['diplomas', 'frame_9', 0]] as const) test(`${view}: focus brings a hidden one into the picture, and hub is where it was left`, async ({ page }) => {
    await open(page, '/?still=1#hub')
    await page.evaluate(slide => window.__STAGE!.look({ slide }), slide)
    const hub = await camera(page)
    await page.evaluate(v => { location.hash = `#${v}` }, view); await settled(page, view)
    await page.getByRole('button', { name: label(last), exact: true }).focus()
    expect((await state(page)).lit).toBe(last)
    const b = (await page.evaluate(id => window.__STAGE!.box(id), last))!
    expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(412)
    await page.keyboard.press('Escape'); await settled(page, 'hub')
    expect(await camera(page)).toEqual(hub)
  })

  test('diplomas: the others stay while one is close, Previous and Next are readable on all of them, and Back shows the one last looked at', async ({ page }) => {
    await open(page, '/?still=1#diplomas')
    const wall = () => page.evaluate(() => { window.__STAGE!.highlight(null); window.__STAGE!.look({ fresh: true }); return document.querySelector('canvas')!.toDataURL() }), before = await wall()
    await page.evaluate(() => window.__STAGE!.activate('frame_2'))
    expect(await page.evaluate(() => window.__STAGE!.under(300, 760))).toContain('frame_4') // below it
    await page.addStyleTag({ content: '.hud .control{color:#0000!important;text-shadow:none!important}' })
    for (let i = 2; i <= 9; i++) {
      expect((await state(page)).at).toBe(`frame_${i}`)
      for (const name of ['Previous', 'Next']) { // the letters are #f3eedd, and WCAG asks for 4.5 to 1
        const clip = (await page.getByRole('button', { name }).boundingBox())!, png = (await page.screenshot({ clip })).toString('base64')
        const lightest = await page.evaluate(async png => {
          const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob()), c = new OffscreenCanvas(img.width, img.height), g = c.getContext('2d')!; g.drawImage(img, 0, 0)
          const d = g.getImageData(0, 0, c.width, c.height).data, one = (v: number) => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; let most = 0
          for (let i = 0; i < d.length; i += 4) most = Math.max(most, .2126 * one(d[i]) + .7152 * one(d[i + 1]) + .0722 * one(d[i + 2]))
          return most
        }, png)
        expect((.855 + .05) / (lightest + .05), `${name} at frame_${i}`).toBeGreaterThan(4.5)
      }
      if (i < 9) await page.evaluate(() => window.__STAGE!.step(1))
    }
    await page.evaluate(() => { window.__STAGE!.step(-1); window.__STAGE!.step(-1) })
    expect((await state(page)).at).toBe('frame_7')
    await page.keyboard.press('Escape')
    const b = (await page.evaluate(() => window.__STAGE!.box('frame_7')))!
    expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(412)
    expect(await wall() === before).toBe(true)
  })

  test('tv: the sound switch covers no figurine and nothing else to press', async ({ page }) => {
    await open(page, '/?still=1#tv')
    const box = async (name: string) => (await page.getByRole('button', { name, exact: true }).boundingBox())!, s = await box('Sound on')
    const apart = (a: { x: number; y: number; width: number; height: number }) => a.x >= s.x + s.width || s.x >= a.x + a.width || a.y >= s.y + s.height || s.y >= a.y + a.height
    for (const i of TOYS) expect(apart((await page.evaluate(i => window.__STAGE!.outline(`prop:figurine_${i}`), i))!), `figurine_${i}`).toBe(true)
    expect(apart(await box('Back'))).toBe(true); expect(apart((await page.getByRole('link', { name: 'Plain version' }).boundingBox())!)).toBe(true)
  })

  test('in another view a sideways drag leans, and letting go straightens', async ({ page }) => {
    await open(page, '/#window')
    const touch = await finger(page), yaw = async () => (await state(page)).yaw, start = await yaw()
    await touch('touchStart', 100, 600)
    for (let i = 1; i <= 5; i++) await touch('touchMove', 100 + 40 * i, 600)
    await expect.poll(yaw).toBeGreaterThan(start + 3)
    await touch('touchEnd')
    await expect.poll(async () => Math.abs(await yaw() - start)).toBeLessThan(.1)
  })
})

test('the job books stand in order of time from left to right, and the keyboard follows', async ({ page }) => {
  await open(page, '/?still=1#bookshelf')
  const shelf = await page.evaluate(() => window.__STAGE!.hotspots().map(s => ({ name: s.name, x: window.__STAGE!.box(s.id)!.x })))
  expect([...shelf].sort((a, b) => a.x - b.x).map(s => s.name)).toEqual(['Ran Trans AB', 'Georgisk Vinkällare', 'GlorifyTC', 'Proposales'])
  expect(shelf.map(s => s.name)).toEqual([...shelf].sort((a, b) => a.x - b.x).map(s => s.name)) // the order of the Tab key
})

/** The table in NOTES.md, round three. */
const TABLE = { door: { handle: ['Door', '(Come In)'], cv: ['Paper', '(CV)'], slot: ['Letter Slot', '(Leave a Note)'], light: ['Light', '(On and Off)'] },
  hub: { bookshelf: ['Bookshelf', '(Experience)'], figurines: ['Figurines', '(Projects)'], tv: ['TV', '(Personal Art)'], pc: ['Computer', '(About Me, CV and Blog)'], cereal: ['Cereal Box', '(How I Work)'], diplomas: ['Diplomas', '(Skills and Education)'], window: ['Window', '(Stockholm Right Now)'], calendar: ['Calendar', '(GitHub Activity)'] }, calendar: { page: ['', ''] },
  bookshelf: { book_4: ['Ran Trans AB', '(2023 to 2026)'], book_1: ['Proposales', '(2026 to present)'] }, figurines: { figurine_door: ["Rustam's Apartment", '(This Website)'], figurine_player: ['Niche Music Streamer', '(Self-Hosted Music Player)'], figurine_suitcase: ['Inbox to Draft', '(Email to Proposal)'], figurine_bouncer: ['Gatekeep', '(Music Journal App)'] }, diplomas: { frame_1: ['Frontend', ''] } }
for (const [width, height] of [[1440, 900], [412, 915], [915, 412]]) test(`two-line names at ${width}x${height}: as in the table, the second smaller and softer, whole and clear of the buttons`, async ({ page }) => {
  await page.setViewportSize({ width, height })
  await open(page, '/?still=1')
  for (const [view, all] of Object.entries(TABLE)) {
    if (view !== 'door') { await page.evaluate(v => { location.hash = `#${v}` }, view); await page.waitForFunction(v => window.__READY && window.__STAGE!.state().view === v, view) }
    for (const [id, [first, second]] of Object.entries(all)) {
      await page.evaluate(id => window.__STAGE!.highlight(id), id)
      const now = await page.evaluate(() => {
        const w = document.querySelector<HTMLElement>('.hud .word')!, s = w.querySelector('small'), b = w.getBoundingClientRect(), under = s?.getBoundingClientRect()
        const near = [...document.querySelectorAll('.hud .control')].filter(c => (c as HTMLElement).offsetParent).some(c => { const r = c.getBoundingClientRect(); return r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top })
        return { first: w.firstChild?.textContent ?? '', second: s?.textContent ?? '', lower: !under || under.top > b.top + 8, smaller: !s || parseFloat(getComputedStyle(s).fontSize) < parseFloat(getComputedStyle(w).fontSize), softer: !s || getComputedStyle(s).color !== getComputedStyle(w).color, inside: b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, near }
      })
      expect(now, `${view} ${id}`).toEqual({ first, second, lower: true, smaller: true, softer: true, inside: true, near: false })
    }
  }
})

/** Mean colour of what lies in a thing's box, from the canvas itself. */
const colourOf = (page: Page, id: string) => page.evaluate(id => {
  const b = window.__STAGE!.box(id)!, src = document.querySelector('canvas')!, c = document.createElement('canvas'), k = src.width / innerWidth; c.width = c.height = 24
  const g = c.getContext('2d')!; g.drawImage(src, (b.x + b.width * .2) * k, (b.y + b.height * .2) * k, b.width * .6 * k, b.height * .6 * k, 0, 0, 24, 24)
  const d = g.getImageData(0, 0, 24, 24).data, sum = [0, 0, 0], lum: number[] = []
  for (let i = 0; i < d.length; i += 4) { for (let j = 0; j < 3; j++) sum[j] += d[i + j]; lum.push(d[i] * .21 + d[i + 1] * .72 + d[i + 2] * .07) }
  const mean = lum.reduce((a, v) => a + v) / lum.length
  return { rgb: sum.map(v => v / 576), spread: Math.sqrt(lum.reduce((a, v) => a + (v - mean) ** 2, 0) / lum.length) }
}, id)
const towards = (from: number[], to: number[], hex: string) => { const want = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), off = (c: number[]) => Math.hypot(...c.map((v, i) => v - want[i])); return off(from) - off(to) }
test('a highlight pulls the whole object to its own colour, keeps its texture, and reaches nothing that shares its material', async ({ page }) => {
  await open(page, '/?still=1#bookshelf')
  // Nothing starts out with a trace of a highlight.
  const same = await page.evaluate(() => { const c = () => document.querySelector('canvas')!.toDataURL(), before = c(); for (const id of ['book_1', 'book_4']) { window.__STAGE!.highlight(id); window.__STAGE!.look({}) } window.__STAGE!.highlight(null); window.__STAGE!.look({}); return c() === before })
  expect(same).toBe(true)
  const all = ['book_4', 'book_3', 'book_2', 'book_1'], colours = await page.evaluate(() => window.__STAGE!.colours())
  for (const [view, ids] of [['bookshelf', all], ['figurines', TOYS.map(t => `figurine_${t}`)], ['diplomas', ['frame_1', 'frame_2', 'frame_3']], ['hub', ['bookshelf', 'cereal', 'pc', 'tv', 'diplomas']]] as const) {
    await page.evaluate(v => { location.hash = `#${v}` }, view); await page.waitForFunction(v => window.__READY && window.__STAGE!.state().view === v, view)
    const now = view === 'bookshelf' ? colours : await page.evaluate(() => window.__STAGE!.colours())
    const plain = Object.fromEntries(await Promise.all(ids.map(async id => [id, await colourOf(page, id)])))
    for (const id of ids) {
      await page.evaluate(id => { window.__STAGE!.highlight(id); window.__STAGE!.look({}) }, id)
      const lit = await colourOf(page, id)
      expect(towards(plain[id].rgb, lit.rgb, now[id]), `${view} ${id}`).toBeGreaterThan(12)
      expect(lit.spread, `${view} ${id} is not flat`).toBeGreaterThan(plain[id].spread * .35)
      if (view !== 'hub') for (const other of ids.filter(o => o !== id)) expect(Math.hypot(...(await colourOf(page, other)).rgb.map((v, i) => v - plain[other].rgb[i])), `${other} while ${id} is lit`).toBeLessThan(1)
      await page.evaluate(() => { window.__STAGE!.highlight(null); window.__STAGE!.look({}) })
      expect((await colourOf(page, id)).rgb).toEqual(plain[id].rgb)
    }
  }
})

for (const [width, height] of [[1440, 900], [412, 915], [915, 412]]) test(`walking in at ${width}x${height} never costs more than 60,000 triangles or 120 draw calls`, async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width, height })
  await open(page, '/?still=1'); await page.waitForFunction(() => window.__STAGE!.state().home, undefined, { timeout: 30_000 })
  const all = await page.evaluate(() => Array.from({ length: 21 }, (_, i) => { window.__STAGE!.look({ intro: i / 20 }); return { ...window.__STATS! } })), most = { triangles: Math.max(...all.map(s => s.triangles)), calls: Math.max(...all.map(s => s.calls)) }
  console.log(`${width}x${height} walking in: ${most.triangles} triangles, ${most.calls} draw calls`)
  expect(most.triangles).toBeLessThanOrEqual(60_000); expect(most.calls).toBeLessThanOrEqual(120)
})

test('a figurine takes its own shadow along, and no other', async ({ page }) => {
  await open(page, '/?still=1#figurines')
  const shadows = () => page.evaluate(() => window.__STAGE!.shaded())
  const all = await shadows()
  expect(Object.keys(all).sort()).toEqual(['shelf', ...TOYS.map(t => `figurine_${t}`)].sort()); expect(Object.values(all).every(Boolean)).toBe(true)
  for (const id of TOYS.map(t => `figurine_${t}`)) {
    await page.evaluate(id => window.__STAGE!.activate(id), id); expect(await shadows()).toEqual({ ...all, [id]: false })
    await page.evaluate(() => window.__STAGE!.putBack()); await expect.poll(shadows).toEqual(all)
  }
})

for (const [width, height] of [[1440, 900], [412, 915], [915, 412]]) test(`no figurine is cut off at ${width}x${height}: not on the shelf, and not from the room`, async ({ page }) => {
  await page.setViewportSize({ width, height })
  await open(page, '/?still=1#figurines')
  const phone = height > width, whole = (slide: number) => page.evaluate(([slide, all]) => { window.__STAGE!.look({ slide: slide as number }); return (all as string[]).filter(t => { const b = window.__STAGE!.outline(`prop:figurine_${t}`); return b && b.x >= 0 && b.x + b.width <= innerWidth && b.y >= 0 && b.y + b.height <= innerHeight }) }, [slide, [...TOYS]] as [number, string[]])
  const seen = []; for (const slide of phone ? [0, 1, 2] : [0]) seen.push(await whole(slide))
  expect(seen).toEqual(phone ? [TOYS.slice(0, 2), TOYS.slice(2, 4), TOYS.slice(4)] : [[...TOYS]])
  await page.evaluate(() => { location.hash = '#hub' }); await page.waitForFunction(() => window.__READY && window.__STAGE!.state().view === 'hub')
  expect(await whole(phone ? 3 : 0)).toEqual([...TOYS])
})

test('the shelf hangs clear of the corner, the desk, the calendar and the TV, and everything on it stands on the board', async ({ page }) => {
  await open(page, '/?still=1#hub')
  const box = (name: string) => page.evaluate(n => window.__STAGE!.space(n), name), shelf = await box('prop:shelf')
  expect(shelf.min[2], 'from the corner').toBeGreaterThan(.3)
  for (const other of ['prop:desk', 'prop:calendar', 'prop:pc', 'prop:tv']) { const o = await box(other); expect([0, 1, 2].some(i => o.max[i] < shelf.min[i] - .02 || o.min[i] > shelf.max[i] + .02), other).toBe(true) }
  let last = shelf.min[2]
  for (const t of TOYS) { const o = await box(`prop:figurine_${t}`); expect(o.min[2], `${t} is right of the one before, and on the board`).toBeGreaterThan(last); expect(o.max[2]).toBeLessThan(shelf.max[2]); expect(Math.abs(o.min[1] - shelf.max[1])).toBeLessThan(.004); last = o.max[2] }
})

for (const [width, height] of [[1440, 900], [412, 915], [915, 412]]) test(`with everything lit at ${width}x${height} no picture costs more than 60,000 triangles or 120 draw calls`, async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width, height })
  await open(page, '/?still=1'); await page.waitForFunction(() => window.__STAGE!.state().home, undefined, { timeout: 30_000 })
  for (const view of ['door', 'hub', 'cereal', 'pc', 'bookshelf', 'figurines', 'diplomas', 'tv', 'window']) {
    await page.evaluate(v => { location.hash = `#${v}` }, view); await page.waitForFunction(v => window.__READY && window.__STAGE!.state().view === v, view)
    for (const slide of height > width && view === 'hub' ? [0, 1, 2, 3] : height > width && view === 'figurines' ? [0, 1, 2] : [0]) {
      const cost = await page.evaluate(slide => { window.__STAGE!.look({ all: true, slide }); return window.__STATS! }, slide)
      console.log(`${width}x${height} ${view} ${slide}: ${cost.triangles} triangles, ${cost.calls} draw calls`)
      expect(cost.triangles).toBeLessThanOrEqual(60_000); expect(cost.calls).toBeLessThanOrEqual(120)
    }
  }
})

for (const [width, height] of [[1440, 900], [412, 915], [915, 412]]) test(`the noticeboard at ${width}x${height}: whole in the picture beside a whole door, a click leans in, and Back leads to the door`, async ({ page }) => {
  await page.setViewportSize({ width, height })
  await open(page, '/?still=1')
  for (const name of ['prop:noticeboard', 'flyer', 'door', 'prop:light_button']) {
    const b = (await page.evaluate(n => window.__STAGE!.outline(n), name))!
    expect(b, name).not.toBeNull()
    expect(b.x, name).toBeGreaterThanOrEqual(0); expect(b.x + b.width, name).toBeLessThanOrEqual(width)
    if (name !== 'door') { expect(b.y, name).toBeGreaterThanOrEqual(0); expect(b.y + b.height, name).toBeLessThanOrEqual(height) }
  }
  const [board, door] = await page.evaluate(() => ['prop:noticeboard', 'door'].map(n => window.__STAGE!.outline(n)!))
  expect(board.x + board.width).toBeLessThan(door.x)
  await page.mouse.click(board.x + board.width / 2, board.y + board.height / 2)
  await expect.poll(async () => (await state(page)).view).toBe('noticeboard')
  const near = (await page.evaluate(() => window.__STAGE!.outline('flyer')))!, far = (await page.evaluate(() => window.__STAGE!.outline('prop:noticeboard')))!
  expect(near.width).toBeGreaterThan(width * .15)
  expect(far.x).toBeGreaterThanOrEqual(0); expect(far.x + far.width).toBeLessThanOrEqual(width); expect(far.y).toBeGreaterThanOrEqual(0); expect(far.y + far.height).toBeLessThanOrEqual(height)
  await expect(page.locator('.hud')).toContainText('New here? Press things.') // for a screen reader
  await page.getByRole('button', { name: 'Back' }).click()
  await expect.poll(async () => (await state(page)).view).toBe('door')
  await expect(page.locator('.hud')).not.toContainText('New here?')
})

for (const [width, height] of [[1440, 900], [412, 915], [915, 412]]) test(`the newspaper ad at ${width}x${height}: hangs mostly below the noticeboard on the wall, and one press on it opens /cv`, async ({ page }) => {
  await page.setViewportSize({ width, height })
  await open(page, '/?still=1')
  const [paper, board, door] = await page.evaluate(() => ['cv_ad', 'prop:noticeboard', 'door'].map(n => window.__STAGE!.outline(n)!)), foot = board.y + board.height
  expect(paper.x).toBeGreaterThanOrEqual(0); expect(paper.x + paper.width).toBeLessThan(door.x)
  expect(paper.y).toBeLessThan(foot); expect(paper.y + paper.height).toBeGreaterThan(foot + paper.height / 2); expect(paper.y + paper.height).toBeLessThan(height)
  const at = { x: paper.x + paper.width / 2, y: paper.y + paper.height / 2 }
  await page.mouse.move(at.x, at.y)
  await expect(word(page)).toHaveText('Newspaper Ad (Plain CV)')
  await page.mouse.click(at.x, at.y)
  await expect(page).toHaveURL(/\/cv/)
  await expect(page.getByRole('heading', { name: 'Experience' })).toBeVisible()
})
