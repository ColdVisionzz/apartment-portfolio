// Builds every surface texture. Sources: assets-raw/textures/<name>.*,
// then assets-src/textures/<name>.*. Everything is seeded, so a rerun gives the same files.
import { existsSync, mkdirSync } from 'node:fs'
import sharp from 'sharp'

type RGB = [number, number, number]
const only = process.argv.slice(2)
const hex = (s: string): RGB => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)) as RGB
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))

// ---------- noise ----------
const hash = (x: number, y: number, s: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1103515245)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** Value noise. With `wrap`, it tiles every `wrap` cells. */
function noise(x: number, y: number, seed: number, wrap = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), f = (t: number) => t * t * (3 - 2 * t)
  const w = (v: number) => (wrap ? ((v % wrap) + wrap) % wrap : v)
  const at = (i: number, j: number) => hash(w(xi + i), w(yi + j), seed)
  const u = f(x - xi), v = f(y - yi)
  return mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v)
}
const fbm = (x: number, y: number, seed: number, wrap = 0) =>
  noise(x, y, seed, wrap) * .5 + noise(x * 2, y * 2, seed + 1, wrap * 2) * .3 + noise(x * 4, y * 4, seed + 2, wrap * 4) * .2
const rng = (seed: number) => { let i = 0; return (lo = 0, hi = 1) => mix(lo, hi, hash(i++, seed, 77)) }

// ---------- a small RGBA canvas measured in metres, y down ----------
class Img {
  d: Float32Array
  constructor(public w: number, public h: number, public ppm = 1, fill?: RGB) {
    this.d = new Float32Array(w * h * 4)
    if (fill) for (let i = 0; i < w * h; i++) this.d.set([...fill, 255], i * 4)
  }
  /** Blend `c` over the pixels, with alpha from fn(x, y) in metres. */
  paint(c: RGB, fn: (x: number, y: number) => number, x0 = 0, y0 = 0, x1 = this.w / this.ppm, y1 = this.h / this.ppm) {
    const p = this.ppm
    for (let y = Math.max(0, Math.floor(y0 * p)); y < Math.min(this.h, Math.ceil(y1 * p)); y++)
      for (let x = Math.max(0, Math.floor(x0 * p)); x < Math.min(this.w, Math.ceil(x1 * p)); x++) {
        const a = clamp(fn((x + .5) / p, (y + .5) / p))
        if (a <= 0) continue
        const i = (y * this.w + x) * 4, da = this.d[i + 3] / 255, oa = a + da * (1 - a)
        for (let k = 0; k < 3; k++) this.d[i + k] = (c[k] * a + this.d[i + k] * da * (1 - a)) / oa
        this.d[i + 3] = oa * 255
      }
  }
  /** A ragged stain. `ring` leaves a darker rim, like dried water. */
  blotch(x: number, y: number, rx: number, ry: number, c: RGB, a: number, seed: number, ring = 0) {
    this.paint(c, (px, py) => {
      const n = fbm(px * 14, py * 14, seed)
      const r = Math.hypot((px - x) / rx, (py - y) / ry) + (n - .5) * .9
      if (r > 1) return 0
      const body = clamp((1 - r) * 2.2)
      return a * (ring ? mix(body * .45, 1, clamp(1 - Math.abs(r - .9) / .1) * ring) : body) * mix(.65, 1, hash(px * 997 | 0, py * 997 | 0, seed))
    }, x - rx * 1.5, y - ry * 1.5, x + rx * 1.5, y + ry * 1.5)
  }
  /** Grime that runs down from (x, y) and thins out. */
  streak(x: number, y: number, len: number, wide: number, c: RGB, a: number, seed: number) {
    this.paint(c, (px, py) => {
      const t = (py - y) / len
      if (t < 0 || t > 1) return 0
      const cx = x + (noise(py * 9, 0, seed) - .5) * wide * .8
      return Math.abs(px - cx) < wide * (1 - t * .6) / 2 ? a * (1 - t) * mix(.5, 1, noise(py * 40, px * 90, seed + 3)) : 0
    }, x - wide * 2, y, x + wide * 2, y + len)
  }
  line(x0: number, y0: number, x1: number, y1: number, wide: number, c: RGB, a: number) {
    const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy, m = wide / 2 + .5 / this.ppm
    this.paint(c, (px, py) => {
      const t = clamp(((px - x0) * dx + (py - y0) * dy) / L)
      return Math.hypot(px - x0 - dx * t, py - y0 - dy * t) < m ? a : 0
    }, Math.min(x0, x1) - m, Math.min(y0, y1) - m, Math.max(x0, x1) + m, Math.max(y0, y1) + m)
  }
  rect(x: number, y: number, w: number, h: number, c: RGB, a: number, ragged = 0, seed = 1) {
    this.paint(c, (px, py) => a * (ragged ? clamp(1 - ragged + noise(px * 60, py * 60, seed) * ragged * 1.4) : 1), x, y, x + w, y + h)
  }
}

async function save(img: Img, name: string, colours: number, alphaLevels = 0) {
  const b = Buffer.alloc(img.w * img.h * 4)
  for (let i = 0; i < b.length; i++) {
    let v = img.d[i]
    if (i % 4 === 3 && alphaLevels) v = Math.round(v / 255 * alphaLevels) / alphaLevels * 255
    b[i] = clamp(Math.round(v), 0, 255)
  }
  mkdirSync('public/textures', { recursive: true })
  let s = sharp(b, { raw: { width: img.w, height: img.h, channels: 4 } })
  if (!alphaLevels) s = s.removeAlpha()
  await s.png({ palette: true, colours, dither: 0, effort: 10 }).toFile(`public/textures/${name}.png`)
}

/** Source photo as flat relative brightness around 0, lighting removed. */
async function detail(name: string, w: number, h: number, rotate = 0): Promise<Float32Array> {
  const file = ['assets-raw', 'assets-src'].flatMap(d => ['jpg', 'jpeg', 'png', 'webp'].map(e => `${d}/textures/${name}.${e}`)).find(existsSync)
  if (!file) return Float32Array.from({ length: w * h }, (_, i) => fbm((i % w) / w * 8, Math.floor(i / w) / h * 8, 5, 8) * 2 - 1)
  const src = await sharp(file).rotate(rotate).resize(w, h, { fit: 'fill', kernel: 'cubic' }).greyscale().raw().toBuffer()
  const low = await sharp(file).rotate(rotate).resize(w, h, { fit: 'fill' }).greyscale().blur(w / 6).raw().toBuffer()
  const out = Float32Array.from(src, (v, i) => v - low[i])
  const dev = Math.sqrt(out.reduce((s, v) => s + v * v, 0) / out.length) || 1
  return out.map(v => clamp(v / dev / 2.5, -1, 1))
}
/** Tint the photo detail to our palette. `amt` is contrast in 0..255 steps. */
async function surface(name: string, w: number, h: number, ppm: number, base: string, amt: number, dirt: number, rotate = 0, seed = 11) {
  const d = await detail(name, w, h, rotate), c = hex(base), img = new Img(w, h, ppm, c)
  for (let i = 0; i < w * h; i++) {
    const x = i % w, y = Math.floor(i / w)
    const n = (fbm(x / w * 6, y / h * 6, seed, 6) - .5) * 2 * dirt + (hash(x, y, seed) - .5) * dirt * .5
    for (let k = 0; k < 3; k++) img.d[i * 4 + k] = c[k] * (1 + (d[i] * amt + n) / 130 * (k === 2 ? 1.12 : 1))
  }
  return img
}

// ---------- surfaces ----------
/** Pixels per metre: things close to the camera, and things seen from across the stairwell. */
const NEAR = 256, FAR = 128, COLOURS = 32
/** General dirt in the room, as a share of what the dirtiest test look had. */
const STAINS = 1 / 3
/** Light button centre from the middle of the door and the floor. Must match src/world/stairwell.ts. */
const BUTTON = { x: .585, y: 1.1 }
// Fittings on the slab in metres from its top left corner. Must match door.glb.
const FIT = { leverY: 1.05, plateX: .836, slotY: 1.35, stickerY: 1.48 }
const GRIME = hex('#2b2616'), GREY = hex('#8d8878')

async function wallpaper() {
  const size = 256, mw = size / 10, mh = size / 8 // 1.06 m of wall: two strips of 0.53 m
  const W = Math.round(mw * 4), H = Math.round(mh * 4), offset = 13
  const ink = await sharp('assets-src/textures/wallpaper.svg', { density: 300 }).resize(W, H, { fit: 'fill' }).extractChannel('alpha').raw().toBuffer()
  const g = hex('#2a4232'), p = hex('#4f6844'), img = new Img(size, size, 1, g)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const strip = x < size / 2 ? 0 : 1
    let a = 0 // box filter of the 4x ink, so every motif lands the same way on the pixel grid
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++)
      a += ink[Math.floor(((y + j / 4 + strip * offset) % mh) / mh * H) * W + Math.floor(((x + (i + .5) / 4) % mw) / mw * W)] / 255 / 16
    a = Math.round(a * 3) / 3 * 1.15 * mix(.8, 1, hash(x, y, 3)) // one flat ink that didn't take everywhere
    const n = (hash(x, y, 9) - .5) * 6 + (strip ? 2.5 : -1), i = (y * size + x) * 4
    for (let k = 0; k < 3; k++) img.d[i + k] = mix(g[k], p[k], a) + n
    if (x % (size / 2) === 0) for (let k = 0; k < 3; k++) img.d[i + k] *= .77 // the joint: a hairline, one texel
  }
  await save(img, 'wallpaper', COLOURS)
}

/** Small tiling surfaces. `m` is metres per repeat and must match `tile` in src/engine/assets.ts. */
const tiling = (name: string, m: number, base: string, amt: number, dirt: number, opts: { src?: string; ppm?: number; extra?: (img: Img) => void } = {}) => async () => {
  const ppm = opts.ppm ?? NEAR, n = Math.round(m * ppm), img = await surface(opts.src ?? name, n, n, ppm, base, amt, dirt)
  opts.extra?.(img)
  await save(img, name, COLOURS)
}

/** The slab front, 0.90 x 2.05 m, wear at its real place. Flat and calm: no edge shading, nothing black. */
async function door() {
  const ppm = FAR, w = Math.round(.9 * ppm), h = Math.round(2.05 * ppm), r = rng(21), th = Math.round(w * 1.6)
  const d = await detail('door', w, th), c = hex('#7a634a'), img = new Img(w, h, ppm, c)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = d[(y % th) * w + x] * 10 + (fbm(x / ppm * 3, y / ppm * 3, 4) - .5) * 14 + (hash(x, y, 2) - .5) * 4
    for (let k = 0; k < 3; k++) img.d[(y * w + x) * 4 + k] = c[k] * (1 + v / 110)
  }
  // Older name plate: paler wood with no hard edge, and glue that was dragged when it came off.
  const inset = (x: number, y: number) => Math.min(x - .325, .575 - x, y - .365, .46 - y) + (fbm(x * 22, y * 22, 3) - .5) * .022
  img.paint(hex('#927859'), (x, y) => .42 * clamp(inset(x, y) / .02), .3, .34, .6, .49)
  const glue = (x: number, y: number, len: number, wide: number, tilt: number, a: number, seed: number) => img.paint(hex('#a08a69'), (px, py) => {
    const t = (px - x) / len, off = py - y - tilt * (px - x) - (noise(px * 30, 0, seed) - .5) * wide
    return t < 0 || t > 1 ? 0 : a * clamp((1 - Math.abs(off) / wide) * 1.8) * Math.min(1, t * 5, (1 - t) * 3) * clamp(noise(px * 45, py * 110, seed + 1) * 2.2 - .5)
  })
  glue(.35, .388, .15, .012, .14, .7, 11); glue(.5, .381, .05, .007, -.25, .5, 13); glue(.342, .437, .05, .009, -.3, .6, 15); glue(.43, .426, .12, .016, .1, .7, 17)
  // Hands around the lever, then keys that missed, always clear of the lever itself.
  img.blotch(FIT.plateX - .05, FIT.leverY - .02, .13, .19, GRIME, .13, 7)
  for (let i = 0; i < 16; i++) { const x = r(.77, .885), y = FIT.leverY + r(.05, .13); img.line(x, y, x + r(-.02, .02), y + r(.005, .03), .001, hex('#a98f6c'), r(.3, .6)) }
  for (let i = 0; i < 7; i++) { const x = r(.8, .872), y = .845 + r(.02, .05); img.line(x, y, x + r(-.012, .012), y + r(.004, .02), .001, hex('#a98f6c'), r(.3, .5)) } // the round lock
  // Shoes along the bottom 15 cm: soft grey rubs.
  img.paint(GREY, (x, y) => clamp((y - 1.86) / .19) * .3 * mix(.5, 1, noise(x * 22, y * 30, 8)))
  // Each one is a toe dragged along the wood: wide, soft, a little bent.
  for (let i = 0; i < 9; i++) {
    const x = r(.1, .8), y = r(1.92, 2.01), half = r(.05, .1), wide = r(.014, .026), bend = r(-3, 3), tilt = r(-.12, .12), a = r(.45, .7)
    img.paint(i % 3 ? hex('#a09b8b') : hex('#5c564b'), (px, py) => {
      const u = px - x, q = Math.hypot(u / half, (py - y - tilt * u - bend * u * u) / wide)
      return q < 1 ? a * (1 - q * q) * mix(.45, 1, fbm(px * 25, py * 60, 50 + i)) : 0
    }, x - half, y - .07, x + half, y + .07)
  }
  // Fingers and wet post round the slot.
  img.blotch(.45, FIT.slotY - .02, .2, .08, GRIME, .14, 9)
  for (let i = 0; i < 5; i++) img.streak(r(.33, .58), FIT.stickerY + .03, r(.08, .28), r(.01, .02), GRIME, .16, 30 + i)
  // Edges rubbed pale.
  img.paint(hex('#a08763'), (x, y) => (Math.min(x, .9 - x) < .01 ? .35 * noise(y * 12, x * 90, 6) : 0))
  await save(img, 'door', COLOURS)
}

/** Over the front of the door frame, 1.024 x 2.114 m, origin top left. Paint worn at hand height, scuffed at the foot. */
async function wearFrame() {
  const W = 1.024, H = 2.114, img = new Img(Math.round(W * FAR), Math.round(H * FAR), FAR), r = rng(71), bare = hex('#8a7452')
  const on = (x: number, y: number) => (x < .068 || x > W - .068 || y < .068 ? 1 : 0)
  img.paint(GRIME, (x, y) => on(x, y) * .3 * clamp(1 - Math.abs(y - 1.08) / .32) * noise(x * 60, y * 25, 3) * (x > .5 ? 1 : .5))
  img.paint(bare, (x, y) => on(x, y) * (noise(x * 70, y * 18, 4) > .5 + Math.abs(y - 1.06) * 1.5 + (x > .5 ? 0 : .12) ? .75 : 0)) // rubbed through
  img.paint(GREY, (x, y) => on(x, y) * clamp((y - 1.9) / .2) * .5 * noise(x * 40, y * 30, 5))
  for (let i = 0; i < 22; i++) { const x = r() > .5 ? r(.01, .06) : r(W - .06, W - .01), y = r(.15, 2.05); img.line(x, y, x + r(-.006, .006), y + r(.004, .03), .002, r() > .5 ? bare : GREY, r(.3, .7)) }
  for (let i = 0; i < 7; i++) { const x = r() > .5 ? r(.012, .058) : r(W - .058, W - .012); img.streak(x, r(0, .4), r(.2, .6), .012, hex('#7b6b46'), .3, 80 + i) }
  await save(img, 'wear-frame', COLOURS, 7)
}

/** Two-tone paint, 2.6 m square, the line at 1.4 m. Only the grain tiles, stains are in the wear layer. */
async function stairwellWall() {
  const n = Math.round(2.6 * FAR), low = hex('#cdba90'), high = hex('#ddd3bb'), line = 1.2
  const img = await surface('stairwell-wall', n, n, FAR, '#ddd3bb', 4, 3.2)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (y / FAR > line + .012) for (let k = 0; k < 3; k++) { const i = (y * n + x) * 4 + k; img.d[i] = img.d[i] / high[k] * low[k] }
  img.rect(0, line - .012, 2.6, .024, hex('#4a3c28'), .92, .12)
  await save(img, 'stairwell-wall', COLOURS)
}

/** Speckled stone: photo grain plus chips in four tones. */
const chips = (img: Img) => {
  const r = rng(5), tones = [hex('#d6ccb2'), hex('#5d5544'), hex('#7d6a4c'), hex('#efe7d2')], w = img.w
  for (let i = 0; i < w * w * .2; i++) { const j = (Math.floor(r(0, w)) * w + Math.floor(r(0, w))) * 4, c = tones[Math.floor(r(0, 4))], a = r(.25, .45); for (let k = 0; k < 3; k++) img.d[j + k] = mix(img.d[j + k], c[k], a) }
}

/** Stains on the back wall, 4.6 x 2.5 m, one unique layer. x from the left corner, y from the ceiling. */
async function wearRoom() {
  const ppm = NEAR / 1.06, img = new Img(Math.round(4.6 * ppm), Math.round(2.5 * ppm), ppm), r = rng(31)
  const pale = hex('#6d7a58'), wet = hex('#6b6238')
  img.paint(pale, (x, y) => { const q = Math.hypot((x - 1.95) / 1.25, (y - 1.15) / 1.1) + (fbm(x * 3, y * 3, 3) - .5) * .35; return q < 1 ? (1 - q) * .75 * mix(.8, 1, hash(x * 999 | 0, y * 999 | 0, 1)) : 0 })
  // Where a picture hung: the paper kept its colour, dust drew the outline.
  img.rect(2.86, .86, .32, .43, hex('#4a6647'), .24, .15, 4)
  img.line(2.86, 1.29, 3.18, 1.29, .005, GRIME, .53); img.line(2.86, .86, 2.86, 1.29, .004, GRIME, .43); img.line(3.18, .86, 3.18, 1.29, .004, GRIME, .43)
  img.blotch(3.02, .83, .008, .008, hex('#16130e'), .9, 2)
  // Water from upstairs, dried twice.
  img.blotch(3.75, .12, .5, .36, wet, .55, 12, 1); img.blotch(3.62, .1, .3, .22, wet, .5, 13, 1)
  for (let i = 0; i < 9; i++) img.streak(r(3.3, 4.2), r(.1, .35), r(.4, 1.3) * .86, r(.012, .035), wet, .4, 40 + i)
  // Hands, hair and years at the desk.
  img.blotch(3.72, 1.52, .42, .24, GRIME, .4, 17); img.blotch(4.1, 1.42, .2, .26, GRIME, .28, 18); img.blotch(2.72, 1.62, .2, .16, GRIME, .36, 19)
  for (let i = 0; i < 26; i++) img.blotch(r(.2, 4.5), r(.2, 2.2), r(.05, .22), r(.05, .2), [GRIME, pale, wet][Math.floor(r(0, 3))], r(.2, .42) * STAINS, 100 + i)
  for (let i = 0; i < 34; i++) img.streak(r(.1, 4.5), r(0, 1.2), r(.3, 1.1), r(.01, .03), GRIME, r(.25, .5) * STAINS, 140 + i)
  await save(img, 'wear-room', 64, 15)
}

/** Desk top, 1.40 x 0.65 m, back edge up. */
async function wearDesk() {
  const img = new Img(Math.round(1.4 * NEAR), Math.round(.65 * NEAR), NEAR), r = rng(41), COFFEE = hex('#6a4a26')
  const ring = (x: number, y: number, a: number, s: number) => img.paint(COFFEE, (px, py) => { const e = Math.abs(Math.hypot(px - x, py - y) - .04); return e < .003 + 1 / NEAR / 2 && noise(px * 50, py * 50, s) > .32 ? a : 0 })
  // Years of sleeves rubbed the middle pale, dust stayed at the back.
  img.paint(hex('#dccfae'), (x, y) => { const q = Math.hypot((x - .55) / .55, (y - .5) / .28) + (fbm(x * 5, y * 5, 3) - .5) * .5; return q < 1 ? (1 - q) * .5 : 0 })
  ring(.92, .43, .25, 1); ring(.6, .5, .27, 2); ring(.64, .47, .2, 3)
  ring(.2, .4, .25, 4); img.blotch(.4, .5, .12, .06, COFFEE, .45 * STAINS, 6, 1)
  for (let i = 0; i < 12; i++) img.blotch(r(0, 1.4), r(.05, .65), r(.03, .16), r(.02, .08), GRIME, .3 * STAINS, 50 + i)
  img.rect(0, 0, 1.4, .02, GRIME, .5, .8, 3)
  for (let i = 0; i < 26; i++) { const x = r(.02, 1.35), y = r(.08, .62); img.line(x, y, x + r(-.09, .09), y + r(-.02, .02), .001, r() > .5 ? hex('#9c8a62') : hex('#ece2c4'), r(.25, .5)) }
  img.blotch(.72, .6, .4, .09, GRIME, .22, 9)
  await save(img, 'wear-desk', 48, 15)
}

/** Stairwell wall around the door, 5.2 x 2.6 m, door opening centred at x = 2.6. */
async function wearStairwell() {
  const img = new Img(Math.round(5.2 * FAR), Math.round(2.6 * FAR), FAR), r = rng(51)
  for (let i = 0; i < 15; i++) img.streak(r(.1, 5.1), r() > .5 ? 0 : 1.21, r(.2, 1) * .7, r(.015, .05), hex('#6d5e3a'), .24, 20 + i)
  for (let i = 0; i < 11; i++) { const x = r(.1, 5.1), y = r(1.4, 2.5); img.line(x, y, x + r(-.25, .25), y + r(-.04, .04), .004, r() > .4 ? hex('#6b6350') : hex('#e2d9bd'), r(.2, .45)) }
  img.rect(0, 2.42, 5.2, .18, GRIME, .2, .9, 6) // mop line
  img.blotch(BUTTON.x + 2.6, 2.6 - BUTTON.y, .1, .12, GRIME, .24, 3) // fingers that missed the light button
  await save(img, 'wear-stairwell', COLOURS, 7)
}

/** Finger grease and rub marks for moulded parts, wrapped so the repeat has no joint. */
const smudge = (img: Img) => {
  const m = img.w / img.ppm, r = rng(63)
  for (let i = 0; i < 7; i++) { const x = r(0, m), y = r(0, m), q = r(.05, .16) * m, a = r(.14, .36), c = i % 3 ? GRIME : hex('#e0d6b8'); for (const dx of [-m, 0, m]) for (const dy of [-m, 0, m]) img.blotch(x + dx, y + dy, q, q * .7, c, i % 3 ? a : a * .5, 7) }
  for (let i = 0; i < 8; i++) { const x = r(.1, .8) * m, y = r(.1, .9) * m; img.line(x, y, x + r(-.1, .1) * m, y + r(-.06, .06) * m, .001, i % 2 ? GRIME : hex('#d8cca8'), .35) }
}
const grid = (img: Img) => { for (const t of [0, .6]) { img.rect(t, 0, .012, 1.2, hex('#6e6954'), .8); img.rect(0, t, 1.2, .012, hex('#6e6954'), .8) } }
/** Pressed wood: short chips in four browns. */
const splinters = (img: Img) => {
  const m = img.w / img.ppm, r = rng(8)
  for (let i = 0; i < 260; i++) { const x = r(0, m), y = r(0, m); img.line(x, y, x + r(-.014, .014), y + r(-.006, .006), .001, [hex('#d3b27c'), hex('#8a6438'), hex('#b98f58'), hex('#6d4c2a')][i % 4], .7) }
}
/** Ribbed rubber, 0.60 m wide and one piece: a groove every 3 cm (4 px), worn pale where two feet land. */
const ribs = (img: Img) => {
  for (const [x, y] of [[.2, .21], [.405, .19]]) img.paint(hex('#e2dcc8'), (px, py) => { const q = Math.hypot((px - x) / .085, (py - y) / .15) + (fbm(px * 16, py * 16, 6) - .5) * .5; return q < 1 ? clamp((1 - q) * 1.5) * .8 : 0 })
  img.paint(hex('#3f3d36'), x => (Math.floor(x * img.ppm + .01) % 4 === 0 ? .62 : 0))
  for (let i = 0; i < 90; i++) img.d.set(hex('#7d786a'), Math.floor(hash(i, 2, 3) * img.w * img.h) * 4) // grit
}
/** Cheap white mug. The picture is the lathe of mug.py unrolled: x runs once around it, y goes from the inside bottom up over the rim and down to the foot. */
const glaze = (img: Img) => {
  const TEA = hex('#a08a55'), CLAY = hex('#7d6248')
  img.rect(0, 0, .25, .034, hex('#3a2416'), .93, .15, 4) // dried coffee
  img.paint(hex('#3a2416'), (x, y) => (y < .034 + noise(x * 40, 0, 8, 10) * .014 ? .8 : 0), 0, .034, .25, .05)
  img.paint(TEA, (x, y) => mix(.5, .2, (y - .034) / .084) * mix(.6, 1, noise(x * 60, y * 60, 5, 15)), 0, .034, .25, .118)
  img.paint(TEA, (x, y) => (y < .121 + noise(x * 32, 0, 6, 8) * .009 ? .3 : 0), 0, .117, .25, .131) // rim, and where the lips went
  img.rect(0, .211, .25, .039, hex('#b9a27c'), .9, .1, 7) // foot without glaze
  img.rect(CHIP - .004, .1165, .008, .0075, CLAY, .95); img.rect(CHIP, .124, .004, .004, CLAY, .8)
}
/** Around the rim, metres. Faces the visitor. */
const CHIP = .182

const flat = { src: 'plastic' }
const jobs: Record<string, () => Promise<void>> = {
  wallpaper, door, 'wear-frame': wearFrame, 'stairwell-wall': stairwellWall, 'wear-room': wearRoom, 'wear-desk': wearDesk, 'wear-stairwell': wearStairwell,
  'stairwell-floor': tiling('stairwell-floor', .5, '#a59b85', 6, 4, { ppm: FAR, extra: chips }),
  lino: tiling('lino', 1, '#b5a37c', 5, 5, { ppm: FAR }),
  ceiling: tiling('ceiling', 1.2, '#a8a28a', 5, 5, { ppm: FAR, extra: grid }),
  laminate: tiling('laminate', .5, '#cdbd96', 3, 3, flat),
  chipboard: tiling('chipboard', .25, '#a9814e', 6, 10, { ...flat, extra: splinters }),
  mat: tiling('mat', .6, '#9a9584', 4, 8, { ...flat, ppm: 80 / .6, extra: ribs }),
  mat_border: tiling('mat_border', .5, '#66614f', 5, 5, flat),
  lamp: tiling('lamp', .25, '#b0662c', 6, 6, flat),
  plastic: tiling('plastic', .5, '#cdc29e', 11, 5, { extra: smudge }),
  edging: tiling('edging', .5, '#5a3c26', 7, 6, flat),
  steel: tiling('steel', .5, '#aaa695', 8, 5, flat),
  chair: tiling('chair', .5, '#5e4632', 14, 5, { ...flat, extra: smudge }),
  frame: tiling('frame', .5, '#cfc8b4', 4, 5, flat),
  screen: tiling('screen', .5, '#23271f', 6, 5, flat),
  mug: tiling('mug', .25, '#e9e6da', 1.5, 1.5, { ...flat, extra: glaze }),
}
for (const [name, run] of Object.entries(jobs)) {
  if (only.length && !only.includes(name)) continue
  await run()
  console.log('textures:', name)
}
