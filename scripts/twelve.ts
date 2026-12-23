// npx tsx scripts/twelve.ts [year] : all twelve pages of the calendar, painted by the site in dist with invented numbers, to shots-out/calendar-twelve.png.
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import { preview } from 'vite'
import type { Activity } from '../server/days'
import type {} from '../src/engine/stage'

const year = Number(process.argv[2] ?? 2026), [w, h] = [512, 768]
mkdirSync('shots-out', { recursive: true })
const server = await preview({ root: new URL('..', import.meta.url).pathname, preview: { port: 0 }, logLevel: 'error' }), base = `http://localhost:${(server.httpServer.address() as { port: number }).port}`
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } }), pages: Buffer[] = []
  let month = 1
  await page.route('**/api/activity', r => {
    const today = new Date(Date.UTC(year, month - 1, 15 + month)).toISOString().slice(0, 10), days: Activity['days'] = []
    for (let d = 1; d <= 15 + month; d++) days.push({ date: `${today.slice(0, 8)}${String(d).padStart(2, '0')}`, total: Math.floor(Math.abs(Math.sin(d * 12.9 + month * 78.2) * 43758) % 1 * 17) })
    return r.fulfill({ json: { today, days, state: 'live' } satisfies Activity })
  })
  for (; month <= 12; month++) {
    await page.goto(`${base}/?still=1&m=${month}#calendar`); await page.waitForFunction(() => window.__READY === true, undefined, { timeout: 120_000 })
    pages.push(Buffer.from((await page.evaluate(() => window.__STAGE!.leaf.picture().toDataURL('image/png'))).split(',')[1], 'base64'))
  }
  const small = await Promise.all(pages.map(p => sharp(p).resize(w, h).png().toBuffer()))
  await sharp({ create: { width: 4 * (w + 12) + 12, height: 3 * (h + 12) + 12, channels: 3, background: '#22301f' } })
    .composite(small.map((input, i) => ({ input, left: 12 + i % 4 * (w + 12), top: 12 + Math.floor(i / 4) * (h + 12) }))).png().toFile('shots-out/calendar-twelve.png')
} finally { await browser.close(); await server.close() }
process.exit(0)
