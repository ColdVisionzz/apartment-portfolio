// npm run shots: builds to a private folder, serves it and photographs every view, outline and held side.
// Flags: --only=<view id>, --edges (only checks that no camera sees the edge of the set)
import { mkdirSync, rmSync } from 'node:fs'
import { chromium, type Page } from '@playwright/test'
import { build, preview } from 'vite'
import { TOYS } from '../src/content/content'
import { ROOM } from '../src/render/style'
import type { ViewId } from '../src/types'

const flag = (n: string) => process.argv.find(a => a.startsWith(`--${n}`))
const only = flag('only')?.split('=')[1]
const sizes = [[1440, 900], [412, 915]] as const, lying = [915, 412] as const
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
  page.on('console', m => { if (m.type() === 'error') problems.push(`${name}: console ${m.text()}`); if (m.type() === 'warning' && !/GPU stall|GL Driver/.test(m.text())) warnings.add(m.text()) })
  page.on('pageerror', e => problems.push(`${name}: ${e.message}`))
  page.on('requestfailed', r => { if (!/ABORTED/.test(r.failure()?.errorText ?? '')) problems.push(`${name}: failed ${r.url()}`) }) // aborted: closed while the room was still loading
  page.on('response', r => {
    const u = new URL(r.url()).pathname
    if (r.status() >= 400 || (/\.(glb|png|woff2)$/.test(u) && r.headers()['content-type']?.includes('html'))) problems.push(`${name}: missing ${u}`)
  })
  await page.goto(`${base}/?still=1&${query}#${hash}`)
  await page.waitForFunction(() => window.__READY === true, undefined, { timeout: 60_000 })
  const px = await canvasPixels(page)
  if (px.colours < 40) problems.push(`${name}: canvas looks blank (${px.colours} colours)`)
  return { page, px }
}
async function pool(jobs: (() => Promise<void>)[], n = Number(process.env.JOBS ?? 2)) { // more pages at once have brought a laptop down; JOBS=1 is gentler still
  await Promise.all(Array.from({ length: n }, async () => { for (let j; (j = jobs.shift());) await j() })) }

type Look = Parameters<NonNullable<typeof window.__STAGE>['look']>[0]
/** One exact lean, slide or moment of the intro. The intro needs the room, which loads after the door. */
const look = async (page: Page, l: Look) => {
  if (l.intro !== undefined) await page.waitForFunction(() => window.__STAGE!.state().home, undefined, { timeout: 60_000 })
  await page.evaluate(l => window.__STAGE!.look(l), l)
}
/** Moves close to the slot or a frame. */
const near = (page: Page, id: string) => page.evaluate(id => window.__STAGE!.activate(id), id)
const all: ViewId[] = ['door', 'noticeboard', 'pc', 'tv', 'calendar', ...Object.keys(ROOM.cameras) as ViewId[]], views = all.filter(v => !only || v === only)
if (!views.length) { console.error(`--only: no view "${only}". Views: ${all.join(', ')}`); process.exit(1) }
if (flag('edges')) {
  // The clear colour is magenta, so a single magenta pixel means the set has an edge in view.
  // 90 degrees are more than any view allows: the stage stops at its own limits.
  const leans: Look[] = [-90, 0, 90].flatMap(yaw => [-2, 2].map(pitch => ({ yaw, pitch }))), slides = [0, .5, 1, 1.5, 2, 2.5, 3].flatMap(slide => leans.map(l => ({ ...l, slide })))
  const intro: Look[] = Array.from({ length: 21 }, (_, i) => ({ intro: i / 20 }))
  await pool(views.flatMap(v => [[412, 915], [360, 640], [1440, 900], [1680, 720], [915, 412], [740, 360], [1024, 1000]].map(([w, h]) => async () => {
    const name = `${v}-${w}x${h}`, { page } = await open(name, w, h, 'edges=1', v)
    const check = async (label: string, looks: Look[]) => { for (const l of looks) {
      await look(page, l)
      const { magenta } = await canvasPixels(page)
      if (magenta) problems.push(`${name}${label} ${JSON.stringify(l)}: set edge visible (${magenta} px)`)
    } }
    await check('', w < h && ['hub', 'figurines', 'diplomas'].includes(v) ? slides : leans)
    if (v === 'door') {
      await near(page, 'slot'); await check(' close', leans)
      await page.evaluate(() => window.__STAGE!.back()); await check(' intro', intro)
    }
    if (v === 'diplomas') for (let i = 1; i <= 9; i++) {
      await near(page, `frame_${i}`); await check(` frame_${i}`, leans)
      await page.evaluate(() => window.__STAGE!.back())
    }
    await page.close()
  })))
  console.log(`set-edge check done: ${views.join(', ')}`)
} else {
  mkdirSync(dir, { recursive: true })
  type Shot = { name: string; v: string; query?: string; size: readonly [number, number]; near?: string; look?: Look }
  const [big, phone] = sizes, held: [string, number, number][] = [['front', 0, 0], ['back', 180, 0], ['right', -90, 0], ['left', 90, 0], ['top', 0, 90], ['bottom', 0, -90], ['back-turned-25', 205, 0]]
  const list: Shot[] = [
    ...all.flatMap(v => sizes.flatMap(size => ['day', 'night'].map(t => ({ name: `${v}-${t}`, v, query: `time=${t}`, size })))),
    ...sizes.flatMap(size => [{ name: 'door-hover-cv', v: 'door', query: 'hover=cv', size }, { name: 'cereal-hover', v: 'cereal', query: 'hover=cereal', size }, { name: 'door-close', v: 'door', size, near: 'slot' }]),
    ...['slot', 'handle', 'light', 'noticeboard', 'ad'].map(id => ({ name: `door-hover-${id}`, v: 'door', query: `hover=${id}`, size: big })),
    ...['bookshelf', 'diplomas', 'window', 'calendar', 'cereal', 'pc', 'figurines', 'tv'].map(id => ({ name: `hub-hover-${id}`, v: 'hub', query: `hover=${id}`, size: big })),
    ...[['hub', 'left', 0], ['hub', 'window', 1], ['hub', 'right', 3], ['figurines', 'middle', 1], ['figurines', 'right', 2], ['diplomas', 'right', 1]].map(([v, end, slide]) => ({ name: `${v}-${end}`, v: String(v), size: phone, look: { slide: Number(slide) } })), // hub starts at the desk, the others at the left
    ...all.map(v => ({ name: `${v}-day`, v, query: 'time=day', size: lying })),
    { name: 'door-close', v: 'door', size: lying, near: 'slot' }, { name: 'cereal-held-front', v: 'cereal', query: 'hold=cereal', size: lying }, { name: 'cereal-hover', v: 'cereal', query: 'hover=cereal', size: lying },
    ...[big, phone, lying].flatMap(size => ['hub', 'door', 'bookshelf', 'figurines', 'diplomas', 'tv'].map(v => ({ name: `${v}-lit`, v, size, look: { all: true } }))), // the idle hint at its end
    ...sizes.flatMap(size => [.2, .4, .5, .75].map(intro => ({ name: `door-intro-${intro * 100}`, v: 'door', size, look: { intro } }))),
    ...held.flatMap(([side, x, y]) => (side === 'front' || side === 'back' ? [big, phone] : [big]).map(size => ({ name: `cereal-held-${side}`, v: 'cereal', query: `hold=cereal&turn=${x},${y}`, size }))),
    ...['hub', 'window'].flatMap(v => ['time=dusk', 'weather=cloud', 'weather=rain', 'weather=snow', 'weather=fog', 'time=dusk&weather=rain', 'time=night&weather=rain', 'time=night&weather=snow'].map(query => ({ name: `${v}-${query.replace(/time=|weather=/g, '').replace('&', '-')}`, v, query, size: big }))),
    ...['hub', 'window'].map(v => ({ name: `${v}-dusk`, v, query: 'time=dusk', size: phone })), { name: 'door-dusk', v: 'door', query: 'time=dusk', size: big },
    ...[...[1, 2, 3, 4].map(i => ['bookshelf', `book_${i}`]), ...TOYS.map(t => ['figurines', `figurine_${t}`])].flatMap(([v, what]) => [['front', '0,0'], ['back', '180,0'], ['under', '20,-70']].flatMap(([side, turn]) => (side === 'front' ? [big, phone, lying] : [big]).map(size => ({ name: `${what}-held-${side}`, v, query: `hold=${what}&turn=${turn}`, size })))),
    ...[['front', '0,0'], ['back', '180,0'], ['turned', '50,-15']].flatMap(([side, turn]) => (side === 'turned' ? [big] : [big, phone, lying]).map(size => ({ name: `cv-held-${side}`, v: 'door', query: `hold=cv&turn=${turn}`, size }))),
    { name: 'bookshelf-hover-book_2', v: 'bookshelf', query: 'hover=book_2', size: big }, { name: 'figurines-hover-figurine_padlock', v: 'figurines', query: 'hover=figurine_padlock', size: big }, { name: 'tv-hover-button_up', v: 'tv', query: 'hover=button_up', size: big },
    ...[big, phone, lying].flatMap(size => [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => ({ name: `diplomas-close-${i}`, v: 'diplomas', size, near: `frame_${i}` }))),
  ]
  await pool(list.filter(s => views.includes(s.v as ViewId)).map(({ name, v, query = '', size: [w, h], near: id, look: l }) => async () => {
    const full = `${name}-${w}x${h}`, { page } = await open(full, w, h, query, v)
    if (id) await near(page, id)
    if (l) await look(page, l)
    await page.evaluate(() => window.__STAGE!.still())
    stats[full] = await page.evaluate(() => window.__STATS)
    await page.screenshot({ path: `${dir}/${full}.png`, animations: 'disabled' })
    await page.close()
  }))
  console.table(stats)
  const calls = Object.entries(stats as Record<string, { calls: number; triangles: number }>).filter(([, s]) => s.calls > 120 || s.triangles > 60_000)
  for (const [name, s] of calls) problems.push(`${name}: over budget, ${s.calls} draw calls and ${s.triangles} triangles`)
  console.log(`shots: ${dir}`)
}
await browser.close(); await server.close(); rmSync(out, { recursive: true, force: true })
for (const w of warnings) console.log('warn:', w)
if (problems.length) { console.error([...new Set(problems)].join('\n')); process.exit(1) }
process.exit(0)
