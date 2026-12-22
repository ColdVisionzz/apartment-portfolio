// npm run print: renders assets-src/print/<name>.html to public/textures/print/<name>.png.
import { chromium } from '@playwright/test'
import sharp, { type Sharp } from 'sharp'
import { mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

// Width and height of the page in its own units, and how many pixels each unit gets.
const sheets: Record<string, { size: [number, number]; scale: number }> = {
  cereal: { size: [1024, 1024], scale: 2 }, // the atlas in DECISIONS.md; this one is for holding
  flap: { size: [512, 96], scale: 2 },
  sticker: { size: [500, 120], scale: 2 },
  cv: { size: [320, 256], scale: 1.6 },
}
const SMALL = 512 // cereal-small.png, for the box standing on the desk
const out = 'public/textures/print'
const only = process.argv.slice(2)

mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
try {
  for (const [name, { size: [width, height], scale }] of Object.entries(sheets)) {
    if (only.length && !only.includes(name)) continue
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale })
    const problems: string[] = []
    page.on('pageerror', e => problems.push(e.message))
    page.on('requestfailed', r => problems.push(r.url()))
    await page.goto(pathToFileURL(`assets-src/print/${name}.html`).href)
    const bad = await page.evaluate(async () => {
      await document.fonts.ready
      const fonts = [...document.fonts].filter(f => f.status === 'error').map(f => `font ${f.family}`)
      const loose = [...document.querySelectorAll<HTMLElement>('[data-fit]')]
        .filter(e => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map(e => `text overflows ${e.dataset.fit}`)
      return [...fonts, ...loose]
    })
    problems.push(...bad)
    if (problems.length) throw new Error(`${name}: ${problems.join('; ')}`)
    const shot = await page.screenshot(), palette = { palette: true, colours: 256, effort: 10 }
    const save = async (file: string, image: Sharp) => {
      const { width: w, height: h, size } = await image.png(palette).toFile(`${out}/${file}.png`)
      console.log(`${out}/${file}.png ${w}x${h} ${Math.round(size / 1024)} KB`)
    }
    await save(name, sharp(shot))
    if (name === 'cereal') await save('cereal-small', sharp(shot).resize(SMALL))
    await page.close()
  }
} finally {
  await browser.close()
}
