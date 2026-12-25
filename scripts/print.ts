// npm run print: renders assets-src/print/<name>.html to public/textures/print/<name>.png.
import { chromium } from '@playwright/test'
import sharp, { type Sharp } from 'sharp'
import { existsSync, mkdirSync } from 'node:fs'
import { createServer } from 'vite'

// Width and height of the page in its own units, and how many pixels each unit gets. The atlases are in DECISIONS.md.
// `page` when the file has another name, `small` for the width of a second picture, seen from afar. Sheets with text from src/content read it themselves.
const book = (n: number) => ({ page: `book.html?n=${n}`, size: [1024, 512], scale: 2, small: 512, quality: 92 }) satisfies Sheet
type Sheet = { page?: string; size: [number, number]; scale: number; small?: number; /** Of the 256 colours. Under 100 makes a much smaller file, where the picture has a texture of its own. */ quality?: number }
const sheets: Record<string, Sheet> = {
  cereal: { size: [1024, 1024], scale: 2, small: 512 }, // the big one is for holding, the small one stands on the desk
  flap: { size: [512, 96], scale: 2 },
  sticker: { size: [500, 120], scale: 2 },
  cv: { size: [320, 256], scale: 1.6 },
  cv_page: { size: [595, 842], scale: 3.5, small: 256, quality: 92 }, cv_back: { size: [595, 842], scale: 2, quality: 70 }, // one A4 page in the hand
  book_1: book(1), book_2: book(2), book_3: book(3), book_4: book(4),
  diplomas: { size: [2048, 2048], scale: 1 },
  figurines: { size: [1024, 1304], scale: 2, small: 512, quality: 92 }, player: { page: 'figurines.html?toy=player', size: [1024, 396], scale: 2, small: 512, quality: 92 },
  door: { page: 'figurines.html?toy=door', size: [1024, 396], scale: 2, small: 512, quality: 92 },
  flyer: { size: [390, 400], scale: 1.6, quality: 80 },
  noticeboard: { size: [512, 524], scale: 2, quality: 55 },
}
const GRAIN = { fibres: 60_000, depth: .035, warm: [.75, .9, 1.35], rim: 4, quality: 90 } // dark fibres lose more blue, so white stays paper and never goes grey
const out = 'public/textures/print'
const only = process.argv.slice(2)

/**
 * Uncoated carton: short fibres pressed in every direction, a tone off the ink they carry. Letters, lines and a rim round them stay clean.
 * Colours are reduced first and the grain only uses colours that are already there: reducing them afterwards turned a fibre here and there olive.
 */
async function carton(shot: Buffer) {
  const flat = () => sharp(shot).removeAlpha(), raw = (s: Sharp) => s.raw().toBuffer()
  const [ink, low, high, { width: w }] = await Promise.all([raw(flat()), raw(flat().erode(GRAIN.rim)), raw(flat().dilate(GRAIN.rim)), flat().metadata()])
  const h = ink.length / w / 3, board = 867 * w / 1024, grain = new Int8Array(w * board)
  // Below `board` lie the grey card and the bag, which have their own grain. Each half gets its own colours, or the greys would eat them all.
  const reduce = async (top: number, height: number, colours: object) =>
    raw(sharp(await sharp(await flat().extract({ left: 0, top, width: w, height }).png().toBuffer()).png({ palette: true, dither: 0, ...colours }).toBuffer()).removeAlpha())
  const data = Buffer.concat([await reduce(0, board, { quality: GRAIN.quality }), await reduce(board, h - board, { colours: 16 })])
  let seed = 11
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (let i = 0; i < GRAIN.fibres; i++) {
    let x = rnd() * w, y = rnd() * board, a = rnd() * Math.PI
    const tone = rnd() < .5 ? -1 : 1, bend = (rnd() - .5) * .12
    for (let n = 5 + rnd() * 9; n > 0; n--) {
      for (const [px, py] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) if (px >= 0 && px < w && py >= 0 && py < board) grain[(py | 0) * w + (px | 0)] = tone
      x += Math.cos(a); y += Math.sin(a); a += bend
    }
  }
  const colours = [...new Set(Array.from({ length: data.length / 3 }, (_, i) => data.readUIntBE(i * 3, 3)))].map(c => [c >> 16, c >> 8 & 255, c & 255])
  const nearest = new Map<string, number[] | null>()
  grain.forEach((tone, i) => {
    const rgb = [i * 3, i * 3 + 1, i * 3 + 2]
    if (!tone || rgb.some(p => high[p] - low[p] > 40)) return
    const want = rgb.map((p, c) => Math.min(255, Math.round(ink[p] * (1 + tone * GRAIN.depth * GRAIN.warm[c])))), key = want.join()
    if (!nearest.has(key)) {
      const off = (c: number[]) => c.reduce((sum, v, k) => sum + Math.abs(v - want[k]), 0), best = colours.reduce((a, b) => (off(b) < off(a) ? b : a))
      nearest.set(key, off(best) < 20 ? best : null)
    }
    nearest.get(key)?.forEach((v, c) => { data[rgb[c]] = v })
  })
  return sharp(data, { raw: { width: w, height: h, channels: 3 } })
}

mkdirSync(out, { recursive: true })
// Rustam's finished picture, only made smaller. Nothing hidden in the file comes along.
const AD = 'assets-raw/feedback/newspaper-ad.png'
if ((!only.length || only.includes('ad')) && existsSync(AD)) {
  const { width, height, size } = await sharp(AD).resize(900, null, { kernel: 'lanczos3' }).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toFile(`${out}/ad.webp`)
  console.log(`${out}/ad.webp ${width}x${height} ${Math.round(size / 1024)} KB`)
}
// The sheets import src/content, so the site's own server hands them out.
const server = await createServer({ configFile: false, logLevel: 'error', cacheDir: 'node_modules/.vite-print', server: { port: 5199, hmr: false } })
await server.listen()
const at = `${server.resolvedUrls!.local[0]}assets-src/print/`
const browser = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] })
try {
  for (const [name, { page: file = `${name}.html`, size: [width, height], scale, small, quality = 100 }] of Object.entries(sheets)) {
    if (only.length && !only.includes(name)) continue
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale })
    const problems: string[] = []
    page.on('pageerror', e => problems.push(e.message))
    page.on('requestfailed', r => problems.push(r.url()))
    await page.goto(at + file, { waitUntil: 'networkidle' })
    const bad = await page.evaluate(async () => {
      await document.fonts.ready
      const fonts = [...document.fonts].filter(f => f.status === 'error').map(f => `font ${f.family}`)
      const loose = [...document.querySelectorAll<HTMLElement>('[data-fit]')]
        .filter(e => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map(e => `text overflows ${e.dataset.fit}`)
      return [...fonts, ...loose]
    })
    problems.push(...bad)
    if (problems.length) throw new Error(`${name}: ${problems.join('; ')}`)
    const shot = await page.screenshot(), palette = { palette: true, colours: 256, quality, dither: quality < 100 ? .4 : 1, effort: 10 }
    const save = async (file: string, image: Sharp, options = {}) => {
      const { width: w, height: h, size } = await image.png({ ...palette, ...options }).toFile(`${out}/${file}.png`)
      console.log(`${out}/${file}.png ${w}x${h} ${Math.round(size / 1024)} KB`)
    }
    if (name === 'cereal') await save(name, await carton(shot), { dither: 0 })
    else await save(name, sharp(shot))
    if (small) await save(`${name}-small`, sharp(shot).resize(small)) // no carton grain: too small to see
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
