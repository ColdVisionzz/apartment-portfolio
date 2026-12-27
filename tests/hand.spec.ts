import { expect, test, type Page } from '@playwright/test'
import { label, lines, projects } from '../src/content/content'
import type {} from '../src/engine/stage'

// Putting things back, and reading a project beside its figurine.
const open = async (page: Page, url: string) => { await page.goto(url); await page.waitForFunction(() => window.__READY === true) }
const state = (page: Page) => page.evaluate(() => window.__STAGE!.state())
const middle = async (page: Page, id: string) => { const b = (await page.evaluate(i => window.__STAGE!.box(i), id))!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
const held = (page: Page) => page.evaluate(() => window.__STAGE!.holding())
/** What anyone could see of keyboard focus or a highlight. */
const marks = (page: Page) => page.evaluate(() => ({
  lines: [...document.querySelectorAll('.hud .spot, .hud .control')].filter(e => (e as HTMLElement).checkVisibility() && (getComputedStyle(e).outlineStyle !== 'none' || getComputedStyle(e, '::after').content !== 'none')).length,
  lit: window.__STAGE!.state().lit, glow: Object.keys(window.__STAGE!.state().glow), word: document.querySelector('.hud .word')!.textContent,
}))
const NOTHING = { lines: 0, lit: null, glow: [], word: '' }, EMPTY = { x: 640, y: 60 }

test.describe('put back', () => {
  for (const [view, id] of [['cereal', 'cereal'], ['figurines', 'figurine_door'], ['figurines', 'figurine_player'], ['figurines', 'figurine_bouncer'], ['bookshelf', 'book_1']]) for (const way of ['Esc', 'the button', 'Esc after its text', 'the button after its text']) {
    if (id.startsWith('figurine') && way.includes('text')) continue // there it is always open
    test(`${id} with a mouse and ${way}: no line, and nothing lit that isn't under the mouse`, async ({ page }) => {
      await open(page, `/?still=1#${view}`)
      const p = await middle(page, id)
      await page.mouse.click(p.x, p.y)
      expect((await state(page)).held).toBe(id)
      if (way.includes('text')) {
        await page.getByRole('button', { name: 'Read' }).click()
        await page.mouse.move(EMPTY.x, EMPTY.y); await page.keyboard.press('Escape')
        await expect(page.getByRole('dialog')).toHaveCount(0)
        expect((await marks(page)).lines).toBe(0)
      }
      await page.mouse.move(EMPTY.x, EMPTY.y)
      if (way.startsWith('Esc')) await page.keyboard.press('Escape'); else await page.getByRole('button', { name: 'Put back' }).click()
      await expect.poll(async () => (await state(page)).held).toBeNull()
      expect(await marks(page)).toEqual(NOTHING)
      await page.mouse.move(EMPTY.x + 5, EMPTY.y)
      expect(await marks(page)).toEqual(NOTHING)
    })
  }

  test('a mouse that rests on the object finds it lit, and one that turns it with the arrow keys is still a mouse', async ({ page }) => {
    await open(page, '/?still=1#cereal')
    const p = await middle(page, 'cereal')
    await page.mouse.click(p.x, p.y); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Escape')
    await expect.poll(async () => (await state(page)).held).toBeNull()
    expect(await marks(page)).toEqual({ lines: 0, lit: 'cereal', glow: ['cereal'], word: label('cereal') })
  })

  for (const [view, id] of [['cereal', 'cereal'], ['figurines', 'figurine_door']]) test(`${id} with Tab, Enter and Esc: back on it, with its line and its light, until the mouse moves`, async ({ page }) => {
    await open(page, `/?still=1#${view}`)
    await page.mouse.move(EMPTY.x, EMPTY.y)
    await page.keyboard.press('Tab'); await page.keyboard.press('Enter')
    await expect.poll(async () => (await state(page)).held).toBe(id)
    await page.keyboard.press('Escape')
    await expect.poll(async () => (await state(page)).held).toBeNull()
    expect(await marks(page)).toEqual({ lines: 1, lit: id, glow: [id], word: label(id) })
    await page.mouse.move(EMPTY.x + 5, EMPTY.y)
    expect(await marks(page)).toEqual(NOTHING)
  })

  test('Back, a diploma and the note form leave nothing behind for a mouse', async ({ page }) => {
    await open(page, '/?still=1#diplomas')
    const p = await middle(page, 'frame_1')
    await page.mouse.click(p.x, p.y); await expect.poll(async () => (await state(page)).at).toBe('frame_1')
    await page.mouse.move(EMPTY.x, EMPTY.y); await page.keyboard.press('Escape')
    await expect.poll(async () => (await state(page)).at).toBeNull()
    expect(await marks(page)).toEqual(NOTHING)
    await page.keyboard.press('Escape'); await expect.poll(async () => (await state(page)).view).toBe('hub')
    expect((await marks(page)).lines).toBe(0)
    await open(page, '/?still=1&again#door')
    await page.evaluate(() => window.__STAGE!.activate('slot'))
    await expect.poll(async () => (await state(page)).at).toBe('slot')
    const n = await middle(page, 'note'); await page.mouse.click(n.x, n.y)
    if (!await page.getByRole('dialog').count()) await page.evaluate(() => window.__STAGE!.activate('note'))
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.mouse.move(EMPTY.x, EMPTY.y); await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await marks(page)).toEqual(NOTHING)
  })
})

for (const [width, height] of [[1440, 900], [915, 412]]) test.describe(`a figurine and its leaflet at ${width}x${height}`, () => {
  test.use({ viewport: { width, height } })
  const leaflet = (page: Page) => page.locator('aside.read')

  test('it stands in the left half and its text is always there on the right, without Read or Close', async ({ page }) => {
    for (const [i, project] of projects.entries()) {
      await open(page, `/?still=1&hold=figurine_${project.toy}&n=${i}#figurines`)
      await expect(leaflet(page).getByRole('heading')).toHaveText(project.name)
      await expect(leaflet(page)).toContainText(project.about)
      await expect(page.getByRole('button', { name: /^(Read|Close)$/ })).toHaveCount(0)
      await expect(page.getByRole('dialog')).toHaveCount(0)
      expect(await leaflet(page).locator('.print').evaluate(e => e.scrollHeight - e.clientHeight), 'nothing of it is cut').toBeLessThanOrEqual(0)
      const text = (await leaflet(page).boundingBox())!
      expect(text.x).toBeGreaterThanOrEqual(width / 2); expect(text.x + text.width).toBeLessThanOrEqual(width); expect(text.y).toBeGreaterThanOrEqual(0); expect(text.y + text.height).toBeLessThanOrEqual(height)
      const b = (await held(page))!
      expect(Math.abs(b.x + b.width / 2 - width / 4)).toBeLessThan(width * .04)
      for (const c of await page.locator('.hud .control:visible').all()) { const k = (await c.boundingBox())!; expect(k.x + k.width <= text.x || k.y >= text.y + text.height || k.y + k.height <= text.y).toBe(true) }
    }
  })

  test('at every angle and as near as it comes, it stays clear of the text and in the picture', async ({ page }) => {
    for (const id of projects.map(p => `figurine_${p.toy}`)) {
      await open(page, `/?still=1&hold=${id}&n=${id}#figurines`)
      const text = (await leaflet(page).boundingBox())!
      await page.mouse.move(width / 4, height / 2)
      for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -400)
      for (const [x, y] of [[0, 0], [45, 0], [45, 0], [45, 0], [45, 0], [0, 45], [0, 45], [30, 45], [60, 45], [45, -30], [45, 60]]) {
        await page.evaluate(([x, y]) => window.__STAGE!.turn(x, y), [x, y]); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))
        const b = (await held(page))!
        expect(b.x + b.width).toBeLessThan(text.x); expect(b.x).toBeGreaterThanOrEqual(-1)
      }
    }
  })

  test('it turns freely while the text is marked and followed, and a drag in the text never turns it', async ({ page }) => {
    await open(page, '/?still=1&hold=figurine_door#figurines')
    const angle = async () => (await state(page)).angle, x = width / 4, y = height / 2
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 80, y, { steps: 4 }); await page.mouse.up()
    expect(await angle()).toBeGreaterThan(30)
    await expect(leaflet(page)).toBeVisible()
    const was = await angle(), p = (await leaflet(page).locator('.about').boundingBox())!
    await page.mouse.move(p.x + 24, p.y + p.height / 2); await page.mouse.down(); await page.mouse.move(p.x + 200, p.y + p.height / 2, { steps: 5 }); await page.mouse.up()
    expect(await page.evaluate(() => getSelection()!.toString().length)).toBeGreaterThan(5)
    await page.mouse.wheel(0, 200)
    expect(await angle()).toBe(was); expect((await state(page)).held).toBe('figurine_door')
    const [popup] = await Promise.all([page.waitForEvent('popup'), leaflet(page).getByRole('link', { name: 'Code' }).click()]); await popup.close()
    expect((await state(page)).held).toBe('figurine_door')
  })

  for (const way of ['Esc', 'Put back', 'a press on the empty room']) test(`${way} puts it back, and the leaflet leaves with it`, async ({ page }) => {
    await open(page, '/?still=1&hold=figurine_door#figurines')
    await page.mouse.click(width / 4, height / 2) // a click on the figurine itself does nothing
    expect((await state(page)).held).toBe('figurine_door')
    if (way === 'Esc') await page.keyboard.press('Escape'); else if (way === 'Put back') await page.getByRole('button', { name: way }).click(); else await page.mouse.click(width * .47, 20)
    await expect.poll(async () => (await state(page)).held).toBeNull()
    await expect(leaflet(page)).toHaveCount(0)
  })

  test('by keyboard: arrows turn it, but scroll the text when that has the focus', async ({ page }) => {
    await open(page, '/?still=1#figurines')
    await page.keyboard.press('Tab'); await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Put back' })).toBeFocused()
    await page.keyboard.press('ArrowRight', { delay: 60 }); await expect.poll(async () => (await state(page)).angle).toBeGreaterThan(1)
    const was = (await state(page)).angle
    await leaflet(page).getByRole('region').focus(); await page.keyboard.press('ArrowDown', { delay: 60 })
    expect((await state(page)).angle).toBe(was)
  })
})

for (const calm of [false, true]) test(calm ? 'with reduced motion the disc in the CD player stands still' : 'the disc in the CD player turns slowly in the hand, and only there', async ({ page }) => {
  if (calm) await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 800, height: 520 })
  await open(page, '/#figurines'); await page.waitForFunction(() => !window.__STAGE!.state().moving)
  const spun = async () => (await state(page)).spun
  expect(await spun()).toBeNull()
  await page.evaluate(() => window.__STAGE!.activate('figurine_player')); await expect.poll(spun).not.toBeNull()
  await page.waitForTimeout(700)
  const angle = (await state(page)).angle, one = (await spun())!, t = Date.now(); await page.waitForTimeout(1500); const two = (await spun())!, speed = (one - two) / (Date.now() - t) * 1000
  if (calm) expect(two).toBe(one); else { expect(speed).toBeGreaterThan(5); expect(speed).toBeLessThan(45) } // 30 degrees a second, less where frames are slow
  expect((await state(page)).angle, 'the figurine itself stands still').toBe(angle)
  await page.evaluate(() => window.__STAGE!.putBack()); await expect.poll(async () => (await state(page)).held).toBeNull(); expect(await spun()).toBeNull()
  await page.evaluate(() => window.__STAGE!.activate('figurine_bouncer')); await expect.poll(async () => (await state(page)).held).toBe('figurine_bouncer'); expect(await spun()).toBeNull()
})

test.describe('a figurine on a standing phone', () => {
  test.use({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true })

  for (const project of projects.filter(p => ['door', 'player', 'bouncer'].includes(p.toy))) test(`${project.name}: a drag turns it and never opens the text, a tap opens it, and it closes`, async ({ page }) => {
    await open(page, `/?still=1&hold=figurine_${project.toy}#figurines`)
    await expect(page.locator('.hud .word')).toHaveText(lines.turn)
    await expect(page.locator('.read')).toHaveCount(0)
    const read = (await page.getByRole('button', { name: 'Read' }).boundingBox())!; expect(read.width).toBeLessThanOrEqual(1) // for screen readers only
    const cdp = await page.context().newCDPSession(page), touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
    await touch('touchStart', 200, 450); for (let i = 1; i <= 6; i++) await touch('touchMove', 200 + i * 15, 450); await touch('touchEnd')
    expect((await state(page)).angle).toBeGreaterThan(25)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await touch('touchStart', 206, 450); await page.waitForTimeout(600); await touch('touchEnd') // still, but not short
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.touchscreen.tap(206, 450)
    const dialog = page.getByRole('dialog', { name: project.name })
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Close' }).click()
    await expect(dialog).toHaveCount(0); expect((await state(page)).held).toBe(`figurine_${project.toy}`)
    await page.getByRole('button', { name: 'Put back' }).click()
    await expect.poll(async () => (await state(page)).held).toBeNull()
    expect(await marks(page)).toMatchObject({ lines: 0, lit: null, glow: [] })
  })

  test('the line about tapping comes once on a device', async ({ page }) => {
    await open(page, '/?still=1&hold=figurine_door#figurines'); await expect(page.locator('.hud .word')).toHaveText(lines.turn)
    await page.reload(); await page.waitForFunction(() => window.__READY === true)
    expect((await state(page)).held).toBe('figurine_door'); await expect(page.locator('.hud .word')).toBeEmpty()
  })

  test('turned on its side the open text becomes the leaflet beside it, and back', async ({ page }) => {
    await open(page, '/?still=1&hold=figurine_door#figurines')
    await page.touchscreen.tap(206, 450); await expect(page.getByRole('dialog')).toBeVisible()
    await page.setViewportSize({ width: 915, height: 412 })
    await expect(page.getByRole('dialog')).toHaveCount(0); await expect(page.locator('aside.read')).toBeVisible()
    await page.setViewportSize({ width: 412, height: 915 }); await expect(page.locator('aside.read')).toHaveCount(0)
  })

  test('in the room, things fill at least 60% of the height at every resting place', async ({ page }) => {
    await open(page, '/?still=1#hub')
    for (const [slide, all] of ([[0, ['prop:frames', 'prop:bookcase']], [1, ['curtains', 'prop:radiator']], [2, ['prop:calendar', 'prop:desk']], [3, ['prop:figurine_bouncer', 'prop:tv_stand']]] as [number, string[]][])) {
      const part = await page.evaluate(([slide, all]) => {
        window.__STAGE!.look({ slide: slide as number })
        const b = (all as string[]).map(n => window.__STAGE!.outline(n)!)
        return (Math.min(innerHeight, Math.max(...b.map(b => b.y + b.height))) - Math.max(0, Math.min(...b.map(b => b.y)))) / innerHeight
      }, [slide, all] as const)
      console.log(`hub, resting place ${slide}: ${all.join(' to ')} fill ${Math.round(part * 100)}% of the height`)
      expect(part).toBeGreaterThanOrEqual(.6)
    }
  })
})

test('the site, its links and the CV have their own names', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle("Rustam Nurgushev | Rustam's Apartment")
  for (const [p, value] of [['og:title', "Rustam Nurgushev | Rustam's Apartment"], ['og:site_name', "Rustam's Apartment"]]) await expect(page.locator(`meta[property="${p}"]`)).toHaveAttribute('content', value)
  await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /^Rustam Charles Nurgushev, Full-Stack Software Engineer/)
  await expect(page.locator('.hud h1')).toHaveText('Rustam Charles Nurgushev, Full-Stack Software Engineer')
  await page.goto('/cv'); await expect(page).toHaveTitle('CV: Rustam Nurgushev, Full-Stack Software Engineer')
})

// ---------- the CV in the letter slot ----------
for (const [width, height] of [[1440, 900], [412, 915], [915, 412]]) test(`the CV at ${width}x${height}: comes out of the slot, turns, is read, and goes back`, async ({ page }) => {
  await page.setViewportSize({ width, height })
  await open(page, '/?still=1')
  const seen = (name: string) => page.evaluate(n => { const all: string[][] = []; const b = window.__STAGE!.outline('slot')!; for (let y = b.y; y < b.y + b.height * 2; y += 2) for (let x = b.x; x < b.x + b.width; x += 4) all.push(window.__STAGE!.under(x, y) ?? []); return all.some(a => a.includes(n)) }, name)
  expect(await seen('cv')).toBe(true)
  const p = await middle(page, 'cv'); await page.mouse.click(p.x, p.y)
  expect((await state(page)).held).toBe('cv')
  await expect(page).toHaveURL(/\/\?still=1$/) // it no longer leaves for /cv
  const b = (await held(page))!
  expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(width); expect(b.y + b.height).toBeLessThanOrEqual(height)
  expect(b.height / b.width).toBeGreaterThan(1.3); expect(b.height / b.width).toBeLessThan(1.5) // A4
  const c = { x: b.x + b.width / 2, y: b.y + b.height / 2 }
  await page.mouse.move(c.x, c.y); await page.mouse.down(); await page.mouse.move(c.x + 60, c.y, { steps: 5 }); await page.mouse.move(c.x + 100, c.y, { steps: 5 }); await page.mouse.up()
  expect((await state(page)).angle).toBeGreaterThan(20)
  await page.getByRole('button', { name: 'Read' }).click()
  const dialog = page.getByRole('dialog')
  for (const name of ['Experience', 'Projects', 'Skills']) await expect(dialog.getByRole('heading', { name, exact: true })).toBeAttached()
  await expect(dialog.getByRole('link', { name: 'Plain version' })).toHaveAttribute('href', '/cv'); await expect(dialog.getByRole('link', { name: 'Plain version' })).toBeInViewport()
  expect(await dialog.evaluate(d => [d.scrollWidth <= d.clientWidth, d.getBoundingClientRect().bottom <= innerHeight, new Set([...document.querySelectorAll('[id]')].map(e => e.id)).size === document.querySelectorAll('[id]').length])).toEqual([true, true, true])
  await page.screenshot({ path: `test-results/cv-read-${width}x${height}.png` })
  await dialog.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Put back' }).click()
  await expect.poll(async () => (await state(page)).held).toBeNull()
  expect(await seen('cv')).toBe(true)
})

// ---------- the way to the hand and back ----------
type Box = { x: number; y: number; width: number; height: number }
/** How far apart two boxes' edges are at most, in px. */
const apart = (a: Box, b: Box) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.x + a.width - b.x - b.width), Math.abs(a.y + a.height - b.y - b.height))
const HOLD: [view: string, ids: string[]][] = [['door', ['cv']], ['slot', ['cv']], ['cereal', ['cereal']], ['bookshelf', ['book_1', 'book_2', 'book_3', 'book_4']], ['figurines', projects.map(p => `figurine_${p.toy}`)]]
for (const [width, height] of [[1440, 900], [412, 915], [915, 412]]) for (const [view, ids] of HOLD) test(`${ids[0].replace(/_1$/, 's')} from ${view} at ${width}x${height}: the first and last moment of the way to the hand is exactly where it stands`, async ({ page }) => {
  await page.setViewportSize({ width, height })
  await open(page, view === 'slot' ? '/?still=1' : `/?still=1#${view}`)
  if (view === 'slot') await page.evaluate(() => { window.__STAGE!.activate('slot'); window.__STAGE!.look({}) })
  for (const id of ids) {
    const [there, start, hand] = await page.evaluate(async id => {
      const s = window.__STAGE!, spot = s.hotspots().find(h => h.id === id)!, there = s.outline(spot.meshes[0])!
      await s.hold(id, 0, 0); const hand = s.holding()!; s.carry(0); const start = s.holding()!; s.carry(1)
      s.putBack(); await new Promise(r => { const f = () => s.state().held ? requestAnimationFrame(f) : r(0); f() })
      return [there, start, hand]
    }, id)
    expect(apart(there, start), id).toBeLessThan(Math.max(2, there.height * .02))
    expect(hand.height, id).toBeGreaterThan(there.height)
  }
})

for (const [width, height] of [[1440, 900], [412, 915], [915, 412]]) for (const from of ['door', 'slot']) test(`the CV from ${from} at ${width}x${height}: one smooth way out of the slot and back, never twice, never nowhere, never on the floor`, async ({ page }) => {
  await page.setViewportSize({ width, height })
  await page.clock.install()
  await open(page, '/')
  await page.waitForFunction(() => window.__STAGE!.state().home, undefined, { timeout: 30_000 })
  await page.clock.pauseAt(await page.evaluate(() => Date.now()) + 500)
  if (from === 'slot') { await page.evaluate(() => window.__STAGE!.activate('slot')); await page.clock.runFor(1500) }
  await page.evaluate(() => {
    const w = window as unknown as { film: { box: Box | null; there: boolean }[] }; w.film = []
    const f = () => { w.film.push({ box: window.__STAGE!.holding(), there: window.__STAGE!.there('cv') }); requestAnimationFrame(f) }; f()
  })
  const film = () => page.evaluate(() => { const w = window as unknown as { film: { box: Box | null; there: boolean }[] }, all = w.film; w.film = []; return all })
  const slot = (await page.evaluate(() => window.__STAGE!.outline('cv')))!, mid = (b: Box) => b.y + b.height / 2
  const check = (all: { box: Box | null; there: boolean }[], first: number) => {
    for (const f of all) expect(!!f.box).toBe(!f.there) // in one place, always
    const way = all.flatMap(f => f.box ?? []), hand = way.at(first ? 0 : -1)!, low = Math.max(mid(slot), mid(hand))
    expect(way.length).toBeGreaterThan(20)
    expect(apart(way.at(first)!, slot)).toBeLessThan(height * .02)
    for (const [i, b] of way.entries()) {
      expect(mid(b)).toBeLessThan(low + height * (from === 'slot' ? .1 : .06)) // it slides out and down a little, more so close up, and no further
      if (i) expect(Math.abs(mid(b) - mid(way[i - 1]))).toBeLessThan(height * .06) // no jumps
    }
  }
  await page.evaluate(() => window.__STAGE!.activate('cv')); await page.clock.runFor(1200)
  expect((await state(page)).held).toBe('cv')
  check(await film(), 0)
  await page.evaluate(() => window.__STAGE!.putBack()); await page.clock.runFor(1200)
  expect((await state(page)).held).toBeNull()
  check(await film(), -1)
})
