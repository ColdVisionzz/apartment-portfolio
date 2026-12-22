import { expect, test, type Page } from '@playwright/test'
import { cereal, names } from '../src/content/content'

const open = async (page: Page, url: string) => {
  await page.goto(url)
  await page.waitForFunction(() => (window as { __READY?: boolean }).__READY === true)
}
const word = (page: Page) => page.locator('.hud .word')
/** Every word a sighted visitor sees, in page order. Hotspot buttons are transparent, so they don't count. */
const visibleWords = (page: Page) => page.locator('body').evaluate(body => {
  const out: string[] = [], walk = document.createTreeWalker(body, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) {
    const el = walk.currentNode.parentElement!, text = walk.currentNode.textContent!.trim()
    if (text && !el.closest('.vh,script,style,noscript') && el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) out.push(text)
  }
  return out
})

for (const [width, height] of [[1440, 900], [412, 915]]) {
  test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height } })

    test('nothing shouts: the only words are the allowed ones', async ({ page }) => {
      await open(page, '/?still=1')
      expect(await visibleWords(page)).toEqual(['Plain version'])
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rustam Charles Nurgushev, Full-Stack Software Engineer')
      await open(page, '/?still=1&hold=cereal#cereal')
      expect((await visibleWords(page)).filter(w => w !== 'Plain version')).toEqual(['Turn left', 'Turn right', 'Read', 'Put back'])
    })

    test('every control is at least 44 px, on screen and clear of the others', async ({ page }) => {
      await open(page, '/?still=1&hold=cereal#cereal')
      const boxes = await Promise.all((await page.locator('.hud .control:visible').all()).map(async c => (await c.boundingBox())!))
      expect(boxes.length).toBe(5)
      boxes.forEach((a, i) => {
        expect(Math.min(a.width, a.height)).toBeGreaterThanOrEqual(44)
        expect(a.x).toBeGreaterThanOrEqual(0); expect(a.x + a.width).toBeLessThanOrEqual(width); expect(a.y + a.height).toBeLessThanOrEqual(height)
        for (const b of boxes.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true)
      })
    })

    test('Read has all six steps and the story, scrolls inside, and closes back to holding', async ({ page }) => {
      await open(page, '/?still=1&hold=cereal#cereal')
      await page.getByRole('button', { name: 'Read' }).click()
      const dialog = page.getByRole('dialog', { name: cereal.title })
      await expect(dialog).toBeVisible()
      for (const { title, text } of [...cereal.steps, cereal.story, ...cereal.side]) {
        await expect(dialog.getByText(title, { exact: true })).toBeAttached()
        await dialog.getByText(text, { exact: true }).scrollIntoViewIfNeeded()
        await expect(dialog.getByText(text, { exact: true })).toBeInViewport()
      }
      expect(cereal.steps).toHaveLength(6)
      expect(await dialog.evaluate(d => d.scrollWidth <= d.clientWidth && d.getBoundingClientRect().bottom <= innerHeight)).toBe(true)
      await dialog.getByRole('button', { name: 'Close' }).click()
      await expect(dialog).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Put back' })).toBeVisible()
    })
  })
}

test('door by keyboard: each thing shows its name on focus, then Plain version', async ({ page }) => {
  await open(page, '/?still=1')
  const count = await page.locator('.hud .spot').count()
  expect(count).toBeGreaterThan(1)
  const seen: string[] = []
  for (let i = 0; i < count; i++) {
    await page.keyboard.press('Tab')
    const label = await page.evaluate(() => document.activeElement!.getAttribute('aria-label'))
    await expect(word(page)).toHaveText(label!)
    seen.push(label!)
  }
  expect(seen).toContain(names.cv)
  expect(seen).toContain(names.handle)
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Plain version' })).toBeFocused()
  await expect(word(page)).toBeEmpty()
})

test('the handle answers in one line, then goes quiet', async ({ page }) => {
  await open(page, '/?still=1')
  await page.getByRole('button', { name: names.handle }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).not.toBeEmpty()
  await expect(word(page)).not.toHaveText(names.handle)
  await expect(word(page)).toHaveText(names.handle, { timeout: 7000 })
})

test('box by keyboard: pick up, read, close, put back, leave', async ({ page }) => {
  await open(page, '/?still=1#cereal')
  const box = page.getByRole('button', { name: names.cereal, exact: true })
  await box.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Read' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Put back' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(box).toBeFocused()
  await expect(word(page)).toHaveText(names.cereal)
  await page.keyboard.press('Escape')
  await expect(page).not.toHaveURL(/#cereal/)
})

test('arrow keys turn the held box', async ({ page }) => {
  await open(page, '/?still=1&hold=cereal#cereal')
  const before = await page.locator('canvas').first().screenshot()
  await page.keyboard.down('ArrowRight')
  await page.waitForTimeout(500)
  await page.keyboard.up('ArrowRight')
  await expect.poll(async () => (await page.locator('canvas').first().screenshot()).equals(before)).toBe(false)
})

test('Plain version and the paper in the slot both lead to the CV', async ({ page }) => {
  await open(page, '/?still=1')
  await expect(page.getByRole('link', { name: names.cv, exact: true })).toHaveAttribute('href', '/cv')
  await page.getByRole('link', { name: 'Plain version' }).click()
  await expect(page.getByRole('heading', { name: 'Experience' })).toBeVisible()
})

test('a mouse pick-up shows no focus line, Tab does', async ({ page }) => {
  const line = () => page.locator('.hud .control:visible').evaluateAll(all => all.filter(c => getComputedStyle(c, '::after').content !== 'none' || getComputedStyle(c).outlineStyle !== 'none').length)
  await open(page, '/?still=1&hold=cereal#cereal')
  expect(await line()).toBe(0)
  await page.getByRole('button', { name: 'Put back' }).click()
  const box = (await page.getByRole('button', { name: names.cereal, exact: true }).boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.getByRole('button', { name: 'Read' })).toBeVisible()
  expect(await line()).toBe(0)
  await page.keyboard.press('Tab')
  expect(await line()).toBe(1)
})
