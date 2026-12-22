// npm run shots: builds to a private folder, serves it and photographs every view, outline and held side.
// Flags: --only=door|cereal, --edges (only checks that no camera sees the edge of the set)
import { mkdirSync, rmSync } from 'node:fs'
import { chromium, type Page } from '@playwright/test'
import { build, preview } from 'vite'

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
  page.on('console', m => { if (m.type() === 'error') problems.push(`${name}: console ${m.text()}`); if (m.type() === 'warning' && !/GPU stall|GL Driver/.test(m.text())) warnings.add(m.text()) })
  page.on('pageerror', e => problems.push(`${name}: ${e.message}`))
  page.on('requestfailed', r => problems.push(`${name}: failed ${r.url()}`))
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
async function pool(jobs: (() => Promise<void>)[], n = 6) { await Promise.all(Array.from({ length: n }, async () => { for (let j; (j = jobs.shift());) await j() })) }

const views = ['door', 'cereal'].filter(v => !only || v === only)
if (flag('edges')) {
  // The clear colour is magenta, so a single magenta pixel means the set has an edge in view.
  const cases = views.flatMap(v => [[412, 915], [1440, 900], [1680, 720]].flatMap(([w, h]) => [-12, 0, 12].map(lean => ({ v, w, h, lean, near: false }))))
  await pool([...cases, ...cases.filter(c => c.v === 'door').map(c => ({ ...c, near: true }))].map(({ v, w, h, lean, near }) => async () => {
    const name = `${v}${near ? '-close' : ''}-${w}x${h}-lean${lean}`, { page } = await open(name, w, h, `edges=1&lean=${lean}`, v)
    if (near) await page.evaluate(() => window.__STAGE!.activate('slot'))
    const { magenta } = await canvasPixels(page)
    if (magenta) problems.push(`${name}: set edge visible (${magenta} px)`)
    await page.close()
  }))
  console.log('set-edge check done')
} else {
  mkdirSync(dir, { recursive: true })
  type Shot = { name: string; v: string; query?: string; size: readonly [number, number]; near?: boolean }
  const [big, phone] = sizes, held: [string, number, number][] = [['front', 0, 0], ['back', 180, 0], ['right', -90, 0], ['left', 90, 0], ['top', 0, 90], ['bottom', 0, -90], ['back-turned-25', 205, 0]]
  const list: Shot[] = [
    ...['door', 'cereal'].flatMap(v => sizes.flatMap(size => ['day', 'night'].map(t => ({ name: `${v}-${t}`, v, query: `time=${t}`, size })))),
    ...sizes.flatMap(size => [{ name: 'door-hover-cv', v: 'door', query: 'hover=cv', size }, { name: 'cereal-hover', v: 'cereal', query: 'hover=cereal', size }, { name: 'door-close', v: 'door', size, near: true }]),
    ...['slot', 'handle', 'light'].map(id => ({ name: `door-hover-${id}`, v: 'door', query: `hover=${id}`, size: big })),
    ...held.flatMap(([side, x, y]) => (side === 'front' || side === 'back' ? [big, phone] : [big]).map(size => ({ name: `cereal-held-${side}`, v: 'cereal', query: `hold=cereal&turn=${x},${y}`, size }))),
  ]
  await pool(list.filter(s => views.includes(s.v)).map(({ name, v, query = '', size: [w, h], near }) => async () => {
    const full = `${name}-${w}x${h}`, { page } = await open(full, w, h, query, v)
    if (near) await page.evaluate(() => window.__STAGE!.activate('slot'))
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
