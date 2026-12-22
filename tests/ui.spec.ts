import { expect, test, type Page } from '@playwright/test'
import { build, type Rollup } from 'vite'
import { cereal, names } from '../src/content/content'
import type { Hotspot, MountHud, Stage, ViewId } from '../src/types'

// Copied from CONTENT.md, not imported, so a change in content.ts can't go unnoticed.
const STEPS = `
1. **Choose your quest.** You own the scope, the trade-offs and the final call. Agents bring findings and a recommendation. You approve, change or reject it.
2. **Scout before you build.** Send agents through the ticket, the codebase and past decisions. Question their plan until only the smallest change that solves the problem survives.
3. **Split the party.** One agent plans, one builds, one reviews. Each gets its own session and isolated branch, with a written handover so nothing is lost on the way.
4. **Take small steps.** Commit locally, one checked step at a time. Nothing is pushed without your permission. In dangerous territory, write the failing tests first and have a second agent check every step.
5. **Summon a stranger.** A fresh agent that never saw the code being written tries to break it. For critical changes, demand proof: run old and new code on the same inputs and compare.
6. **Return to the village.** Teammates review the pull request before it merges. Record the decisions and lessons in your knowledge base, so the next party starts wiser.
`.trim().split('\n').map(l => l.match(/^\d\. \*\*(.+)\*\* (.+)$/)!.slice(1))
const STORY = [
  'The Curse of Next Friday',
  'A model was told that "next Friday" means the Friday of the following week. It kept choosing this Friday anyway. A short-notice check in the code flagged the draft for a human. Moral: don\'t argue with a model. Write a check.',
  '(From the Inbox to Draft test set.)',
]
const straight = (s: string) => s.replace(/[“”]/g, '"').replace(/’/g, "'")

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
      expect(await dialog.locator('ol > li').evaluateAll(all => all.map(li => [...li.children].map(c => (c as HTMLElement).innerText)))).toEqual(STEPS)
      expect((await dialog.locator('.story > *').allInnerTexts()).map(straight)).toEqual(STORY)
      // In full on screen: every paragraph can be scrolled completely into view and none is cut off.
      for (const p of await dialog.locator('ol :is(h3,p), .story > *').all()) {
        await p.scrollIntoViewIfNeeded()
        await expect(p).toBeInViewport({ ratio: .99 }) // scrolling stops on whole pixels
        expect(await p.evaluate(e => e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth + 1)).toBe(true)
      }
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

test('hub by keyboard: into the box and back lands on the box again', async ({ page }) => {
  await open(page, '/?still=1#hub')
  const box = page.getByRole('button', { name: names.cereal, exact: true })
  await box.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#cereal$/)
  await expect(page.locator('.hud .spot')).toHaveCount(1)
  await expect(box).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('.hud .spot')).not.toHaveCount(1)
  await expect(box).toBeFocused()
  await expect(word(page)).toHaveText(names.cereal)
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

// ---------- the HUD alone, against a stage that only writes down what it is asked ----------
type Fake = { log: string[]; hud: ReturnType<MountHud>; go(id: ViewId, close?: boolean): void }
declare const Hud: { mountHud: MountHud }
declare global { interface Window { FAKE: Fake } }

test.describe('HUD on its own', () => {
  let js = '', css = ''
  test.beforeAll(async () => {
    const [{ output }] = await build({ configFile: false, publicDir: false, logLevel: 'error', build: { write: false, lib: { entry: 'src/ui/hud.ts', formats: ['iife'], name: 'Hud' } } }) as Rollup.RollupOutput[]
    for (const o of output) if (o.type === 'chunk') js += o.code; else css += o.source
  })
  test.beforeEach(async ({ page }) => {
    await page.setContent('<!doctype html><body></body>')
    await page.addStyleTag({ content: css })
    await page.addScriptTag({ content: js })
    await page.evaluate(() => {
      const spot = (id: string): Hotspot => ({ id, name: id, meshes: [] })
      const all: Record<string, string[]> = { door: ['cv', 'slot', 'handle'], 'door close': ['cv'], hub: ['pc', 'cereal', 'tv'], cereal: ['cereal'], window: [] }
      let spots: Hotspot[] = []
      const log: string[] = [], call = (name: string) => (...a: unknown[]) => { log.push([name, ...a].join(' ')) }
      const stage: Stage = {
        hotspots: () => spots, box: () => ({ x: 10, y: 10, width: 50, height: 50 }),
        highlight: id => hud.highlight(spots.find(s => s.id === id) ?? null),
        activate: call('activate'), turn: call('turn'), resetTurn: call('reset'), putBack: call('putBack'), back: call('back'),
        skip: () => { log.push('skip'); hud.intro(false); window.FAKE.go('hub') },
      }
      const hud = Hud.mountHud(document.body, stage)
      window.FAKE = { log, hud, go(id, close = false) { spots = all[close ? `${id} close` : id].map(spot); hud.view(id, close || id !== 'door') } }
      window.FAKE.go('door')
    })
  })
  const log = (page: Page) => page.evaluate(() => window.FAKE.log)
  const focus = (page: Page) => page.evaluate(() => document.activeElement!.getAttribute('aria-label') ?? document.activeElement!.textContent!.trim())
  const go = (page: Page, id: ViewId, close?: boolean) => page.evaluate(([i, c]) => window.FAKE.go(i as ViewId, c as boolean), [id, close] as const)

  test('the intro hides every control from sight and focus, then brings them back', async ({ page }) => {
    await page.evaluate(() => { window.FAKE.hud.say('A line.'); window.FAKE.hud.intro(true) })
    expect(await visibleWords(page)).toEqual([])
    expect(await page.locator('.hud :is(a,button)').evaluateAll(all => all.filter(e => e.checkVisibility()).length)).toBe(0)
    await page.evaluate(() => { window.FAKE.go('hub'); window.FAKE.hud.intro(false) })
    expect(await visibleWords(page)).toEqual(['Back', 'Plain version'])
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true) // nobody touched the keyboard
  })

  for (const key of ['Enter', 'Space', 'Escape', 'Tab', 'x']) test(`${key} skips the intro once and does nothing else, even held down`, async ({ page }) => {
    await page.locator('.spot[aria-label=handle]').focus()
    await page.keyboard.down('Enter')
    await page.evaluate(() => window.FAKE.hud.intro(true))
    await page.keyboard.down('Enter') // the press that opened the door repeats
    expect(await log(page)).toEqual(['activate handle'])
    await page.keyboard.up('Enter')
    for (let i = 0; i < 4; i++) await page.keyboard.down(key)
    await page.keyboard.up(key)
    expect(await log(page)).toEqual(['activate handle', 'skip'])
    expect(await focus(page)).toBe('pc')
    await page.keyboard.press('Enter') // a fresh press works again
    expect(await log(page)).toEqual(['activate handle', 'skip', 'activate pc'])
  })

  test('keyboard focus follows from place to place', async ({ page }) => {
    await page.locator('.spot[aria-label=slot]').focus()
    await page.keyboard.press('Enter')
    await go(page, 'door', true)
    expect(await focus(page)).toBe('cv')
    await go(page, 'door')
    expect(await focus(page)).toBe('slot')
    await go(page, 'hub')
    expect(await focus(page)).toBe('pc')
    await go(page, 'cereal')
    expect(await focus(page)).toBe('cereal')
    await go(page, 'hub')
    expect(await focus(page)).toBe('cereal')
    await expect(word(page)).toHaveText('cereal')
    await go(page, 'window') // nothing to click there
    expect(await focus(page)).toBe('Back')
    await go(page, 'hub')
    expect(await focus(page)).toBe('cereal')
  })

  test('a mouse gets no focus and no lit object from a view change', async ({ page }) => {
    await page.locator('.spot[aria-label=slot]').focus()
    await page.keyboard.press('Shift')
    await page.mouse.click(400, 300)
    await go(page, 'hub')
    await go(page, 'cereal')
    await page.getByRole('button', { name: 'Back' }).click()
    await go(page, 'hub')
    await expect(page.locator('.spot:focus')).toHaveCount(0)
    await expect(word(page)).toBeEmpty()
    expect(await page.locator('.hud .control').evaluateAll(all => all.filter(c => getComputedStyle(c, '::after').content !== 'none').length)).toBe(0)
  })

  test('a dry line shows over the name, then goes quiet', async ({ page }) => {
    await page.locator('.spot[aria-label=handle]').focus()
    await page.evaluate(() => window.FAKE.hud.say('It turns.'))
    await expect(page.getByRole('status')).toHaveText('It turns.')
    await expect(word(page)).toHaveText('It turns.')
    await expect(word(page)).toHaveText('handle', { timeout: 7000 })
  })

  test('letting go closes the open text too', async ({ page }) => {
    await go(page, 'cereal')
    await page.evaluate(() => window.FAKE.hud.held({ id: 'cereal', name: 'cereal', meshes: [] }))
    await page.getByRole('button', { name: 'Read' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.evaluate(() => { window.FAKE.hud.held(null); window.FAKE.go('hub') })
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})
