// npm run shots: builds to a private folder, serves it and photographs every view, outline and held side.
// Flags: --only=<view id>, --edges (only checks that no camera sees the edge of the set)
import { mkdirSync, rmSync } from 'node:fs'
import { chromium, type Page } from '@playwright/test'
import { build, preview } from 'vite'
import { ROOM } from '../src/render/style'
import type { ViewId } from '../src/types'
import { STAND_INS } from '../src/world/placeholders'

const flag = (n: string) => process.argv.find(a => a.startsWith(`--${n}`))
const only = flag('only')?.split('=')[1]
const sizes = [[1440, 900], [412, 915]] as const
const stamp = new Date().toLocaleString('sv').replace(' ', '_').replaceAll(':', '-')
const dir = `shots/${stamp}`, out = `node_modules/.shots-dist-${process.pid}`
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']

await build({ build: { outDir: out, emptyOutDir: true }, logLevel: 'error' })
const server = await preview({ build: { outDir: out }, preview: { port: 0 }, logLevel: 'error' })
const base = `http://localhost:${(server.httpServer.address() as { port: number }).port}`
const browser = await chromium.launch({ args })
const problems: string[] = [], warnings = new Set<string>(), stats: Record<string, unknown> = {}

/** Every fifth pixel of the WebGL canvas itself, because the HTML on top would hide a blank one. */
const canvasPixels = (page: Page) => page.evaluate(async () => {
  const src = document.querySelector('canvas')!, c = document.createElement('canvas')
  c.width = src.width; c.height = src.height
  const g = c.getContext('2d')!; g.drawImage(src, 0, 0)
  const d = g.getImageData(0, 0, c.width, c.height).data, seen = new Set<number>()
  let magenta = 0
  for (let i = 0; i < d.length; i += 4) { seen.add(d[i] << 16 | d[i + 1] << 8 | d[i + 2]); if (d[i] > 180 && d[i + 1] < 90 && d[i + 2] > 180) magenta++ }
  return { colours: seen.size, magenta }
})

async function open(name: string, w: number, h: number, query: string, hash: string) {
  const page = await browser.newPage({ viewport: { width: w, height: h } })
  page.on('console', m => { if (m.type() === 'error' && !(/404/.test(m.text()) && /\/models\//.test(m.location().url))) problems.push(`${name}: console ${m.text()}`); if (m.type() === 'warning' && !/GPU stall|GL Driver/.test(m.text())) warnings.add(m.text()) })
  page.on('pageerror', e => problems.push(`${name}: ${e.message}`))
  page.on('requestfailed', r => { if (!/ABORTED/.test(r.failure()?.errorText ?? '')) problems.push(`${name}: failed ${r.url()}`) }) // aborted: closed while the room was still loading
  page.on('response', r => {
    const u = new URL(r.url()).pathname
    if (/\/models\/(\w+)\.glb$/.exec(u)?.[1] as string in STAND_INS) return // not made yet: the page warns instead
    if (r.status() >= 400 || (/\.(glb|png|woff2)$/.test(u) && r.headers()['content-type']?.includes('html'))) problems.push(`${name}: missing ${u}`)
  })
  await page.goto(`${base}/?still=1&${query}#${hash}`)
  await page.waitForFunction(() => window.__READY === true, undefined, { timeout: 60_000 })
  const px = await canvasPixels(page)
  if (px.colours < 40) problems.push(`${name}: canvas looks blank (${px.colours} colours)`)
  return { page, px }
}
async function pool(jobs: (() => Promise<void>)[], n = 6) { await Promise.all(Array.from({ length: n }, async () => { for (let j; (j = jobs.shift());) await j() })) }

type Look = Parameters<NonNullable<typeof window.__STAGE>['look']>[0]
/** One exact lean, slide or moment of the intro. The intro needs the room, which loads after the door. */
const look = async (page: Page, l: Look) => {
  if (l.intro !== undefined) await page.waitForFunction(() => window.__STAGE!.state().home, undefined, { timeout: 60_000 })
  await page.evaluate(l => window.__STAGE!.look(l), l)
}
const all: ViewId[] = ['door', ...Object.keys(ROOM.cameras) as ViewId[]], views = all.filter(v => !only || v === only)
if (!views.length) { console.error(`--only: no view "${only}". Views: ${all.join(', ')}`); process.exit(1) }
if (flag('edges')) {
  // The clear colour is magenta, so a single magenta pixel means the set has an edge in view.
  // 90 degrees and 9 metres are more than any view allows: the stage stops at its own limits.
  const leans: Look[] = [-90, 0, 90].flatMap(yaw => [-2, 2].map(pitch => ({ yaw, pitch }))), slides = [-9, 0, 9].flatMap(slide => leans.map(l => ({ ...l, slide })))
  const intro: Look[] = Array.from({ length: 21 }, (_, i) => ({ intro: i / 20 }))
  await pool(views.flatMap(v => [[412, 915], [1440, 900], [1680, 720]].map(([w, h]) => async () => {
    const name = `${v}-${w}x${h}`, { page } = await open(name, w, h, 'edges=1', v)
    const check = async (label: string, looks: Look[]) => { for (const l of looks) {
      await look(page, l)
      const { magenta } = await canvasPixels(page)
      if (magenta) problems.push(`${name}${label} ${JSON.stringify(l)}: set edge visible (${magenta} px)`)
    } }
    await check('', v === 'hub' && w < h ? slides : leans)
    if (v === 'door') {
      await page.evaluate(() => window.__STAGE!.activate('slot')); await check(' close', leans)
      await page.evaluate(() => window.__STAGE!.back()); await check(' intro', intro)
    }
    await page.close()
  })))
  console.log(`set-edge check done: ${views.join(', ')}`)
} else {
  mkdirSync(dir, { recursive: true })
  type Shot = { name: string; v: string; query?: string; size: readonly [number, number]; near?: boolean; look?: Look }
  const [big, phone] = sizes, held: [string, number, number][] = [['front', 0, 0], ['back', 180, 0], ['right', -90, 0], ['left', 90, 0], ['top', 0, 90], ['bottom', 0, -90], ['back-turned-25', 205, 0]]
  const list: Shot[] = [
    ...all.flatMap(v => sizes.flatMap(size => ['day', 'night'].map(t => ({ name: `${v}-${t}`, v, query: `time=${t}`, size })))),
    ...sizes.flatMap(size => [{ name: 'door-hover-cv', v: 'door', query: 'hover=cv', size }, { name: 'cereal-hover', v: 'cereal', query: 'hover=cereal', size }, { name: 'door-close', v: 'door', size, near: true }]),
    ...['slot', 'handle', 'light'].map(id => ({ name: `door-hover-${id}`, v: 'door', query: `hover=${id}`, size: big })),
    ...['bookshelf', 'diplomas', 'window', 'cereal', 'pc', 'figurines', 'tv'].map(id => ({ name: `hub-hover-${id}`, v: 'hub', query: `hover=${id}`, size: big })),
    ...[['left', -9], ['right', 9]].map(([end, slide]) => ({ name: `hub-${end}`, v: 'hub', size: phone, look: { slide: Number(slide) } })),
    ...sizes.flatMap(size => [.2, .4, .5, .75].map(intro => ({ name: `door-intro-${intro * 100}`, v: 'door', size, look: { intro } }))),
    ...held.flatMap(([side, x, y]) => (side === 'front' || side === 'back' ? [big, phone] : [big]).map(size => ({ name: `cereal-held-${side}`, v: 'cereal', query: `hold=cereal&turn=${x},${y}`, size }))),
  ]
  await pool(list.filter(s => views.includes(s.v as ViewId)).map(({ name, v, query = '', size: [w, h], near, look: l }) => async () => {
    const full = `${name}-${w}x${h}`, { page } = await open(full, w, h, query, v)
    if (near) await page.evaluate(() => window.__STAGE!.activate('slot'))
    if (l) await look(page, l)
    stats[full] = await page.evaluate(() => window.__STATS)
    await page.screenshot({ path: `${dir}/${full}.png` })
    await page.close()
  }))
  console.table(stats)
  console.log(`shots: ${dir}`)
}
await browser.close(); await server.close(); rmSync(out, { recursive: true, force: true })
for (const w of warnings) console.log('warn:', w)
if (problems.length) { console.error([...new Set(problems)].join('\n')); process.exit(1) }
process.exit(0)
