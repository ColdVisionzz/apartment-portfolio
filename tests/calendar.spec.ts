import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import type { Activity } from '../server/days'
import type {} from '../src/engine/stage'

const open = async (page: Page, url: string) => { await page.goto(url); await page.waitForFunction(() => window.__READY === true) }
const state = (page: Page) => page.evaluate(() => window.__STAGE!.state())
const sheet = (page: Page) => page.locator('.hud .sheet'), spot = (page: Page, name: string) => page.locator('.hud .spots').getByRole('button', { name, exact: true })
const button = (page: Page, name: string) => page.locator('.hud .leaf').getByRole('button', { name, exact: true })
/** Every day of the months asked for, up to `today`. */
const days = (today: string, first: string, total: (date: string) => number): Activity => {
  const all = []
  for (let t = Date.parse(first); t <= Date.parse(today); t += 86_400_000) { const date = new Date(t).toISOString().slice(0, 10); all.push({ date, total: total(date) }) }
  return { today, days: all, state: 'live' }
}
const answer = (page: Page, a: () => Activity | null) => page.route('**/api/activity', r => { const now = a(); return now ? r.fulfill({ json: now }) : r.fulfill({ status: 503, body: '' }) })
/** The painted sheet as one number, to tell two apart. */
const paper = (page: Page) => page.evaluate(() => { const c = window.__STAGE!.leaf.picture(), d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 4) h = (h * 31 + (d[i] << 16 | d[i + 1] << 8 | d[i + 2])) | 0; return h })
/** Dots of blue ink in a part of the sheet, in its own 512 x 768 units. */
const ink = (page: Page, x: number, y: number, w: number, h: number) => page.evaluate(([x, y, w, h]) => {
  const d = window.__STAGE!.leaf.picture().getContext('2d')!.getImageData(x * 2, y * 2, w * 2, h * 2).data
  let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > d[i] + 40) n++
  return n
}, [x, y, w, h])

test('the month in Stockholm with its numbers, the total and today, in words and in ink', async ({ page }) => {
  await answer(page, () => days('2026-12-23', '2026-11-01', d => (d.startsWith('2026-12') ? Number(d.slice(8)) % 5 : 1)))
  await open(page, '/?still=1#calendar')
  await expect(sheet(page).locator('h2')).toHaveText('December 2026')
  await expect(sheet(page)).toContainText('Today is 23 December.'); await expect(sheet(page)).toContainText('46 contributions.')
  const list = await sheet(page).locator('li').allTextContents()
  expect(list.length).toBe(19); expect(list[0]).toBe('1 December: 1'); expect(list.at(-1)).toBe('23 December: 3') // days with none are left out
  // December 2026 starts on a Tuesday: the 23rd is a Wednesday in the fourth of five weeks. The 24th is still to come.
  const cell = (d: number) => [20 + (d % 7) * 472 / 7, 340 + Math.floor(d / 7) * 64.4, 472 / 7, 64.4] as const
  expect(await ink(page, ...cell(23))).toBeGreaterThan(2 * await ink(page, ...cell(16))) // the ring round today
  expect(await ink(page, ...cell(22))).toBeGreaterThan(50); expect(await ink(page, ...cell(31))).toBe(0)
  expect(await ink(page, 20, 666, 300, 56)).toBeGreaterThan(300)
})

test('busy days get more ink, and the hand is the same every time', async ({ page }) => {
  await answer(page, () => days('2026-12-23', '2026-11-01', d => (d === '2026-12-08' ? 11 : 1)))
  await open(page, '/?still=1#calendar')
  const first = await paper(page), cell = (d: number) => ink(page, 20 + (d % 7) * 472 / 7, 340 + Math.floor(d / 7) * 64.4, 472 / 7, 64)
  expect(await cell(8)).toBeGreaterThan(2.6 * await cell(9)) // twice for the second 1, and more for the heavier hand
  await page.reload(); await page.waitForFunction(() => window.__READY === true)
  expect(await paper(page)).toBe(first)
})

test('one contribution is one contribution, and a month without any says 0', async ({ page }) => {
  await answer(page, () => days('2026-12-01', '2026-11-01', d => (d === '2026-11-30' ? 1 : 0)))
  await open(page, '/?still=1#calendar')
  await expect(sheet(page)).toContainText('0 contributions.'); await expect(sheet(page).locator('li')).toHaveCount(0)
  await page.keyboard.press('ArrowLeft')
  await expect(sheet(page)).toContainText('1 contribution.'); await expect(sheet(page).locator('li')).toHaveText(['30 November: 1'])
})

test('the page turns by mouse, by button and by every key, and back', async ({ page }) => {
  await answer(page, () => days('2027-01-02', '2026-12-01', () => 2)) // across a new year
  await open(page, '/?still=1#calendar')
  const month = (m: string) => expect(sheet(page).locator('h2')).toHaveText(m), now = await paper(page)
  await month('January 2027'); await expect(sheet(page)).toContainText('4 contributions.')
  await page.mouse.move(720, 400); await expect(page.locator('.hud .word')).toBeEmpty() // the button already says it
  await page.mouse.click(720, 400); await month('December 2026'); await expect(sheet(page)).toContainText('62 contributions.')
  await expect(sheet(page)).not.toContainText('Today'); await expect(spot(page, 'Turn back')).toHaveCount(1)
  expect(await paper(page)).not.toBe(now)
  await page.mouse.click(720, 400); await month('January 2027')
  await page.mouse.move(5, 500)
  await button(page, 'Previous month').click(); await month('December 2026')
  await button(page, 'This month').click(); await month('January 2027')
  await spot(page, 'Turn the page').focus(); await page.keyboard.press('Enter'); await month('December 2026')
  await expect(spot(page, 'Turn back')).toBeFocused(); await page.keyboard.press('Space'); await month('January 2027')
  await button(page, 'Previous month').focus(); await page.keyboard.press('Enter'); await month('December 2026')
  await page.keyboard.press('ArrowLeft'); await month('December 2026') // nothing further back
  await page.keyboard.press('ArrowRight'); await month('January 2027')
  expect(await paper(page)).toBe(now)
  await page.keyboard.press('Escape')
  await expect.poll(async () => (await state(page)).view).toBe('hub')
  await expect(sheet(page)).toBeEmpty(); await expect(page.locator('.hud .leaf')).toBeHidden()
})

test('with motion the page really turns, also when nobody waits for it', async ({ page }) => {
  await answer(page, () => days('2026-12-23', '2026-11-01', () => 3))
  await page.setViewportSize({ width: 800, height: 520 })
  await open(page, '/#calendar')
  await expect(sheet(page).locator('h2')).toHaveText('December 2026'); await expect(sheet(page)).toContainText('69 contributions')
  await page.mouse.move(2, 300)
  const turning = () => page.evaluate(() => window.__STAGE!.leaf.turning()), now = await paper(page)
  await button(page, 'Previous month').click(); expect(await turning()).toBe(true)
  await expect.poll(turning).toBe(false)
  const before = await paper(page); expect(before).not.toBe(now)
  await page.evaluate(() => { const b = document.querySelector<HTMLElement>('.hud .leaf button')!; b.click(); b.click(); b.click() }) // back, away, back
  await expect.poll(turning).toBe(false)
  await expect(sheet(page).locator('h2')).toHaveText('December 2026'); expect(await paper(page)).toBe(now)
})

test.describe('phone', () => {
  test.use({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true })
  test('a tap in the room goes to it, a tap on the sheet or the button turns it', async ({ page }) => {
    await open(page, '/?still=1#hub')
    const b = (await page.evaluate(() => window.__STAGE!.box('calendar')))!
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)
    await expect.poll(async () => (await state(page)).view).toBe('calendar')
    await expect(sheet(page).locator('h2')).toHaveText('December 2026')
    await page.touchscreen.tap(206, 450); await expect(sheet(page).locator('h2')).toHaveText('November 2026')
    await button(page, 'This month').tap(); await expect(sheet(page).locator('h2')).toHaveText('December 2026')
  })
})

test('without numbers it is an ordinary calendar for the right month', async ({ page }) => {
  await answer(page, () => ({ today: '2027-02-10', days: [], state: 'none' }))
  await open(page, '/?still=1#calendar')
  await expect(sheet(page)).toHaveText(/^February 2027\s*Today is 10 February\.$/)
  expect(await ink(page, 20, 666, 472, 56)).toBe(0) // no total
  expect(await ink(page, 20, 340, 472, 60)).toBe(0) // the first week is bare
  await page.keyboard.press('ArrowLeft'); await expect(sheet(page)).toHaveText('January 2027')
  expect(await ink(page, 0, 240, 512, 528)).toBe(0)
})

test('a server that fails gives no numbers, and is no error', async ({ page }) => {
  const wrong: string[] = []; page.on('pageerror', e => wrong.push(e.message))
  await page.clock.install({ time: new Date('2026-12-31T22:58:00Z') }) // still December in Stockholm
  await answer(page, () => null)
  await open(page, '/#calendar')
  await expect(sheet(page)).toHaveText(/^December 2026\s*Today is 31 December\.$/)
  expect(wrong).toEqual([])
})

test('the room never waits for the numbers', async ({ page }) => {
  let go!: () => void
  await page.route('**/api/activity', async r => { await new Promise<void>(ok => { go = ok }); await r.fulfill({ json: days('2026-12-23', '2026-11-01', () => 2) }) })
  await open(page, '/#calendar')
  await expect(sheet(page).locator('h2')).toHaveCount(1); await expect(sheet(page)).not.toContainText('contribution')
  await expect.poll(() => !!go).toBe(true); go()
  await expect(sheet(page)).toContainText('46 contributions.')
})

test('asked again after an hour, and at midnight in Stockholm the page is another', async ({ page }) => {
  let asked = 0
  await page.clock.install({ time: new Date('2026-12-31T21:30:00Z') })
  await answer(page, () => { asked++; return asked < 3 ? days('2026-12-31', '2026-11-01', () => asked) : days('2027-01-01', '2026-12-01', () => 5) })
  await open(page, '/#calendar')
  await expect(sheet(page)).toContainText('31 contributions.'); expect(asked).toBe(1)
  await page.clock.runFor('50:00'); expect(asked).toBe(1)
  await page.clock.runFor('11:00'); await expect(sheet(page)).toContainText('62 contributions.'); expect(asked).toBe(2)
  await page.clock.runFor('30:00') // 23:01 UTC: a new year here
  await expect(sheet(page).locator('h2')).toHaveText('January 2027'); await expect(sheet(page)).toContainText('5 contributions.'); expect(asked).toBe(3)
})

for (const [width, height] of [[1440, 900], [412, 915], [915, 412]]) test(`at ${width}x${height} it hangs in plain sight in the room, and close up its days fill the picture`, async ({ page }) => {
  await page.setViewportSize({ width, height })
  await open(page, '/?still=1#hub')
  const b = (await page.evaluate(() => window.__STAGE!.outline('prop:calendar')))!
  expect(b.x).toBeGreaterThan(0); expect(b.x + b.width).toBeLessThan(width); expect(b.width).toBeGreaterThan(30); expect(b.y).toBeGreaterThan(0)
  // Nothing hangs over it: every point of it is itself.
  const seen = await page.evaluate(b => [.1, .5, .9].flatMap(u => [.05, .5, .85].map(v => window.__STAGE!.under(b.x + b.width * u, b.y + b.height * v)?.includes('prop:calendar'))), b)
  expect(seen).toEqual(Array(9).fill(true))
  await page.evaluate(() => { location.hash = '#calendar' }); await page.waitForFunction(() => window.__READY && window.__STAGE!.state().view === 'calendar')
  const s = (await page.evaluate(() => window.__STAGE!.outline('prop:calendar')))!
  expect(s.x).toBeGreaterThanOrEqual(0); expect(s.x + s.width).toBeLessThanOrEqual(width); expect(s.y + s.height).toBeLessThan(height)
  expect(s.width / 512 * 20).toBeGreaterThan(13) // the small printed dates, in CSS px
  const at = (await button(page, 'Previous month').boundingBox())!
  expect(Math.min(at.width, at.height)).toBeGreaterThanOrEqual(44)
  expect(at.y >= s.y + s.height - 6 || at.x >= s.x + s.width).toBe(true) // the button never lies over the sheet
})

test('it is nowhere in the picture of the cereal box', async ({ page }) => {
  for (const [width, height] of [[1440, 900], [412, 915], [915, 412]]) {
    await page.setViewportSize({ width, height }); await open(page, `/?still=1&${width}#cereal`)
    for (const part of ['prop:calendar', 'under:calendar']) { // its shadow too
      const b = (await page.evaluate(part => window.__STAGE!.outline(part), part))!
      expect(b.y + b.height, `${part} ${width}x${height}`).toBeLessThan(0)
    }
  }
})

test('no account name, token or GitHub address reaches the browser: not in the page, any answer or the built files', async ({ page }) => {
  test.setTimeout(90_000)
  const secret = /made-up-|GITHUB_|api\.github\.com|contributionsCollection/, waits: Promise<void>[] = [], found: string[] = []
  let answers = 0
  page.on('response', r => { waits.push(r.body().then(b => { answers++; if (secret.test(b.toString('latin1') + JSON.stringify(r.headers()))) found.push(r.url()) }, () => {})) })
  await open(page, '/?still=1#calendar')
  await expect(sheet(page)).toContainText('contributions.') // the invented ones, from the server's own pretend GitHub
  await page.keyboard.press('ArrowLeft')
  await Promise.all(waits)
  expect(answers).toBeGreaterThan(20); expect(found).toEqual([])
  expect(await page.content()).not.toMatch(secret)
  const files = (dir: string): string[] => readdirSync(dir).flatMap(f => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]))
  for (const f of files('dist').filter(f => /\.(js|css|html|json|map)$/.test(f))) expect(readFileSync(f, 'utf8'), f).not.toMatch(secret)
})
