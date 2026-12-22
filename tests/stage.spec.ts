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
    await touch('touchStart', b.x + b.width / 2, b.y + b.height + 4)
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
})
