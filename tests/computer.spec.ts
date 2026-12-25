import { expect, test, type Page } from '@playwright/test'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { markdown, readBlog } from '../src/ui/blog'

// The computer as a real little computer. In Chromium and in Firefox. The sample posts are in tests/blog and only on this address.
const SAMPLES = 'http://localhost:4175'

/** Sits down at the computer. Fails if anything there ever leaves the monitor. */
async function sit(page: Page, at = '') {
  await page.goto(`${at}/?still=1#pc`)
  await page.waitForFunction(() => window.__READY === true, undefined, { timeout: 60_000 })
  await page.evaluate(() => { (window as { SAME?: boolean }).SAME = true })
}
const stayed = async (page: Page) => {
  expect(new URL(page.url()).pathname + new URL(page.url()).hash).toBe('/#pc')
  expect(await page.evaluate(() => (window as { SAME?: boolean }).SAME)).toBe(true)
  expect(page.context().pages()).toHaveLength(1)
  // In the desktop's own px: no window over the edge of the glass.
  const out = await page.locator('.desk').evaluate(d => [...d.querySelectorAll<HTMLElement>('.win')].filter(w => w.offsetWidth).filter(w => w.offsetLeft < 0 || w.offsetTop < 0 || w.offsetLeft + w.offsetWidth > 1024 || w.offsetTop + w.offsetHeight > 768).length)
  expect(out).toBe(0)
}
const icon = (page: Page, id: string) => page.locator(`.icons [data-open="${id}"]`)
const win = (page: Page, id: string) => page.getByRole('dialog', { name: id, exact: true })
const front = (page: Page) => page.locator('.win.front').evaluateAll(all => all.map(w => (w as HTMLElement).dataset.win))
/** A number for what the monitor shows, once it has been painted. */
const picture = async (page: Page) => {
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))
  return page.evaluate(() => {
    // Read from a copy: Chromium draws a canvas that is read often on the processor from then on, and every edge comes out a little different.
    const c = window.__STAGE!.screen.uniforms.map.value!.image as HTMLCanvasElement, copy = new OffscreenCanvas(c.width, c.height).getContext('2d', { willReadFrequently: true })!
    copy.drawImage(c, 0, 0)
    const d = copy.getImageData(0, 0, c.width, c.height).data
    let sum = 0
    for (let i = 0; i < d.length; i += 4) sum = (sum * 31 + d[i] * 65536 + d[i + 1] * 256 + d[i + 2]) % 2147483647
    return sum
  })
}
/** The colour the monitor shows in the middle of something, or at a place in it. */
const colour = (page: Page, what: string, dx = .5, dy = .5) => page.evaluate(([what, dx, dy]) => {
  const desk = document.querySelector<HTMLElement>('.desk')!, was = desk.style.transform
  desk.style.transform = 'none'
  const b = document.querySelector(what as string)!.getBoundingClientRect(), at = desk.getBoundingClientRect(), g = (window.__STAGE!.screen.uniforms.map.value!.image as HTMLCanvasElement).getContext('2d')!
  const d = g.getImageData(Math.round((b.x - at.x + b.width * Number(dx)) * 2), Math.round((b.y - at.y + b.height * Number(dy)) * 2), 1, 1).data
  desk.style.transform = was
  return `#${[...d].slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('')}`
}, [what, dx, dy] as const)
const squeeze = (s: string) => s.replace(/\s+/g, ' ').trim()
const sounds = (page: Page) => page.evaluate(() => { const s = window.__STAGE!.sound, log: string[] = (window as unknown as { HEARD: string[] }).HEARD = []; s.play = ((n: string) => { log.push(n) }) as typeof s.play })
const heard = (page: Page) => page.evaluate(() => (window as unknown as { HEARD: string[] }).HEARD.splice(0))

test.describe('on a big screen', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('windows open, come to the front, move and close, and nothing leaves the monitor', async ({ page }) => {
    await sit(page); await sounds(page)
    expect(await front(page)).toEqual(['greeting.txt'])
    await icon(page, 'cv').click()
    expect(await heard(page)).toEqual(['click', 'disk'])
    await icon(page, 'blog').click()
    expect(await front(page)).toEqual(['blog'])
    await expect(page.locator('.win:visible')).toHaveCount(3)
    await stayed(page)

    // The front one has the strong title, in the picture too.
    await picture(page)
    expect(await colour(page, '[data-win=blog] .title', .5)).toBe('#3f4c50')
    expect(await colour(page, '[data-win=cv] .title', .5, .5)).toBe('#7f8480')
    await page.locator('[data-win=cv] h2').click()
    expect(await front(page)).toEqual(['cv'])
    await picture(page)
    expect(await colour(page, '[data-win=cv] .title', .6)).toBe('#3f4c50')

    // By the title, as far as the glass goes and no further.
    const place = () => page.locator('[data-win=cv]').evaluate(w => [(w as HTMLElement).offsetLeft, (w as HTMLElement).offsetTop])
    const [x0, y0] = await place(), h = (await page.locator('[data-win=cv] h2').boundingBox())!
    const pull = async (dx: number, dy: number) => { const h = (await page.locator('[data-win=cv] h2').boundingBox())!; await page.mouse.move(h.x + 200, h.y + 10); await page.mouse.down(); await page.mouse.move(h.x + 200 + dx, h.y + 10 + dy, { steps: 5 }); await page.mouse.up() }
    await pull(-60, -30)
    const [x1, y1] = await place(), now = (await page.locator('[data-win=cv] h2').boundingBox())!
    expect(x1).toBeLessThan(x0); expect(y1).toBeLessThan(y0)
    expect(now.x - h.x).toBeCloseTo(-60, -1); expect(now.y - h.y).toBeCloseTo(-30, -1) // it follows the pointer on the slanted glass
    for (const [dx, dy] of [[-900, -900], [1200, 900]]) { await pull(dx, dy); await stayed(page) }

    await page.getByRole('button', { name: 'Close cv' }).click()
    await expect(win(page, 'cv')).toBeHidden()
    expect(await front(page)).toEqual(['blog'])
    await page.getByRole('button', { name: 'greeting.txt window' }).click()
    expect(await front(page)).toEqual(['greeting.txt'])
    await stayed(page)
  })

  test('the CV is the one on /cv, on sheets that no line is cut by', async ({ page }) => {
    await page.goto('/cv')
    const want = squeeze(await page.locator('.page header, .page main').evaluateAll(all => all.map(e => e.textContent).join(' ')))
    await sit(page)
    await icon(page, 'cv').click()
    const paper = page.locator('.flow')
    const parts = await paper.locator('header, section').evaluateAll(all => all.map(e => e.textContent).join(' '))
    expect(squeeze(parts)).toBe(want)
    const cut = await paper.evaluate(f => {
      const sheets = [...f.querySelectorAll<HTMLElement>('.sheet')].map(s => [s.offsetTop, s.offsetTop + s.offsetHeight])
      return { sheets: sheets.length, cut: [...f.querySelectorAll<HTMLElement>('h3,h4,h5,p,li,dt,dd')].filter(p => { const end = p.offsetTop + p.offsetHeight, top = p.offsetTop + parseFloat(p.style.paddingTop || '0'); return !sheets.some(([a, b]) => top >= a && end <= b) }).map(p => p.textContent) }
    })
    expect(cut.cut).toEqual([]); expect(cut.sheets).toBeGreaterThan(1)
    // Every sheet is there in the picture when it is scrolled to, not only the first.
    for (const i of [1, 2]) {
      await paper.evaluate((f, i) => { f.parentElement!.scrollTop = f.querySelectorAll<HTMLElement>('.sheet')[i].offsetTop + 200 }, i); await picture(page)
      const rgb = parseInt((await colour(page, '[data-win=cv] .pane', .08, .5)).slice(1), 16)
      expect(rgb >> 16).toBeGreaterThan(0xd0); expect(rgb & 255).toBeLessThan(0xd8) // light and yellowish, not the grey behind it
    }
    // Outside addresses open beside the site, and a screen reader hears it.
    const links = await paper.locator('a').evaluateAll(all => all.map(a => [(a as HTMLAnchorElement).target, (a as HTMLAnchorElement).rel, document.getElementById(a.getAttribute('aria-describedby')!)?.textContent]))
    expect(links.length).toBeGreaterThan(5)
    for (const l of links) expect(l).toEqual(['_blank', 'noopener', 'Opens in a new tab'])
    await page.context().route(/linkedin/, r => r.fulfill({ body: 'elsewhere' }))
    const tab = page.context().waitForEvent('page')
    await page.getByRole('link', { name: 'LinkedIn' }).click()
    await (await tab).close()
    await stayed(page)
  })

  test('the scroll bar works like one: arrows, track and thumb, and so do wheel and keys', async ({ page }) => {
    await sit(page)
    await icon(page, 'cv').click()
    const text = win(page, 'cv').getByRole('region', { name: 'cv' }), top = () => text.evaluate(t => t.scrollTop), bar = '[data-win=cv] .sbar'
    await expect(text).toBeFocused()
    const seen = new Set([await picture(page)]), more = async (from: number) => { await expect.poll(top).toBeGreaterThan(from + 10); await expect.poll(async () => seen.has(await picture(page))).toBe(false); seen.add(await picture(page)); return top() }
    let at = 0
    await page.locator(`${bar} [data-by="1"]`).click(); at = await more(at)
    const track = (await page.locator(`${bar} i`).boundingBox())!
    await page.mouse.click(track.x + track.width / 2, track.y + track.height * .9); at = await more(at)
    const thumb = (await page.locator(`${bar} .thumb`).boundingBox())!
    await page.mouse.move(thumb.x + 8, thumb.y + thumb.height / 2); await page.mouse.down(); await page.mouse.move(thumb.x + 4, thumb.y + thumb.height / 2 + 60, { steps: 4 }); await page.mouse.up(); at = await more(at)
    const b = (await text.boundingBox())!
    await page.mouse.move(b.x + 100, b.y + 100); await page.mouse.wheel(0, 150); at = await more(at)
    await page.keyboard.press('Home'); await expect.poll(top).toBe(0)
    for (const key of ['ArrowDown', 'PageDown', 'End']) { const was = await top(); await page.keyboard.press(key); await expect.poll(top).toBeGreaterThan(was + 10); await page.waitForTimeout(300) }
    await expect.poll(() => text.evaluate(t => t.scrollHeight - t.clientHeight - t.scrollTop)).toBeLessThan(2) // Chromium glides there, slowly on a slow machine
    await expect(page.locator('.count')).toHaveText(/^Page (\d+) of \1$/)
  })

  test('text can be marked, seen marked, and copied', async ({ page }) => {
    test.setTimeout(90_000) // eight drags, each drawn on the processor
    await sit(page)
    await icon(page, 'cv').click()
    const line = (await page.locator('.flow section p').first().boundingBox())!
    await page.mouse.move(line.x + 5, line.y + 8) // off the icon, which looks different under the mouse
    let before = NaN; await expect.poll(async () => { const was = before; await page.waitForTimeout(300); before = await picture(page); return before === was }).toBe(true) // painted, also on a slow machine
    await page.keyboard.press('ControlOrMeta+a')
    const words = await page.evaluate(() => getSelection()!.toString())
    expect(squeeze(words)).toContain('Rustam Charles Nurgushev'); expect(squeeze(words)).toContain('TryHackMe'); expect(words).not.toContain('PLACEHOLDER'); expect(words).not.toContain('Close')
    expect(await picture(page)).not.toBe(before)
    await page.mouse.click(line.x + 5, line.y + 8)
    await expect.poll(() => picture(page)).toBe(before)
    for (const x of [2, 8, 14, 20, 26, 32, 40, 60]) { // Chromium lost the start of the drag from some of these
      await page.evaluate(() => getSelection()!.removeAllRanges()); await page.waitForTimeout(550) // or it is a double click
      await page.mouse.move(line.x + x, line.y + 31); await page.mouse.down(); await page.mouse.move(line.x + x + 180, line.y + 32, { steps: 5 }); await page.mouse.up()
      const part = await page.evaluate(() => getSelection()!.toString())
      expect(part.length, `from ${x}`).toBeGreaterThan(8); expect(squeeze((await page.locator('.flow section p').first().textContent())!)).toContain(squeeze(part))
    }
  })

  test('by keyboard: everything can be reached, focus shows in the picture, Escape leaves', async ({ page }) => {
    await sit(page)
    await page.keyboard.press('Shift'); await icon(page, 'cv').focus()
    await page.keyboard.press('Enter')
    await expect(win(page, 'cv').getByRole('region', { name: 'cv' })).toBeFocused()
    let was = await picture(page)
    for (const what of ['LinkedIn', 'Demo, Inbox to Draft']) {
      for (let i = 0; i < 3 && await page.evaluate(() => document.activeElement!.textContent) !== what; i++) await page.keyboard.press('Tab')
      expect(await page.evaluate(() => document.activeElement!.textContent)).toBe(what)
      const now = await picture(page); expect(now).not.toBe(was); was = now
    }
    await page.getByRole('button', { name: 'Close cv' }).focus()
    await page.keyboard.press('Enter')
    await expect(icon(page, 'cv')).toBeFocused()
    // What is closed can't be reached at all.
    for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); expect(await page.evaluate(() => !!document.activeElement!.closest('[data-win=cv],[data-win=blog]'))).toBe(false) }
    await page.keyboard.press('Escape')
    await expect(page).toHaveURL(/#hub$/)
    await expect(page.locator('.desk')).toBeHidden()
  })

  test('the real blog shows its first post, here and on a page of its own', async ({ page }) => {
    const title = 'I built this apartment mostly while asleep'
    await sit(page)
    await icon(page, 'blog').click()
    await expect(page.getByRole('navigation', { name: 'Posts' }).getByRole('button').filter({ hasText: title })).toHaveCount(1)
    const post = await page.request.get('/blog/i-built-this-apartment-mostly-while-asleep')
    expect(post.status()).toBe(200)
    expect(await post.text()).toContain(title)
    expect((await page.request.get('/blog')).status()).toBe(404)
  })

  test('the blog: a list, newest first, and a post with everything Markdown has here', async ({ page }) => {
    await sit(page, SAMPLES); await sounds(page)
    await icon(page, 'blog').click()
    const list = page.getByRole('navigation', { name: 'Posts' }).getByRole('button'), text = page.locator('.page .text')
    expect(await list.locator('time').allTextContents()).toEqual(['2026-11-30', '2026-02-03', '2025-06-16', '2025-05-15', '2025-04-14', '2025-03-13', '2025-02-12', '2025-01-11'])
    await expect(list.first()).toHaveAttribute('aria-current', 'true')
    await expect(page.getByRole('region', { name: 'Sample with every element' })).toBeVisible()
    for (const [tag, n] of [['h3', 1], ['h4', 1], ['h5', 1], ['strong', 2], ['em', 1], ['ul', 2], ['ol', 1], ['li', 7], ['pre code', 1], ['p code', 1], ['img', 1], ['script', 0], ['img[src=x]', 0], ['a[href^=javascript]', 0]] as const) await expect(text.locator(tag), tag).toHaveCount(n)
    await expect(text.locator('pre')).toContainText('<b>not a tag</b>')
    await expect(text).toContainText('<script>alert(3)</script>')
    await expect(text.getByRole('link', { name: 'link to an outside address' })).toHaveAttribute('target', '_blank')

    // Few colours, in big dots.
    await text.locator('img').evaluate(async (i: HTMLImageElement) => { await i.decode(); const t = i.closest('.text')!; t.scrollTop = i.offsetTop - 20 })
    await picture(page)
    const colours = await page.evaluate(() => {
      const desk = document.querySelector<HTMLElement>('.desk')!, was = desk.style.transform; desk.style.transform = 'none'
      const b = document.querySelector('.page img')!.getBoundingClientRect(), at = desk.getBoundingClientRect(); desk.style.transform = was
      const d = (window.__STAGE!.screen.uniforms.map.value!.image as HTMLCanvasElement).getContext('2d')!.getImageData((b.x - at.x) * 2 + 20, (b.y - at.y) * 2 + 20, b.width * 2 - 40, 400).data, seen = new Map<number, number>()
      for (let i = 0; i < d.length; i += 4) { const c = d[i] << 16 | d[i + 1] << 8 | d[i + 2]; seen.set(c, (seen.get(c) ?? 0) + 1) }
      return [...seen.values()].filter(n => n > 40).length // not the odd half dot at an edge
    })
    expect(colours).toBeGreaterThan(4); expect(colours).toBeLessThanOrEqual(27)

    await text.getByRole('link', { name: 'a heading further down' }).click()
    expect(await text.evaluate(t => Math.abs(t.querySelector<HTMLElement>('[data-id=a-list-and-another]')!.offsetTop - t.scrollTop))).toBeLessThan(20)
    await text.getByRole('link', { name: 'the other sample' }).click()
    await expect(text.getByRole('heading', { level: 3 })).toHaveText('Second sample: older & shorter')
    await list.nth(3).click()
    await expect(text).toContainText('Filler for the list, number 5.')
    await stayed(page)
  })
})

for (const [width, height] of [[412, 915], [915, 412]]) test.describe(`on a phone, ${width}x${height}`, () => {
  test.use({ viewport: { width, height }, hasTouch: true })

  test('one window at a time, as large as the glass, and the blog goes from list to post and back', async ({ page }) => {
    await sit(page, SAMPLES)
    const task = (id: string) => page.locator(`.tasks [data-open="${id}"]`)
    const only = async (id: string) => {
      expect(await page.locator('.win:visible').evaluateAll(all => all.map(w => [(w as HTMLElement).dataset.win, (w as HTMLElement).offsetWidth]))).toEqual([[id, 1024]])
      expect(await page.locator(`[data-win="${id}"]`).evaluate(w => (w as HTMLElement).offsetHeight)).toBeGreaterThan(680)
      await stayed(page)
    }
    await only('greeting.txt')
    await task('cv').tap(); await only('cv')
    // Comfortable to read: at least 15 px on the visitor's own screen.
    const px = (what: string) => page.locator(what).first().evaluate(p => parseFloat(getComputedStyle(p).fontSize) * p.closest('.win')!.getBoundingClientRect().width / 1024)
    expect(await px('.flow section p')).toBeGreaterThanOrEqual(15)
    await task('blog').tap(); await only('blog')
    await expect(page.locator('.post')).toBeHidden()
    expect(await px('nav button span')).toBeGreaterThanOrEqual(15)
    await page.getByRole('button', { name: /^Sample with every element/ }).tap()
    await expect(page.getByRole('region', { name: 'Sample with every element' })).toBeVisible()
    await expect(page.locator('.list')).toBeHidden()
    expect(await px('.page p')).toBeGreaterThanOrEqual(15)
    await page.getByRole('button', { name: 'Posts' }).tap()
    await expect(page.locator('.list')).toBeVisible(); await only('blog')
    for (const id of ['blog', 'cv', 'greeting.txt']) await page.getByRole('button', { name: `Close ${id}` }).tap()
    await expect(page.locator('.win:visible')).toHaveCount(0)
    await icon(page, 'blog').tap(); await only('blog')
  })
})

test.describe('plain pages', () => {
  test.use({ javaScriptEnabled: false })
  test('a post is an ordinary page, with and without a slash at the end', async ({ page }) => {
    for (const path of ['/blog/every-element', '/blog/every-element/']) {
      const r = (await page.goto(SAMPLES + path))!
      expect(r.status()).toBe(200); expect(await r.text()).not.toMatch(/<script|<[^>]+\son\w+=|href="javascript:/i)
    }
    await expect(page).toHaveTitle('Sample with every element')
    await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /^This is a test sample/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sample with every element')
    await expect(page.locator('time')).toHaveText('30 November 2026')
    await expect(page.getByRole('link', { name: 'Back to the apartment' })).toHaveAttribute('href', '/')
    await expect(page.locator('h2#a-list-and-another')).toBeVisible()
    expect(await page.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(900)
    await page.setViewportSize({ width: 360, height: 740 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    await page.getByRole('link', { name: 'the other sample' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Second sample: older & shorter')
    for (const name of ['secret-draft-zebra', 'secret-unmarked-zebra', 'secret-unclear-zebra', 'readme', 'README']) expect((await page.request.get(`${SAMPLES}/blog/${name}`)).status()).toBe(404)
  })
})

test.describe('files', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'no browser in these')
  const files = (dir: string) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => join(f.parentPath, f.name))

  test('no draft reaches the build: no name, title, text or picture, in any file', () => {
    const tapir = readFileSync('tests/blog/secret-tapir.png').subarray(0, 200)
    for (const [dir, words] of [['node_modules/.blog-dist', /quagga|okapi|tapir|zebra|SECRET-PLACE/i], ['dist', /quagga|okapi|tapir|zebra|test sample|Filler sample|every-element/i]] as const) {
      const all = files(dir)
      expect(all.length).toBeGreaterThan(10)
      for (const f of all.filter(f => !f.endsWith('.mp4'))) {
        const data = readFileSync(f)
        expect(f).not.toMatch(words); expect(data.toString('latin1').match(words)?.[0], f).toBeUndefined(); expect(data.includes(tapir), f).toBe(false)
      }
    }
    expect(existsSync('dist/blog')).toBe(readdirSync('src/content/blog').some(f => /\.md$/.test(f) && f !== 'README.md' && /^draft:\s*(no|false)\s*$/im.test(readFileSync(join('src/content/blog', f), 'utf8'))))
  })

  test('a published post that is not right stops the build with its reason, a draft never does', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'blog-')), said: string[] = []
    const read = async (name: string, text: string) => { writeFileSync(join(dir, name), text); try { return (await readBlog(dir, l => said.push(l))).posts.length } catch (e) { return (e as Error).message } finally { rmSync(join(dir, name)) } }
    const head = (more: string) => `---\n${more}\n---\nText`
    expect(await read('fine.md', head('title: A\ndate: 2026-02-28\ndraft: no'))).toBe(1)
    expect(await read('fine.md', head('title: A\ndate: 2026-02-28\ndraft: No').replaceAll('\n', '\r\n'))).toBe(1)
    expect(await read('a.md', head('date: 2026-02-28\ndraft: no'))).toMatch(/a\.md: there is no title/)
    expect(await read('a.md', head('title: A\ndate: 2026-02-30\ndraft: no'))).toMatch(/real one/)
    expect(await read('Not Good.md', head('title: A\ndate: 2026-02-28\ndraft: no'))).toMatch(/small letters/)
    expect(await read('a.md', `${head('title: A\ndate: 2026-02-28\ndraft: no')} ![x](gone.png)`)).toMatch(/a\.md: .*gone\.png/)
    expect(await read('a.md', `${head('title: A\ndate: 2026-02-28\ndraft: no')} ![x](../../../.env)`)).toMatch(/must be a png/)
    expect(said).toEqual([])
    for (const draft of ['draft: yes', 'draft: true']) expect(await read('a.md', head(draft))).toBe(0)
    expect(said).toEqual([])
    for (const text of ['Only text', head('title: A'), head('title: A\ndraft: nope'), head('title: A\ndraft: yes\ndraft: no'), head('title: A\ndraft:')]) expect(await read('a.md', text)).toBe(0)
    expect(said).toHaveLength(5)
    rmSync(dir, { recursive: true })
  })

  test('Markdown: what a visitor could be tricked by comes out as text', () => {
    const md = (s: string) => markdown(s, { top: 2, id: 'id', picture: f => `[${f}]` })
    expect(md('[a](javascript:alert(1)) [b](JAVASCRIPT:x) [c](data:text/html,x) [d](vbscript:x) [e](mailto:x) [f](java&#115;cript:x)')).not.toMatch(/href="(?!\/blog\/)/)
    expect(md('[a](https://e.com/"onclick="x)')).toBe('<p><a href="https://e.com/%22onclick=%22x">a</a></p>')
    expect(md('<img src=x onerror=x> `<b>` &lt;')).toBe('<p>&lt;img src=x onerror=x&gt; <code>&lt;b&gt;</code> &amp;lt;</p>')
    expect(md('# A *b* & c\n\ntext\n- one\n  - two\n- three\n\n3. x\n4. y')).toBe('<h2 id="a-b-c">A <em>b</em> &amp; c</h2>\n<p>text</p>\n<ul><li>one\n<ul><li>two</li></ul></li><li>three</li></ul>\n<ol start="3"><li>x</li><li>y</li></ol>')
    expect(md('some_snake_case and 2 * 3 * 4 and \\*stars\\*')).toBe('<p>some_snake_case and 2 * 3 * 4 and *stars*</p>')
  })
})
