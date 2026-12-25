import { expect, test, type Page } from '@playwright/test'
import { build, type Rollup } from 'vite'
import { readFileSync } from 'node:fs'
import { cereal, diplomas, label, names, projects } from '../src/content/content'
import { jobs } from '../src/content/jobs'
import type { Hotspot, MountHud, ScreenPicture, Stage, ViewId } from '../src/types'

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
      expect(await visibleWords(page)).toEqual(['Plain version', 'Sound on'])
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rustam Charles Nurgushev, Full-Stack Software Engineer')
      await open(page, '/?still=1&hold=cereal#cereal')
      expect((await visibleWords(page)).filter(w => w !== 'Plain version' && w !== 'Sound on')).toEqual(['Turn left', 'Turn right', 'Read', 'Put back'])
    })

    test('every control is at least 44 px, on screen and clear of the others', async ({ page }) => {
      await open(page, '/?still=1&hold=cereal#cereal')
      const boxes = await Promise.all((await page.locator('.hud .control:visible').all()).map(async c => (await c.boundingBox())!))
      expect(boxes.length).toBe(6)
      boxes.forEach((a, i) => {
        expect(Math.min(a.width, a.height)).toBeGreaterThanOrEqual(44)
        expect(a.x).toBeGreaterThanOrEqual(0); expect(a.x + a.width).toBeLessThanOrEqual(width); expect(a.y + a.height).toBeLessThanOrEqual(height)
        for (const b of boxes.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true)
      })
    })

    test('the computer in the room can be read, and goes dark for the visitor who leaves', async ({ page }) => {
      await open(page, '/?still=1#pc')
      const text = page.getByRole('region', { name: 'greeting.txt' })
      await expect(text).toBeVisible()
      expect(await text.locator('p').first().evaluate(p => parseFloat(getComputedStyle(p).fontSize) * p.getBoundingClientRect().width / (p as HTMLElement).offsetWidth)).toBeGreaterThanOrEqual(width > 500 ? 17 : 14)
      await expect(text.locator('.cursor')).toBeInViewport({ ratio: .9 }) // without scrolling, however long the text
      const b = (await page.locator('.desk').boundingBox())!
      expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(width)
      await page.locator('.desk [data-open=cv]:visible').first().click({ trial: true }) // nothing lies over it
      await page.getByRole('button', { name: 'Back' }).click()
      await expect(text).toBeHidden()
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
    const said = await page.evaluate(() => document.activeElement!.getAttribute('aria-label'))
    await expect(word(page)).toHaveText(said!)
    seen.push(said!)
  }
  expect(seen).toContain(label('cv'))
  expect(seen).toContain(label('handle'))
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Plain version' })).toBeFocused()
  await expect(word(page)).toBeEmpty()
})

test('box by keyboard: pick up, read, close, put back, leave', async ({ page }) => {
  await open(page, '/?still=1#cereal')
  const box = page.getByRole('button', { name: label('cereal'), exact: true })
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
  await expect(word(page)).toHaveText(label('cereal'))
  await page.keyboard.press('Escape')
  await expect(page).not.toHaveURL(/#cereal/)
})

test('hub by keyboard: into the box and back lands on the box again', async ({ page }) => {
  await open(page, '/?still=1#hub')
  const box = page.getByRole('button', { name: label('cereal'), exact: true })
  await box.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#cereal$/)
  const view = () => page.evaluate(() => window.__STAGE!.state().view)
  await expect.poll(view).toBe('cereal')
  await expect(box).toBeFocused()
  await page.keyboard.press('Escape')
  await expect.poll(view).toBe('hub')
  await expect(box).toBeFocused()
  await expect(word(page)).toHaveText(label('cereal'))
})

test('arrow keys turn the held box', async ({ page }) => {
  await open(page, '/?still=1&hold=cereal#cereal')
  const before = await page.locator('canvas').first().screenshot()
  await page.keyboard.down('ArrowRight')
  await page.waitForTimeout(500)
  await page.keyboard.up('ArrowRight')
  await expect.poll(async () => (await page.locator('canvas').first().screenshot()).equals(before)).toBe(false)
})

test('Plain version and the newspaper ad both lead to the CV', async ({ page }) => {
  await open(page, '/?still=1')
  await expect(page.getByRole('link', { name: label('ad'), exact: true })).toHaveAttribute('href', '/cv')
  await page.getByRole('link', { name: 'Plain version' }).click()
  await expect(page.getByRole('heading', { name: 'Experience' })).toBeVisible()
})

test('a mouse pick-up shows no focus line, Tab does', async ({ page }) => {
  const line = () => page.locator('.hud .control:visible').evaluateAll(all => all.filter(c => getComputedStyle(c, '::after').content !== 'none' || getComputedStyle(c).outlineStyle !== 'none').length)
  await open(page, '/?still=1&hold=cereal#cereal')
  expect(await line()).toBe(0)
  await page.getByRole('button', { name: 'Put back' }).click()
  const box = (await page.getByRole('button', { name: label('cereal'), exact: true }).boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.getByRole('button', { name: 'Read' })).toBeVisible()
  expect(await line()).toBe(0)
  await page.keyboard.press('Tab')
  expect(await line()).toBe(1)
})

// ---------- the HUD alone, against a stage that only writes down what it is asked ----------
type Fake = { log: string[]; hud: ReturnType<MountHud>; go(id: ViewId, close?: boolean): void }
declare const Hud: { mountHud: MountHud }
declare global { interface Window { FAKE: Fake; FAKE_SCREEN?: ScreenPicture } }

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
      const glass = innerWidth < innerHeight ? [[8, 180], [404, 180], [400, 476], [12, 476]] : [[332, 98], [1108, 98], [1086, 660], [352, 660]]
      const all: Record<string, string[]> = { door: ['cv', 'slot', 'handle'], 'door close': ['cv'], hub: ['pc', 'cereal', 'tv'], cereal: ['cereal'], window: [], pc: [], bookshelf: ['book_1'], figurines: ['figurine_door', 'figurine_player'], diplomas: ['frame_1', 'frame_2', 'frame_3'], 'diplomas close': [] }
      let spots: Hotspot[] = []
      const log: string[] = [], call = (name: string) => (...a: unknown[]) => { log.push([name, ...a].join(' ')) }
      const stage: Stage = {
        hotspots: () => spots, box: () => ({ x: 10, y: 10, width: 50, height: 50 }),
        highlight: id => hud.highlight(spots.find(s => s.id === id) ?? null),
        activate: call('activate'), turn: call('turn'), resetTurn: call('reset'), putBack: call('putBack'), back: call('back'), step: call('step'), corners: () => glass as [number, number][], picture: p => { window.FAKE_SCREEN = p }, page() {}, sound: { on: true, play() {}, set(on: boolean) { (this as { on: boolean }).on = on } },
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

  test('the intro hides every control but the sound switch from sight and focus, then brings them back', async ({ page }) => {
    await page.evaluate(() => { window.FAKE.hud.say('A line.'); window.FAKE.hud.intro(true) })
    expect(await visibleWords(page)).toEqual(['Sound on'])
    expect(await page.locator('.hud :is(a,button)').evaluateAll(all => all.filter(e => e.checkVisibility()).length)).toBe(1)
    await page.evaluate(() => { window.FAKE.go('hub'); window.FAKE.hud.intro(false) })
    expect(await visibleWords(page)).toEqual(['Back', 'Plain version', 'Sound on'])
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true) // nobody touched the keyboard
  })

  for (const key of ['Enter', 'Space', 'Escape', 'x']) test(`${key} skips the intro once and does nothing else, even held down`, async ({ page }) => {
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

  test('Tab reaches the sound switch during the intro without ending it', async ({ page }) => {
    await page.evaluate(() => window.FAKE.hud.intro(true))
    await page.keyboard.press('Tab')
    expect(await focus(page)).toBe('Sound on')
    await page.keyboard.press('Enter')
    expect(await focus(page)).toBe('Sound off')
    expect(await log(page)).toEqual([])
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

  const greeting = readFileSync('src/content/greeting.txt', 'utf8').trim()
  for (const [width, height, least] of [[1440, 900, 17], [412, 915, 14]]) test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height } })

    test('the computer shows greeting.txt word for word, with the cursor after the last word', async ({ page }) => {
      const desk = page.locator('.desk')
      await expect(desk).toBeHidden()
      await go(page, 'pc')
      await expect(desk).toBeVisible()
      const text = page.getByRole('region', { name: 'greeting.txt' })
      expect((await text.locator('p').allTextContents()).join('\n\n')).toBe(greeting)
      expect(greeting).not.toMatch(/[.!?]$/) // stops in the middle of a sentence
      // This glass is too small for all of it, so it opens at the cursor, and the start can be scrolled to.
      const cursor = text.locator('.cursor')
      await expect(cursor).toBeInViewport({ ratio: .9 })
      expect(await text.evaluate(e => {
        const c = e.querySelector('.cursor')!, word = c.previousSibling!, r = document.createRange()
        r.selectNodeContents(word)
        const w = [...r.getClientRects()].at(-1)!, b = c.getBoundingClientRect()
        return { last: e.textContent!.endsWith(word.textContent!), gap: b.left - w.right, level: Math.abs(b.top + b.height / 2 - w.top - w.height / 2) }
      })).toEqual({ last: true, gap: expect.closeTo(1.5, -1), level: expect.closeTo(0, -1) })
      // One copy only: the engine shows the painted picture, and the HTML on top of it is too thin to see.
      expect(Number(await desk.evaluate(d => getComputedStyle(d).opacity))).toBeLessThan(.5 / 255)
      expect(await page.evaluate(() => window.FAKE_SCREEN!.cursor)).toHaveLength(4)
      await text.locator('p').first().scrollIntoViewIfNeeded()
      await expect(text.locator('p').first()).toBeInViewport()
      await go(page, 'hub')
      await expect(desk).toBeHidden()
    })

    test('the computer is big enough to read and to press, and lies on the glass', async ({ page }) => {
      await go(page, 'pc')
      const sizes = await page.locator('.desk .text p:visible').evaluateAll(all => all.map(p => { // on screen, after the matrix
        const b = p.getBoundingClientRect(), e = p as HTMLElement
        return parseFloat(getComputedStyle(p).fontSize) * Math.min(b.width / e.offsetWidth, b.height / e.offsetHeight)
      }))
      expect(Math.min(...sizes)).toBeGreaterThanOrEqual(least)
      if (width < 500) await page.getByRole('button', { name: 'Close greeting.txt' }).click() // on a phone the icons are behind the window
      for (const c of ['greeting.txt', 'cv', 'blog'].map(id => page.locator(`.icons [data-open="${id}"]`))) {
        const b = (await c.boundingBox())!
        expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44)
      }
      const off = await page.locator('.desk').evaluate(e => {
        const m = new DOMMatrix(getComputedStyle(e).transform), w = (e as HTMLElement).offsetWidth, h = (e as HTMLElement).offsetHeight
        const want = innerWidth < innerHeight ? [[8, 180], [404, 180], [400, 476], [12, 476]] : [[332, 98], [1108, 98], [1086, 660], [352, 660]]
        return Math.max(...[[0, 0], [w, 0], [w, h], [0, h]].flatMap(([x, y], i) => { const p = m.transformPoint({ x, y }); return [Math.abs(p.x / p.w - want[i][0]), Math.abs(p.y / p.w - want[i][1])] }))
      })
      expect(off).toBeLessThan(.6)
    })

    test('the computer by keyboard: only what works, and the window closes and opens', async ({ page }) => {
      await page.keyboard.press('Tab')
      await go(page, 'pc')
      expect(await focus(page)).toBe('greeting.txt') // the text itself, so the arrows scroll it
      expect(await page.locator('.desk :is(a,button,input,[tabindex])').evaluateAll(all => all.filter(e => (e as HTMLElement).offsetWidth).map(e => e.getAttribute('aria-label') ?? e.textContent!.trim()))).toEqual([
        ...width > 500 ? ['greeting.txt', 'cv', 'blog'] : [], 'Close greeting.txt', 'greeting.txt', ...['greeting.txt', ...width > 500 ? [] : ['cv', 'blog']].map(id => `${id} window`)])
      await page.getByRole('button', { name: 'Close greeting.txt' }).press('Enter')
      await expect(page.getByRole('region', { name: 'greeting.txt' })).toBeHidden()
      await page.keyboard.press('Enter')
      await expect(page.getByRole('region', { name: 'greeting.txt' })).toBeFocused()
      await page.keyboard.press('Escape')
      expect(await log(page)).toEqual(['back'])
    })

    const read = async (page: Page, id: string) => {
      await page.evaluate(i => { window.FAKE.hud.held(null); window.FAKE.hud.held({ id: i, name: i, meshes: [] }) }, id)
      if (width > 500 && id.startsWith('figurine')) return page.locator('.beside') // there from the start
      await page.getByRole('button', { name: 'Read' }).press('Enter') // a figurine's is out of sight on a standing phone, where a tap does the same
      return page.getByRole('dialog')
    }
    const whole = async (dialog: ReturnType<Page['getByRole']>, what: string) => {
      for (const p of await dialog.locator(what).all()) {
        await p.scrollIntoViewIfNeeded()
        await expect(p).toBeInViewport({ ratio: .99 })
      }
      expect(await dialog.evaluate(d => d.scrollWidth <= d.clientWidth && d.getBoundingClientRect().bottom <= innerHeight)).toBe(true)
    }

    test('each book opens on its own job and no other', async ({ page }) => {
      await go(page, 'bookshelf')
      for (const [i, job] of jobs.entries()) {
        const dialog = await read(page, `book_${i + 1}`)
        await expect(dialog.getByRole('heading')).toHaveText(job.role)
        expect(await dialog.locator('p,li').allTextContents()).toEqual([job.company, `${job.from} to ${job.to}`, ...job.points])
        for (const other of jobs) if (other !== job) await expect(dialog).not.toContainText(other.company)
        await whole(dialog, 'h2,p,li')
        await dialog.getByRole('button', { name: 'Close' }).click()
        await expect(dialog).toHaveCount(0)
      }
    })

    test('each figurine has its leaflet, with links that open beside the room', async ({ page }) => {
      await go(page, 'figurines')
      for (const p of projects) {
        const dialog = await read(page, `figurine_${p.toy}`)
        await expect(dialog.getByRole('heading')).toHaveText(p.name)
        for (const t of [p.about, p.worthKnowing && `Worth knowing: ${p.worthKnowing}`, `Built with: ${p.builtWith}.`, p.demo && `${p.demo.note}.`]) if (t) await expect(dialog).toContainText(t)
        await expect(dialog.locator('.series')).toContainText('Samla hela serien')
        expect(await dialog.locator('.series svg').evaluateAll(all => all.map(e => e.classList.contains('this')))).toEqual(projects.map(o => o === p)) // its own icon, and no other
        const links = await dialog.getByRole('link').evaluateAll(all => all.map(a => [a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('rel')]))
        expect(links).toEqual([p.demo?.url, p.code.url].filter(Boolean).map(url => [url, '_blank', 'noopener']))
        await whole(dialog, 'h2,p,a')
        if (width > 500) await page.evaluate(() => window.FAKE.hud.held(null))
        else await page.keyboard.press('Escape')
        await expect(dialog).toHaveCount(0)
      }
    })

    test('a diploma up close: its text, next and previous, and back to its frame', async ({ page }) => {
      const close = (id: string | null) => page.evaluate(i => { window.FAKE.hud.close(i); window.FAKE.go('diplomas', !!i) }, id)
      await go(page, 'diplomas')
      await page.keyboard.press('Tab')
      await page.locator('.spot[aria-label=frame_2]').focus()
      expect(await page.getByRole('button', { name: 'Next' }).count()).toBe(0)
      await close('frame_2')
      expect(await focus(page)).toBe('Next')
      const sheet = page.locator('.sheet')
      await expect(sheet.getByRole('heading')).toHaveText('Backend')
      await expect(sheet).toContainText('Institutet för Diverse')
      await expect(sheet).toContainText('Node.js, Java, Spring Boot, PHP, Python, C#, PostgreSQL, Supabase, REST APIs.')
      await expect(sheet).toContainText('Has read the logs.')
      await page.keyboard.press('Enter')
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('ArrowLeft')
      await page.getByRole('button', { name: 'Previous' }).click()
      expect(await log(page)).toEqual(['step 1', 'step 1', 'step -1', 'step -1'])
      for (const [i, d] of diplomas.entries()) {
        await close(`frame_${i + 1}`)
        for (const t of [d.title, ...d.items]) await expect(sheet).toContainText(t)
      }
      await close('frame_3')
      for (const b of await page.locator('.pair .control').all()) { const { width: w, height: h } = (await b.boundingBox())!; expect(Math.min(w, h)).toBeGreaterThanOrEqual(44) }
      await page.keyboard.press('Tab')
      await close(null)
      await expect(page.getByRole('button', { name: 'Next' })).toHaveCount(0)
      await expect(sheet).toBeEmpty()
      expect(await focus(page)).toBe('frame_3')
    })
  })

  test('the slot asks for a note, and keys inside it stay inside it', async ({ page }) => {
    await page.evaluate(() => window.FAKE.hud.note())
    await page.getByLabel('Message').fill('Hello')
    await page.keyboard.press('ArrowLeft')
    await page.getByRole('button', { name: 'Close' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await log(page)).toEqual([])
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
