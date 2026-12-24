// npx tsx scripts/look.ts <dir> <width>x<height> <name>=<url>[@look json, `near` for a close-up] ... : single pictures of the built site in dist, with triangles and draw calls.
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { preview } from 'vite'

const [dir, size, ...jobs] = process.argv.slice(2), [width, height] = size.split('x').map(Number)
mkdirSync(dir, { recursive: true })
const server = await preview({ root: new URL('..', import.meta.url).pathname, preview: { port: 0 }, logLevel: 'error' }), base = `http://localhost:${(server.httpServer.address() as { port: number }).port}`
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
for (const job of jobs) {
  const [, name, url, look] = job.match(/^([^=]+)=([^@]+)(?:@(.*))?$/)!, page = await browser.newPage({ viewport: { width, height } })
  page.on('console', m => { if (m.type() === 'error' || /shader/i.test(m.text())) console.log(name, m.text().slice(0, 600)) }); page.on('pageerror', e => console.log(name, e.message))
  await page.goto(base + url); await page.waitForFunction(() => window.__READY === true, undefined, { timeout: 60_000 })
  if (look) { await page.evaluate(l => { const { near, ...rest } = JSON.parse(l); if (near) window.__STAGE!.activate(near); window.__STAGE!.look(rest) }, look); await page.evaluate(() => window.__STAGE!.still()) }
  console.log(name, JSON.stringify(await page.evaluate(() => window.__STATS)))
  await page.screenshot({ path: `${dir}/${name}-${size}.png`, animations: 'disabled' }); await page.close()
}
await browser.close(); await server.close(); process.exit(0)
