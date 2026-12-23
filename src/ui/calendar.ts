import { monthBefore, type Activity } from '../../server/days'
import { holidays } from '../content/holidays'
import type { Stage } from '../types'

// The wall calendar's sheet: a cat for every month, filled in by hand. Units of the model's sheet, 512 x 768.
// The lowest 46 stay bare, because the back of the paper and the months under it borrow their paper from there.
const W = 512, H = 768, FINE = 2, INK = '#2b2a26', PAPER = '#ded5b8', RED = '#96392b', PEN = '#26428f'
const TOP = 260, LEFT = 20, CELL = 472 / 7, GRID = 340, FOOT = 662 // where the photo ends, and where the weeks begin and end
const NAME = 'Tolv missar', HOLE = [264.5, 21.3] // twelve kitties, or twelve misses. The hole is under the nail, which borrows its colour from there

/** What each month is printed with: two inks, a small ornament, and where it is strewn over the photo, clear of the cat: x, y, size. */
type Print = { ink: string; other: string; mark: keyof typeof MARKS; at: [number, number, number][] }
/** Drawn round 0,0, about 1 from the middle to the edge. */
const MARKS = {
  flake: 'M0-1V1M-.87-.5L.87.5M-.87.5L.87-.5M-.25-.85L0-.6L.25-.85M-.25.85L0 .6L.25.85M-.86-.21L-.52-.3L-.61-.64M.86.21L.52.3L.61.64M-.86.21L-.52.3L-.61.64M.86-.21L.52-.3L.61-.64',
  heart: 'M0 .9C-1.5-.1-.9-1 -.4-.85C-.1-.8 0-.5 0-.4C0-.5 .1-.8 .4-.85C.9-1 1.5-.1 0 .9Z',
  drop: 'M0-1C.2-.5 .62 0 .62 .4A.62 .6 0 1 1-.62 .4C-.62 0-.2-.5 0-1Z',
  leaf: 'M-.8 .8C-1-.4-.2-1 .9-.9C1 .2 .4 1-.6 .6ZM-1 1L.3-.3',
  flower: 'M0-.2C-.6-1.3 .6-1.3 0-.2C1-1 1.4 .1 0 0C1.2 .5 .5 1.3 0 .1C-.5 1.3-1.2 .5 0 0C-1.4 .1-1-1 0-.2Z',
  sun: 'M.5 0A.5 .5 0 1 1-.5 0A.5 .5 0 1 1 .5 0ZM0-.7V-1M0 .7V1M-.7 0H-1M.7 0H1M-.5-.5L-.72-.72M.5-.5L.72-.72M-.5 .5L-.72 .72M.5 .5L.72 .72',
  star: 'M0-1L.24-.31L.95-.31L.38 .12L.59 .81L0 .4L-.59 .81L-.38 .12L-.95-.31L-.24-.31Z',
  apple: 'M0-.35C.3-.75 1-.6 .9 .1C.8 .7 .4 1.05 0 .85C-.4 1.05-.8 .7-.9 .1C-1-.6-.3-.75 0-.35ZM0-.35C0-.7 .1-.9 .3-1',
}
const PRINTS: Print[] = [
  { ink: '#2f5a80', other: '#f1f4f2', mark: 'flake', at: [[44, 40, 17], [118, 66, 10], [22, 118, 9], [430, 34, 14], [484, 82, 10], [396, 88, 8]] },
  { ink: '#a02a40', other: '#f0b3b0', mark: 'heart', at: [[34, 34, 15], [92, 66, 9], [28, 96, 8], [134, 26, 7]] },
  { ink: '#8c5512', other: '#f5d77c', mark: 'sun', at: [[462, 44, 24], [404, 84, 11], [30, 36, 12]] },
  { ink: '#46701f', other: '#e4edb0', mark: 'leaf', at: [[36, 34, 14], [120, 70, 9], [150, 28, 12], [452, 40, 15], [482, 116, 10]] },
  { ink: '#2c6a44', other: '#f3b9c4', mark: 'flower', at: [[30, 36, 16], [34, 208, 13], [486, 40, 14], [474, 150, 11]] },
  { ink: '#7a3d72', other: '#f4e58a', mark: 'flower', at: [[34, 34, 15], [104, 62, 11], [410, 36, 12], [474, 84, 15]] },
  { ink: '#1c6a9c', other: '#f9dc6a', mark: 'sun', at: [[52, 52, 28]] },
  { ink: '#a34e1e', other: '#f7cf62', mark: 'sun', at: [[460, 44, 25], [366, 60, 12]] },
  { ink: '#9a3322', other: '#e2574a', mark: 'apple', at: [[478, 40, 17], [430, 76, 11], [30, 226, 14]] },
  { ink: '#9c4413', other: '#eda04a', mark: 'leaf', at: [[40, 38, 18], [116, 80, 12], [48, 132, 10], [440, 40, 16], [482, 108, 11]] },
  { ink: '#3f5c6c', other: '#527f9b', mark: 'drop', at: [[24, 34, 11], [66, 78, 8], [30, 134, 12], [96, 26, 9], [78, 180, 10], [22, 214, 8], [470, 40, 9], [488, 108, 11]] },
  { ink: '#2b6440', other: '#f3dd85', mark: 'star', at: [[36, 36, 15], [96, 28, 8], [30, 90, 8]] },
]

type Point = [number, number]
type Glyph = { w: number; lines: Point[][] }
const glyph = (w: number, ...lines: Point[][]): Glyph => ({ w, lines })
/** One person's hand: the lines a ballpoint makes, 1 high, y down. Everything written on the sheet is made of these. */
const HAND: Record<string, Glyph> = {
  0: glyph(.6, [[.34, .02], [.1, .16], [.04, .6], [.2, .97], [.46, .9], [.57, .5], [.48, .12], [.26, .04]]),
  1: glyph(.42, [[.08, .28], [.34, .02]], [[.34, .02], [.31, .5], [.3, 1]]),
  2: glyph(.6, [[.06, .22], [.2, .03], [.46, .06], [.5, .3], [.3, .62], [.04, .96]], [[.04, .96], [.3, .92], [.6, .97]]),
  3: glyph(.56, [[.08, .1], [.32, .01], [.5, .16], [.42, .38], [.2, .47]], [[.2, .47], [.48, .54], [.54, .78], [.32, .99], [.04, .9]]),
  4: glyph(.62, [[.32, .02], [.2, .32], [.03, .64]], [[.03, .64], [.3, .63], [.62, .6]], [[.44, .32], [.43, .7], [.42, 1]]),
  5: glyph(.58, [[.14, .04], [.12, .2], [.1, .42]], [[.1, .42], [.36, .36], [.56, .58], [.42, .92], [.04, .94]], [[.14, .05], [.34, .04], [.55, .01]]),
  6: glyph(.56, [[.46, .02], [.16, .32], [.05, .7], [.22, .98], [.48, .86], [.46, .58], [.22, .54], [.07, .72]]),
  7: glyph(.58, [[.04, .06], [.3, .05], [.56, .03]], [[.56, .03], [.36, .45], [.24, 1]], [[.17, .5], [.48, .46]]),
  8: glyph(.58, [[.46, .12], [.22, .02], [.08, .2], [.3, .46], [.54, .74], [.34, .99], [.08, .82], [.22, .54], [.46, .28], [.47, .12]]),
  9: glyph(.56, [[.5, .16], [.24, .03], [.06, .26], [.22, .5], [.48, .34], [.52, .12]], [[.52, .12], [.48, .55], [.38, 1]]),
  '-': glyph(.5, [[.04, .56], [.24, .53], [.46, .55]]),
  c: glyph(.42, [[.38, .56], [.18, .47], [.04, .72], [.16, .98], [.42, .9]]), o: glyph(.48, [[.26, .46], [.05, .64], [.14, .97], [.36, .93], [.43, .64], [.24, .47]]),
  n: glyph(.46, [[.05, .47], [.06, .75], [.06, 1]], [[.06, .68], [.24, .46], [.38, .6], [.4, 1]]), t: glyph(.36, [[.16, .14], [.13, .8], [.22, .99], [.36, .92]], [[0, .46], [.33, .43]]),
  r: glyph(.35, [[.05, .47], [.06, .75], [.06, 1]], [[.06, .7], [.18, .49], [.35, .5]]), i: glyph(.18, [[.06, .48], [.06, .75], [.08, 1]], [[.08, .25], [.1, .29]]),
  m: glyph(.68, [[.05, .47], [.06, .75], [.05, 1]], [[.06, .68], [.2, .47], [.32, .58], [.33, 1]], [[.33, .68], [.47, .46], [.6, .6], [.62, 1]]),
  y: glyph(.46, [[.04, .47], [.07, .74], [.2, .84], [.36, .7]], [[.4, .46], [.36, .85], [.26, 1.26], [.08, 1.34], [-.02, 1.22]]),
  g: glyph(.47, [[.38, .54], [.2, .45], [.05, .66], [.12, .92], [.28, .9], [.38, .64]], [[.4, .47], [.39, .9], [.32, 1.28], [.14, 1.35], [.01, 1.24]]),
  h: glyph(.47, [[.08, .01], [.06, .5], [.05, 1]], [[.06, .7], [.24, .47], [.38, .6], [.4, 1]]),
  b: glyph(.48, [[.07, .02], [.05, .5], [.06, .97]], [[.06, .66], [.28, .5], [.43, .7], [.32, .97], [.07, .93]]),
  u: glyph(.47, [[.04, .47], [.05, .84], [.2, .99], [.37, .8]], [[.39, .47], [.38, .75], [.42, 1]]), s: glyph(.4, [[.35, .52], [.15, .46], [.08, .62], [.32, .78], [.28, .97], [.02, .93]]),
}

/** The same numbers every time for the same words, so a sheet never changes its handwriting. */
function chance(words: string) {
  let seed = 7
  for (const c of words) seed = (seed * 31 + c.charCodeAt(0)) % 2147483647
  return () => ((seed = seed * 16807 % 2147483647) - 1) / 2147483646
}

/** One line with the pen through all points, a little thicker where the hand slows down. */
function stroke(g: CanvasRenderingContext2D, p: Point[], width: number) {
  const at = (i: number) => p[Math.max(0, Math.min(p.length - 1, i))]
  let [x, y] = p[0]
  for (let i = 0; i < p.length - 1; i++) for (let k = 1; k <= 8; k++) {
    const t = k / 8, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    const [u, v] = [0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3))
    g.lineWidth = width * (.86 + .28 * Math.abs(t - .5)); g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.stroke()
    x = u; y = v
  }
}

const wide = (text: string, size: number) => [...text].reduce((w, c) => w + (c === ' ' ? .3 : HAND[c].w + .09) * size, 0)
/** Writes by hand from the left end of a line. `over` goes over it again, as for something worth noticing. */
function write(g: CanvasRenderingContext2D, text: string, x: number, base: number, size: number, width: number, rnd: () => number, over = 0) {
  const off = (much: number) => (rnd() - .5) * 2 * much, rise = off(.03)
  for (const c of text) {
    if (c === ' ') { x += .3 * size; continue }
    const k = size * (1 + off(.05)), drop = off(.03) * size
    const lines = HAND[c].lines.map(l => l.map(([u, v]): Point => [u + off(.018), v + off(.018)]))
    for (let n = 0; n <= over; n++) for (const l of lines) {
      const dx = n ? off(.035) : 0, dy = n ? off(.03) : 0
      stroke(g, l.map(([u, v]): Point => [x + (u + dx + (1 - v) * .1) * k, base + drop + (v - 1 + dy) * k + rise * x * .1]), width)
    }
    x += (HAND[c].w + .09) * k
  }
}

function strew(g: CanvasRenderingContext2D, mark: keyof typeof MARKS, fill: string, line: string, x: number, y: number, size: number) {
  g.save(); g.translate(x, y); g.rotate(((x * 7 + y * 3) % 11 - 5) * .06); g.scale(size, size); g.lineJoin = g.lineCap = 'round'
  const p = new Path2D(MARKS[mark]), open = mark === 'flake'
  g.strokeStyle = line; g.lineWidth = (open ? .34 : .22) + 1 / size; g.stroke(p)
  if (open) { g.strokeStyle = fill; g.lineWidth = .2; g.stroke(p) } else { g.fillStyle = fill; g.fill(p); g.lineWidth = .1; g.stroke(p) }
  g.restore()
}

/** The month's cat, the calendar's name, the month and the paper it is printed on. Without its photo the page is one plain colour there. */
function print(g: CanvasRenderingContext2D, name: string, year: string, p: Print, cat?: CanvasImageSource) {
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H)
  g.fillStyle = p.ink; g.fillRect(0, 0, W, TOP)
  if (cat) { g.imageSmoothingEnabled = false; g.drawImage(cat, 0, 0, W, TOP) }
  for (const [x, y, size] of p.at) strew(g, p.mark, p.other, p.ink, x, y, size)
  g.textBaseline = 'alphabetic'; g.textAlign = 'right'
  g.font = '23px "Calendar Print", Arial, sans-serif'; const tab = g.measureText(NAME).width + 38
  g.fillStyle = p.ink; g.fillRect(W - tab, TOP - 31, tab, 32); g.fillRect(0, TOP - 3, W, 4)
  g.fillStyle = PAPER; g.fillText(NAME, W - 22, TOP - 8)
  g.fillStyle = p.ink; g.font = '44px "Calendar Print", Arial, sans-serif'; g.fillText(year, W - 22, 300)
  const from = 22 + g.measureText(name).width, to = W - 22 - g.measureText(year).width
  g.textAlign = 'left'; g.fillText(name, 22, 300)
  for (const i of [-1, 0, 1]) strew(g, p.mark, p.other, p.ink, (from + to) / 2 + i * 27, 287 + (i ? 3 : -2), i ? 7 : 9)
  g.fillStyle = INK; g.beginPath(); g.arc(HOLE[0], HOLE[1], 7, 0, 7); g.fill()
}

let stains: HTMLCanvasElement | undefined
/** Damp and smoke, over print and paper alike. Made once, small and soft, because it is slow to make. */
function age(on: CanvasRenderingContext2D) {
  if (!stains) { stains = document.createElement('canvas'); stains.width = W / 4; stains.height = H / 4; dab(stains.getContext('2d')!) }
  on.save(); on.globalCompositeOperation = 'multiply'; on.drawImage(stains, 0, 0, W, H); on.restore()
}
function dab(g: CanvasRenderingContext2D) {
  const rnd = chance('stains')
  g.scale(1 / 4, 1 / 4); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H)
  for (let i = 0; i < 26; i++) { // each a cluster of faint dabs, so none shows as a circle
    const x = rnd() * W, y = rnd() * H, far = 30 + rnd() * 90, a = .012 + rnd() * .02
    for (let k = 0; k < 14; k++) {
      const u = x + (rnd() - .5) * 2 * far, v = y + (rnd() - .5) * 1.4 * far, r = 14 + rnd() * far * .8, f = g.createRadialGradient(u, v, 0, u, v, r)
      f.addColorStop(0, `rgba(140,102,44,${a})`); f.addColorStop(.5, `rgba(140,102,44,${a * .6})`); f.addColorStop(1, 'rgba(140,102,44,0)')
      g.fillStyle = f; g.fillRect(u - r, v - r, 2 * r, 2 * r)
    }
  }
}

type Sheet = { month: string; /** Contributions by date. Empty when nobody knows. */ known: Map<string, number>; today: string }
const total = (s: Sheet) => [...s.known.values()].reduce((a, b) => a + b, 0)
const dates = (month: string) => { const [y, m] = month.split('-').map(Number); return Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`) }
const WRITTEN = 'my github contributions', words = (n: number) => `${n} contribution${n === 1 ? '' : 's'}`

function draw(g: CanvasRenderingContext2D, s: Sheet, cat?: CanvasImageSource) {
  const first = new Date(`${s.month}-01`), name = first.toLocaleDateString('sv-SE', { month: 'long', timeZone: 'UTC' }), days = dates(s.month)
  g.setTransform(FINE, 0, 0, FINE, 0, 0); g.lineCap = 'butt'
  print(g, name[0].toUpperCase() + name.slice(1), s.month.slice(0, 4), PRINTS[first.getUTCMonth()], cat)
  const lead = (first.getUTCDay() + 6) % 7, weeks = Math.ceil((lead + days.length) / 7), row = Math.min(66, (FOOT - GRID) / weeks)
  g.textAlign = 'center'; g.font = '600 22px "Barlow Condensed", "Arial Narrow", Arial, sans-serif'
  ;['Må', 'Ti', 'On', 'To', 'Fr', 'Lö', 'Sö'].forEach((d, i) => { g.fillStyle = i === 6 ? RED : INK; g.fillText(d, LEFT + (i + .5) * CELL, GRID - 12); g.fillRect(LEFT + i * CELL, GRID - 3, CELL + .5, 3) })
  g.fillStyle = '#2b2a2660'
  for (let r = 1; r <= weeks; r++) g.fillRect(LEFT, GRID + r * row, 472, 1.3)
  for (let c = 1; c < 7; c++) g.fillRect(LEFT + c * CELL, GRID, 1, weeks * row)
  const place = (i: number) => ({ x: LEFT + (lead + i) % 7 * CELL, y: GRID + Math.floor((lead + i) / 7) * row })
  g.textAlign = 'left'; g.font = '600 20px "Barlow Condensed", "Arial Narrow", Arial, sans-serif'
  const free = holidays(first.getUTCFullYear())
  days.forEach((date, i) => { const { x, y } = place(i); g.fillStyle = (lead + i) % 7 === 6 || free.has(date) ? RED : INK; g.fillText(String(i + 1), x + 5, y + 19) })
  age(g)

  // From here on it is the pen.
  g.strokeStyle = PEN; g.lineCap = g.lineJoin = 'round'
  const most = Math.max(8, ...s.known.values())
  days.forEach((date, i) => {
    const { x, y } = place(i), n = s.known.get(date), rnd = chance(date), off = (much: number) => (rnd() - .5) * 2 * much
    if (n !== undefined) {
      const busy = n && Math.ceil(n / most * 3), text = n ? String(n) : '-', size = n ? Math.min(row * .47 + busy * 1.5, 45 / wide(text, 1)) : 20 // 0 nothing, 3 the busiest days
      const from = x + CELL * .6 - wide(text, size) / 2 + off(2.5), base = y + row - 8 + off(1.5) - (n ? 0 : 6)
      write(g, text, from, base, size, [1.8, 2.3, 2.8, 3.4][busy], rnd, Math.max(0, busy - 1))
      if (busy === 3) stroke(g, [[from - 3, base + 5 + off(1)], [from + wide(text, size) / 2, base + 4 + off(1)], [from + wide(text, size) + 3, base + 3 + off(1.5)]], 2.4)
    }
    if (date !== s.today) return
    // Round once and a bit further, as nobody meets their own line.
    const ring = Array.from({ length: 15 }, (_, k): Point => { const a = -2.2 + k * .5, r = .95 + k * .009; return [x + CELL / 2 + Math.cos(a) * (CELL * .55 + off(1)) * r, y + row / 2 + 1 + Math.sin(a) * (row * .55 + off(1)) * r] })
    stroke(g, ring, 2.8)
  })
  if (!s.known.size) return
  const rnd = chance(s.month), sum = String(total(s)), k = Math.min(1, 452 / (wide(WRITTEN, 31) + 16 + wide(sum, 39)))
  write(g, WRITTEN, 28, 709, 31 * k, 2.2, rnd)
  write(g, sum, 28 + (wide(WRITTEN, 31) + 16) * k, 709, 39 * k, 3, rnd, 1)
}

/** The same sheet in words, for a screen reader. */
function tell(s: Sheet) {
  const day = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })
  const title = new Date(`${s.month}-01`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }), busy = [...s.known].filter(([, n]) => n)
  return `<h2>${title}</h2>${s.today.startsWith(s.month) ? `<p>Today is ${day(s.today)}.</p>` : ''}${s.known.size ? `<p>${words(total(s))}.</p>` : ''}${busy.length ? `<ul>${busy.map(([d, n]) => `<li>${day(d)}: ${n}</li>`).join('')}</ul>` : ''}`
}

/** Paints the calendar and turns its page. `changed` gets the sheet in words, and whether last month is showing. */
export function mountCalendar(stage: Stage, changed: (text: string, back: boolean) => void) {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d')!
  canvas.width = W * FINE; canvas.height = H * FINE
  let answer: Activity | null = null, back = false, shown = '', inked = false
  const cats = new Map<string, ImageBitmap>(), coming = new Map<string, Promise<void>>()
  /** Fetches a month's cat behind everything the room needs, and not as an image, which the browser would wait for before it calls the page loaded. One that can't be had is asked for again the next time. */
  function fetchCat(month: string) {
    const n = month.slice(5)
    const get = async () => {
      try {
        const r = await fetch(`/textures/cats/${n}.png`, { priority: 'low' })
        if (!r.ok) throw new Error()
        cats.set(n, await createImageBitmap(await r.blob()))
      } catch { coming.delete(n) }
    }
    if (!coming.has(n)) coming.set(n, get())
    return coming.get(n)!.then(() => show(0))
  }
  function show(by: -1 | 0 | 1) {
    if (!answer || !inked) return
    const now = answer.today.slice(0, 7), month = back ? monthBefore(now) : now, cat = cats.get(month.slice(5))
    const sheet: Sheet = { month, today: answer.today, known: new Map(answer.days.filter(d => d.date.startsWith(month)).map(d => [d.date, d.total])) }, text = tell(sheet), key = `${month} ${text}${sheet.known.size}${!!cat}`
    if (key === shown) return
    shown = key
    draw(g, sheet, cat); stage.page(canvas, by); changed(text, back)
  }
  const letters = Promise.all(['24px "Calendar Print"', '600 20px "Barlow Condensed"'].map(f => document.fonts.load(f))).catch(() => {}).then(() => { inked = true; show(0) }) // once, when its letters are in, or can't be had
  return {
    /** New numbers, or none, or another day. Done when the sheet is painted with its cat, or it has none. */
    async set(a: Activity) { answer = a; show(0); const now = a.today.slice(0, 7); await Promise.all([letters, fetchCat(now), fetchCat(monthBefore(now))]) },
    turn() { if (!answer) return; back = !back; stage.sound.play('calendar'); show(back ? 1 : -1) },
    get back() { return back },
  }
}
