import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'

const SITE = 'https://boywhocriedniche.com', POST = '/blog/i-built-this-apartment-mostly-while-asleep'

/** The simple page, complete and in its own right. */
async function simple(page: Page) {
  await expect(page).toHaveURL(/:4174\/$/)
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { level: 1, name: 'Rustam Nurgushev' })).toBeVisible()
  await expect(main.getByText('Rustam Charles Nurgushev, Full-Stack Software Engineer')).toBeVisible()
  for (const [name, href] of [['CV', '/cv'], ['I built this apartment mostly while asleep', POST], ['LinkedIn', 'https://www.linkedin.com/in/rustam-nurgushev/'], ['GitHub', 'https://github.com/ColdVisionzz']]) {
    await expect(main.getByRole('link', { name, exact: true })).toBeVisible()
    await expect(main.getByRole('link', { name, exact: true })).toHaveAttribute('href', href)
  }
  await expect.poll(() => main.getByRole('img', { name: /door/ }).evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1200)
  expect(await page.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, getComputedStyle(document.body).overflowY])).toEqual([true, 'visible'])
}

for (const [width, height] of [[1440, 900], [360, 740]]) test.describe(`${width}x${height}`, () => {
  test.use({ viewport: { width, height } })
  test('without WebGL / is the simple page, at once', async ({ page }) => {
    await page.addInitScript(() => { const own = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...a: unknown[]) { return /webgl/.test(kind) ? null : (own as (...a: unknown[]) => unknown).call(this, kind, ...a) } as typeof own })
    await page.goto('/')
    await expect(page.locator('#plain')).toBeVisible({ timeout: 3000 }) // long before the ten seconds are over
    await simple(page)
    await expect(page.locator('canvas')).toHaveCount(0)
    await page.screenshot({ path: `test-results/front-no-webgl-${width}.png`, fullPage: true })
  })
  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false })
    test('/ is the simple page', async ({ page }) => {
      await page.goto('/')
      await expect(page.getByRole('main')).toBeVisible({ timeout: 3000 })
      await expect(page.getByRole('heading', { level: 1, name: 'Rustam Nurgushev' })).toBeVisible()
      for (const name of ['CV', 'I built this apartment mostly while asleep', 'LinkedIn', 'GitHub']) await expect(page.getByRole('link', { name, exact: true })).toBeVisible()
      await page.screenshot({ path: `test-results/front-no-js-${width}.png`, fullPage: true })
    })
  })
})

test('with WebGL the simple page is never seen, not even while the script is on its way, and its picture is not downloaded', async ({ page }) => {
  let pictures = 0
  page.on('request', r => { if (r.url().endsWith('/door.jpg')) pictures++ })
  // Looks at every frame from the first one on.
  await page.addInitScript(() => {
    const w = window as unknown as { FRAMES: number; SEEN: number }; w.FRAMES = w.SEEN = 0
    const look = () => { const p = document.querySelector('#plain'); if (p) { w.FRAMES++; if (p.checkVisibility({ visibilityProperty: true })) w.SEEN++ } requestAnimationFrame(look) }
    look()
  })
  await page.route('**/assets/*.js', async r => { await new Promise(ok => setTimeout(ok, 1500)); await r.continue() })
  await page.goto('/')
  await page.waitForFunction(() => window.__READY === true)
  const { FRAMES, SEEN } = await page.evaluate(() => { const { FRAMES, SEEN } = window as unknown as { FRAMES: number; SEEN: number }; return { FRAMES, SEEN } })
  expect(FRAMES).toBeGreaterThan(5); expect(SEEN).toBe(0); expect(pictures).toBe(0)
  await expect(page.locator('#plain')).toBeHidden()
  await page.evaluate(() => document.getAnimations().forEach(a => a.finish()))
  await expect(page.locator('#plain')).toBeHidden() // also when the wait is over
})

test('when the script never comes, the simple page appears by itself', async ({ page }) => {
  await page.route('**/assets/*.js', r => r.abort())
  await page.goto('/')
  await expect(page.locator('#plain')).toBeHidden()
  await page.locator('#plain').evaluate(p => p.getAnimations().forEach(a => a.finish()))
  await simple(page)
})

test('every page has its address, its preview and the icon, and only / and /cv say who it is', async ({ request }) => {
  for (const path of ['/', '/cv', POST]) {
    const html = await (await request.get(path)).text(), all = (pattern: RegExp) => [...html.matchAll(pattern)].map(m => m[1])
    expect(all(/<link rel="canonical" href="([^"]*)">/g), path).toEqual([SITE + path])
    expect(all(/<link rel="icon" href="([^"]*)">/g), path).toEqual(['/favicon.png'])
    for (const [name, value] of [['og:url', SITE + path], ['og:image', `${SITE}/door.jpg`], ['og:image:width', '1200'], ['og:image:height', '630'], ['twitter:card', 'summary_large_image']])
      expect(all(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)">`, 'g')), `${path} ${name}`).toEqual([value])
    expect(all(/<meta property="og:image:alt" content="([^"]+)">/g), path).toHaveLength(1)
    const data = all(/<script type="application\/ld\+json">(.*?)<\/script>/gs).map(s => JSON.parse(s))
    const person = {
      '@type': 'Person', '@id': `${SITE}/#person`, name: 'Rustam Nurgushev', alternateName: 'Rustam Charles Nurgushev', jobTitle: 'Full-Stack Software Engineer', url: `${SITE}/`,
      worksFor: { '@type': 'Organization', name: 'Proposales' }, sameAs: ['https://www.linkedin.com/in/rustam-nurgushev/', 'https://github.com/ColdVisionzz'],
    }
    expect(data, path).toEqual({ [POST]: [], '/cv': [{ '@context': 'https://schema.org', ...person }], '/': [{ '@context': 'https://schema.org', '@graph': [
      { '@type': 'WebSite', '@id': `${SITE}/#website`, name: "Rustam's Apartment", alternateName: 'Rustam Nurgushev', url: `${SITE}/` },
      { '@type': 'ProfilePage', '@id': `${SITE}/#page`, url: `${SITE}/`, isPartOf: { '@id': `${SITE}/#website` }, mainEntity: person },
    ] }] }[path])
  }
  const picture = await request.get('/door.jpg'), { width, height } = await sharp(readFileSync('public/door.jpg')).metadata()
  expect(picture.headers()['content-type']).toBe('image/jpeg')
  expect([width, height]).toEqual([1200, 630]); expect((await picture.body()).length).toBeLessThan(300_000)
})

test('robots.txt and the sitemap: everything published, and no draft', async ({ request }) => {
  const robots = await request.get('/robots.txt')
  expect(robots.headers()['content-type']).toMatch(/^text\/plain/)
  expect(await robots.text()).toBe(`User-agent: *\nDisallow: /api/\n\nSitemap: ${SITE}/sitemap.xml\n`)
  const places = async (base: string) => { const r = await request.get(`${base}/sitemap.xml`); expect(r.headers()['content-type']).toMatch(/xml/); return [...(await r.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]) }
  expect(await places('')).toEqual([`${SITE}/`, `${SITE}/cv`, SITE + POST])
  // The sample posts, three of them drafts of some kind.
  const samples = await places('http://localhost:4175')
  expect(samples).toHaveLength(10); expect(samples.join()).not.toMatch(/zebra|tapir/)
  expect(await (await request.get('http://localhost:4175/')).text()).not.toMatch(/zebra|tapir/)
})
