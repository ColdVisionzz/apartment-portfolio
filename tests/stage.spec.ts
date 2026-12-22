import { expect, test, type Page } from '@playwright/test'
import { names } from '../src/content/content'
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
    await expect(word(page)).toHaveText(names[id])
    await expect(page.locator('canvas')).toHaveCSS('cursor', 'pointer')
    await page.mouse.move(EMPTY.x, EMPTY.y)
    expect((await state(page)).lit).toBeNull()
    await expect(word(page)).toBeEmpty()
  }
})

test('the outline is really drawn round the box, and goes away again', async ({ page }) => {
  await open(page, '/?still=1#cereal')
  const shot = () => page.locator('canvas').screenshot(), before = await shot()
  const p = await middle(page, 'cereal')
  await page.mouse.move(p.x, p.y)
  await expect.poll(async () => (await shot()).equals(before)).toBe(false)
  await page.mouse.move(EMPTY.x, EMPTY.y)
  await expect(word(page)).toBeEmpty()
  await expect.poll(async () => (await shot()).equals(before)).toBe(true)
})

test('focus lights the same way as the mouse', async ({ page }) => {
  await open(page, '/?still=1#cereal')
  await page.getByRole('button', { name: names.cereal, exact: true }).focus()
  expect((await state(page)).lit).toBe('cereal')
  await expect(word(page)).toHaveText(names.cereal)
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

test('the paper goes to the CV, the letter slot moves close and Back returns', async ({ page }) => {
  await open(page, '/?still=1')
  const slot = (await page.evaluate(() => window.__STAGE!.box('slot')))!
  await page.mouse.click(slot.x + slot.width / 2, slot.y + slot.height - 8) // the sticker
  expect((await state(page)).close).toBe(true)
  await page.getByRole('button', { name: 'Back' }).click()
  expect((await state(page)).close).toBe(false)
  const p = await middle(page, 'cv')
  await page.mouse.click(p.x, p.y)
  await expect(page).toHaveURL(/\/cv/)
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
  // No more mouse events: the view slides on under a resting mouse, and the outline must let go by itself.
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
    send('pointermove')
    const { lit } = window.__STAGE!.state()
    if (slip === 'before the press') await gone()
    send('pointerdown')
    if (slip === 'before the release') await gone()
    send('pointerup')
    return lit
  }, slip)
  expect(lit).toBe('handle')
  expect((await state(page)).intro).toBe(true)
})

// ---------- moving between views ----------
const ROOMS = ['pc', 'cereal', 'bookshelf', 'figurines', 'tv', 'diplomas', 'window'] as const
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
  await page.getByRole('button', { name: 'Back' }).click()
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
  await page.getByRole('button', { name: 'Back' }).click(); await settled(page, 'hub')
  await page.keyboard.press('Escape'); await settled(page, 'door')
  await expect(page).toHaveURL(/#door$/)
  await expect(page.getByRole('button', { name: 'Back' })).toBeHidden()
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
    await expect(word(page)).toHaveText(names[id])
    await expect.poll(async () => (await shot()).equals(before)).toBe(false)
    await page.mouse.move(640, 690) // the bare floor
    expect((await state(page)).lit).toBeNull()
    await page.getByRole('button', { name: names[id], exact: true }).focus()
    expect((await state(page)).lit).toBe(id)
    await expect(word(page)).toHaveText(names[id])
  }
  await page.getByRole('button', { name: names.window, exact: true }).focus()
  await page.keyboard.press('Enter')
  await settled(page, 'window')
})

test('nothing is drawn while nothing moves', async ({ page }) => {
  await open(page, '/#hub')
  const calls = (move: boolean) => page.evaluate(async move => {
    const gl = document.querySelector('canvas')!.getContext('webgl2')!, own = gl.drawElements
    let n = 0
    gl.drawElements = function (...a) { n++; own.apply(this, a) }
    if (move) location.hash = '#window'
    await new Promise(r => setTimeout(r, 600))
    gl.drawElements = own
    return n
  }, move)
  expect(await calls(false)).toBe(0)
  expect(await calls(true)).toBeGreaterThan(0) // the counter does count
})

// ---------- the way in ----------
const atDoor = async (page: Page) => { await open(page, '/'); await expect.poll(async () => (await state(page)).home, { timeout: 20_000 }).toBe(true) }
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
  await page.getByRole('button', { name: 'Back' }).click()
  await settled(page, 'door')
  expect((await walk()).time).toBeLessThan(2500)
})

test('a click ends the intro at once and does nothing else, and later the door is shut again', async ({ page }) => {
  await atDoor(page)
  const door = () => page.evaluate(() => { window.__STAGE!.highlight(null); window.__STAGE!.look({}); return document.querySelector('canvas')!.toDataURL() }), before = await door()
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

  test('idle: things light up by themselves, without a word', async ({ page }) => {
    await open(page, '/')
    const seen = new Set<string>()
    await expect.poll(async () => { const { lit } = await state(page); if (lit) seen.add(lit); return seen.size }, { timeout: 20_000, intervals: [150] }).toBeGreaterThan(1)
    await expect(word(page)).toBeEmpty()
  })

  test('touching during a glimpse behaves like any touch', async ({ page }) => {
    await open(page, '/#cereal')
    const touch = await finger(page), p = await middle(page, 'cereal'), glimpse = () => expect.poll(async () => (await state(page)).lit, { timeout: 15_000, intervals: [60] }).toBe('cereal')
    await glimpse()
    await touch('touchStart', p.x, p.y)
    await expect(word(page)).toHaveText(names.cereal)
    await touch('touchMove', p.x, 80); await touch('touchEnd')
    await glimpse()
    await touch('touchStart', 200, 80)
    expect((await state(page)).lit).toBeNull()
    await touch('touchEnd')
  })

  test('hub: a sideways drag slides along the room, stops at both ends, and never opens anything', async ({ page }) => {
    await open(page, '/#hub')
    const touch = await finger(page), x = async () => (await state(page)).pos[0], start = await x()
    const drag = async (from: number, to: number) => { await touch('touchStart', from, 500); for (let i = 1; i <= 8; i++) await touch('touchMove', from + (to - from) * i / 8, 500); await touch('touchEnd') }
    const rests = async () => { let was = NaN; await expect.poll(async () => { const b = was; was = await x(); return Math.abs(was - b) < .001 }, { intervals: [150] }).toBe(true); return x() }
    await drag(100, 250)
    expect(await rests()).toBeLessThan(start - .3)
    for (let i = 0; i < 4; i++) await drag(40, 380)
    const left = await rests()
    await drag(40, 380)
    expect(Math.abs(await rests() - left)).toBeLessThan(.002)
    expect((await page.evaluate(() => window.__STAGE!.box('diplomas')))!.x).toBeGreaterThanOrEqual(0) // the whole wall of frames
    for (let i = 0; i < 6; i++) await drag(380, 40)
    expect(await rests()).toBeGreaterThan(start)
    const tv = (await page.evaluate(() => window.__STAGE!.box('tv')))!
    expect(tv.x + tv.width).toBeLessThanOrEqual(412)
    expect(await state(page)).toMatchObject({ view: 'hub', moving: false })
  })

  test('hub: a short drag lights what is under the finger, a tap goes there', async ({ page }) => {
    await open(page, '/?still=1#hub')
    const touch = await finger(page), p = await middle(page, 'cereal')
    await touch('touchStart', p.x, p.y - 150)
    expect((await state(page)).lit).toBeNull()
    for (let i = 1; i <= 5; i++) await touch('touchMove', p.x, p.y - 150 + 30 * i)
    expect((await state(page)).lit).toBe('cereal')
    await touch('touchEnd')
    expect(await state(page)).toMatchObject({ lit: null, view: 'hub' })
    await page.touchscreen.tap(p.x, p.y)
    await settled(page, 'cereal')
  })

  test('hub: focus on something out of the picture brings it in', async ({ page }) => {
    await open(page, '/?still=1#hub')
    expect(await page.evaluate(() => window.__STAGE!.box('diplomas'))).toBeNull()
    await page.getByRole('button', { name: names.diplomas, exact: true }).focus()
    expect((await state(page)).lit).toBe('diplomas')
    expect(await page.evaluate(() => window.__STAGE!.box('diplomas'))).not.toBeNull()
  })

  test('hub: idle, only things in the picture light up', async ({ page }) => {
    await open(page, '/#hub')
    const seen = new Set<string>()
    await expect.poll(async () => { const { lit } = await state(page); if (lit) seen.add(lit); return seen.size }, { timeout: 20_000, intervals: [150] }).toBeGreaterThan(2)
    expect(seen).not.toContain('diplomas')
    await expect(word(page)).toBeEmpty()
  })

  test('in another view a sideways drag leans, and letting go straightens', async ({ page }) => {
    await open(page, '/#bookshelf')
    const touch = await finger(page), yaw = async () => (await state(page)).yaw, start = await yaw()
    await touch('touchStart', 100, 600)
    for (let i = 1; i <= 5; i++) await touch('touchMove', 100 + 40 * i, 600)
    await expect.poll(yaw).toBeGreaterThan(start + 3)
    await touch('touchEnd')
    await expect.poll(async () => Math.abs(await yaw() - start)).toBeLessThan(.1)
  })
})
