// Builds every surface texture. Sources: assets-raw/textures/<name>.*,
// then assets-src/textures/<name>.*. Everything is seeded, so a rerun gives the same files.
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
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
  img.paint(pale, (x, y) => { const q = Math.hypot((x - 1.8) / 1.25, (y - 1.15) / 1.1) + (fbm(x * 3, y * 3, 3) - .5) * .35; return q < 1 ? (1 - q) * .75 * mix(.8, 1, hash(x * 999 | 0, y * 999 | 0, 1)) : 0 })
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

/** Side walls, 5.2 x 2.5 m, same recipe as the back wall. x from the BACK corner towards the front door, y from the ceiling.
 *  The files run left to right as the visitor sees them, so the left wall is mirrored when saved. */
const wearSide = (name: string, seed: number, own: (img: Img, r: ReturnType<typeof rng>, pale: RGB, wet: RGB) => void) => async () => {
  const ppm = NEAR / 1.06, img = new Img(Math.round(5.2 * ppm), Math.round(2.5 * ppm), ppm), r = rng(seed), pale = hex('#6d7a58'), wet = hex('#6b6238')
  for (let i = 0; i < 32; i++) img.blotch(r(.1, 5.1), r(.15, 2.25), r(.05, .24), r(.05, .2), [GRIME, pale, wet][Math.floor(r(0, 3))], r(.2, .42) * STAINS, seed * 3 + i)
  for (let i = 0; i < 40; i++) img.streak(r(.1, 5.1), r(0, 1.3), r(.3, 1.1), r(.01, .03), GRIME, r(.25, .5) * STAINS, seed * 5 + i)
  img.paint(GRIME, (x, y) => clamp((y - 2.2) / .24) * .3 * fbm(x * 5, y * 9, seed)) // mop water and feet
  own(img, r, pale, wet)
  if (name === 'wear-left') { const src = img.d.slice(); for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) img.d.set(src.subarray((y * img.w + x) * 4, (y * img.w + x) * 4 + 4), (y * img.w + img.w - 1 - x) * 4) }
  await save(img, name, 64, 15)
}
const wearLeft = wearSide('wear-left', 701, (img, r, pale, wet) => {
  img.blotch(2.77, 1.5, .17, .24, GRIME, .42, 3); img.blotch(2.74, 1.42, .08, .1, GREY, .3, 4); for (let i = 0; i < 4; i++) img.streak(r(2.7, 2.86), 1.52, r(.2, .5), r(.012, .02), GRIME, .24, 710 + i) // everybody who felt for the switch
  img.rect(3.28, .74, .42, .56, hex('#4a6647'), .24, .15, 5); img.line(3.28, 1.3, 3.7, 1.3, .005, GRIME, .5); img.line(3.28, .74, 3.28, 1.3, .004, GRIME, .4); img.line(3.7, .74, 3.7, 1.3, .004, GRIME, .4) // an eighth frame once
  img.paint(pale, (x, y) => { const q = Math.hypot((x - .35) / .9, (y - 1.1) / 1) + (fbm(x * 3, y * 3, 6) - .5) * .4; return q < 1 ? (1 - q) * .38 : 0 }) // daylight from the window, sideways
  img.blotch(4.55, .1, .42, .26, wet, .42, 7, 1); for (let i = 0; i < 5; i++) img.streak(r(4.25, 4.85), r(.08, .25), r(.3, .9), r(.012, .03), wet, .34, 720 + i)
  img.blotch(4.5, 1.35, .5, .16, GRIME, .26, 8); for (let i = 0; i < 9; i++) { const x = r(3.6, 5), y = r(1.5, 2.3); img.line(x, y, x + r(-.16, .16), y + r(-.03, .03), .004, i % 3 ? hex('#1c2a20') : hex('#7d8a68'), r(.25, .45)) }
})
const wearRight = wearSide('wear-right', 803, (img, r, _pale, wet) => {
  img.blotch(1.72, 1.36, .4, .3, GRIME, .36, 3); img.blotch(1.66, 1.62, .3, .16, GRIME, .3, 4) // warm dust above the TV, for thirty years
  for (let i = 0; i < 6; i++) img.streak(r(1.25, 1.87), 1.07, r(.12, .4), r(.01, .022), GRIME, .26, 810 + i) // under the shelf
  img.blotch(.32, 1.6, .3, .2, GRIME, .3, 5); img.blotch(.06, 2.2, .12, .3, hex('#1d241a'), .4, 6); img.blotch(.05, .2, .1, .3, hex('#1d241a'), .3, 7) // desk end, and the cold corner
  img.blotch(3.05, .06, .34, .2, wet, .4, 8, 1); for (let i = 0; i < 4; i++) img.streak(r(2.8, 3.3), .1, r(.3, .8), r(.012, .028), wet, .32, 820 + i)
  for (const [x, y] of [[2.02, .62], [2.88, .95]]) { img.blotch(x, y, .009, .009, hex('#16130e'), .9, 9); img.streak(x, y, .16, .01, GRIME, .4, 10) } // nail holes
  img.blotch(4.2, 1.4, .6, .15, GRIME, .24, 11); for (let i = 0; i < 8; i++) { const x = r(2.2, 5), y = r(1.6, 2.3); img.line(x, y, x + r(-.2, .2), y + r(-.03, .03), .004, i % 3 ? hex('#1c2a20') : hex('#7d8a68'), r(.25, .45)) }
})
/** Floor, 4.6 x 5.2 m. x from the left wall, y from the back wall towards the front door, whose middle is at (2.3, 5.2). */
async function wearFloor() {
  const img = new Img(Math.round(4.6 * FAR), Math.round(5.2 * FAR), FAR), r = rng(901), RUBBED = hex('#c6baa0'), DIRT = hex('#6a5c40'), FLUFF = hex('#8b836f')
  const near = (x: number, y: number, pts: number[][]) => Math.min(...pts.slice(1).map((b, i) => { const a = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) }))
  // Where he walks: door, middle, then the desk chair or the spot in front of the TV.
  const walk = [[2.3, 5.2], [2.36, 3.9], [2.48, 2.7], [2.62, 1.7], [2.75, .95]], sit = [[2.45, 3], [2.85, 2.45], [3.2, 2.15]]
  img.paint(DIRT, (x, y) => { const q = Math.min(near(x, y, walk) / .62, near(x, y, sit) / .5) + (fbm(x * 3, y * 3, 3) - .5) * .7; return .25 * clamp(1 - Math.abs(q - .72) / .34) * mix(.6, 1, noise(x * 40, y * 40, 4)) })
  img.paint(RUBBED, (x, y) => { const q = Math.min(near(x, y, walk) / .4, near(x, y, sit) / .34) + (fbm(x * 4, y * 4, 5) - .5) * .8; return q < 1 ? clamp((1 - q) * 1.5) * .55 * mix(.7, 1, noise(x * 50, y * 50, 6)) : 0 })
  img.paint(DIRT, (x, y) => clamp(1 - Math.hypot((x - 2.3) / .75, (y - 5.2) / .7)) * .7 * fbm(x * 8, y * 8, 7)) // shoes stop here
  // Dust and fluff along the walls, thickest in the corners and under the radiator.
  img.paint(DIRT, (x, y) => { const d = Math.min(x, 4.6 - x, y); return .5 * clamp(1 - d / (.1 + .16 * fbm(x * 3, y * 3, 8))) * mix(.5, 1, noise(x * 45, y * 45, 9)) })
  img.paint(FLUFF, (x, y) => (Math.min(x, 4.6 - x, y) < .07 + .1 * noise(x * 7, y * 7, 10) && noise(x * 28, y * 28, 11) > .56 ? .6 : 0))
  // Chair legs, dragged back and forth between the window and the desk.
  for (let i = 0; i < 30; i++) {
    const cx = r(2.2, 3.35), cy = r(.35, 1.25), R = r(.25, .8), a = r(0, 6.28), len = r(.15, .5), c = i % 3 ? hex('#4c4230') : hex('#ddd3b8'), al = r(.3, .6)
    let px = cx, py = cy; for (let k = 1; k < 6; k++) { const b = a + len * k / 5 / R, x = cx + R * (Math.cos(b) - Math.cos(a)), y = cy + R * (Math.sin(b) - Math.sin(a)); img.line(px, py, x, y, .004, c, al); px = x; py = y }
  }
  for (let i = 0; i < 26; i++) { const x = r(.3, 4.3), y = r(.9, 5), a = r(0, 6.28), l = r(.04, .16); img.line(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, .004, i % 3 ? hex('#5b503a') : hex('#ddd3b8'), r(.25, .5)) }
  // Something heavy stood here for years: four dents and a floor that kept its colour.
  img.rect(.55, 2.2, .9, .6, hex('#bca97b'), .4, .3, 12); for (const [x, y] of [[.58, 2.23], [1.42, 2.23], [.58, 2.77], [1.42, 2.77]]) { img.blotch(x, y, .025, .025, hex('#4c4230'), .8, 13); img.blotch(x + .008, y + .012, .012, .01, hex('#d8cdaf'), .6, 14) }
  // Spills, and rust from the valve.
  img.blotch(3.3, 2.5, .16, .12, hex('#6e4f2b'), .3, 15, 1); img.blotch(1.75, 3.35, .2, .15, DIRT, .3, 16, 1); img.blotch(2.35, .14, .09, .08, RUST, .55, 17, 1); img.blotch(3.62, 3.1, .1, .08, hex('#6e4f2b'), .3, 18, 1)
  for (let i = 0; i < 24; i++) img.blotch(r(.2, 4.4), r(.2, 5), r(.06, .3), r(.05, .24), i % 2 ? DIRT : RUBBED, r(.1, .24), 920 + i)
  // The joint between two widths of lino. It has let go for eighty centimetres and catches the light.
  const sx = (y: number) => 1.62 + noise(y * 1.5, 0, 19) * .008, up = (y: number) => clamp(1 - Math.abs(y - 1.95) / .42)
  img.paint(hex('#54492f'), (x, y) => (x > sx(y) - .004 && x < sx(y) + .004 + up(y) * .02 ? mix(.55, .92, up(y)) : 0)); img.paint(hex('#ded4b6'), (x, y) => (x < sx(y) - .004 && x > sx(y) - .004 - .009 - up(y) * .022 ? mix(.2, .8, up(y)) : 0))
  img.paint(DIRT, (x, y) => { const d = x - sx(y) - .02; return d > 0 && d < .03 + .07 * up(y) ? .4 * up(y) * (1 - d / .1) + .1 : 0 })
  await save(img, 'wear-floor', 64, 15)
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

// ---------- prop atlases: one picture per prop, unique, in metres from the top left. Regions must match the uv functions in assets-src/blender/scripts/<prop>.py ----------
const INK = hex('#14110d'), DUST = hex('#8f8772'), RUST = hex('#7a4526')
/** Letters on the texel grid: nothing else survives at 256 px per metre. */
const GLYPHS: Record<string, string[]> = {
  N: ['1000001', '1100001', '1110001', '1011001', '1001101', '1000111', '1000011', '1000001'], O: ['01110', '11011', '10001', '10001', '10001', '10001', '11011', '01110'], R: ['11110', '10011', '10001', '10011', '11110', '10110', '10011', '10001'], D: ['11110', '10011', '10001', '10001', '10001', '10001', '10011', '11110'],
  V: ['10001', '10001', '10001', '11011', '01010', '01010', '01110', '00100'], I: ['1', '1', '1', '1', '1', '1', '1', '1'], S: ['01110', '11001', '10000', '11100', '00111', '00001', '10011', '01110'],
  n: ['00000', '11110', '10001', '10001', '10001'], e: ['0110', '1001', '1111', '1000', '0111'], j: ['001', '000', '001', '001', '001', '101', '010'],
}
/** Five texels high, for the 512 px per metre of the monitor's front. */
const SMALL: Record<string, string[]> = { D: ['110', '101', '101', '101', '110'], A: ['010', '101', '111', '101', '101'], T: ['111', '010', '010', '010', '010'], O: ['010', '101', '101', '101', '010'], R: ['110', '101', '110', '101', '101'] }
function write(img: Img, text: string, x: number, y: number, c: RGB, a: number, slope = 0, gap = 1) {
  let px = Math.round(x * img.ppm); const py = Math.round(y * img.ppm)
  for (const ch of text) {
    GLYPHS[ch].forEach((row, j) => [...row].forEach((on, i) => { if (on === '1') img.rect((px + i) / img.ppm, (py + j + Math.round((px + i - x * img.ppm) * slope)) / img.ppm, .9 / img.ppm, .9 / img.ppm, c, a) }))
    px += GLYPHS[ch][0].length + gap
  }
}
/** Gives part of an atlas another base colour and keeps its grain. */
function recolour(img: Img, x: number, y: number, w: number, h: number, from: string, to: string) {
  const a = hex(from), b = hex(to), p = img.ppm
  for (let j = Math.round(y * p); j < Math.min(img.h, Math.round((y + h) * p)); j++) for (let i = Math.round(x * p); i < Math.min(img.w, Math.round((x + w) * p)); i++) for (let k = 0; k < 3; k++) { const q = (j * img.w + i) * 4 + k; img.d[q] = img.d[q] / a[k] * b[k] }
}
/** Corners and edges of a panel, rubbed or dirty. */
const rim = (img: Img, x: number, y: number, w: number, h: number, wide: number, c: RGB, a: number, seed: number) =>
  img.paint(c, (px, py) => { const d = Math.min(px - x, x + w - px, py - y, y + h - py); return d < wide * mix(.4, 1.6, noise(px * 45, py * 45, seed)) ? a * mix(.4, 1, noise(px * 90, py * 90, seed + 1)) : 0 }, x, y, x + w, y + h)
const atlas = (w: number, h: number, base: string, amt: number, dirt: number, ppm = NEAR) => surface('plastic', Math.round(w * ppm), Math.round(h * ppm), ppm, base, amt, dirt)

/** TV and its stand. */
async function tv() {
  const base = '#3a312a', img = await atlas(1.06, 1.66, base, 9, 7), r = rng(201), WORN = hex('#75685a')
  // Front, 0.68 x 0.56. The glass opening is .06-.62 by .03-.46.
  img.paint(INK, (_, y) => clamp((y - .44) / .12) * .22, 0, 0, .68, .56)
  for (const x of [.0195, .6328]) for (let i = 0; i < 24; i++) { const y = .055 + i * 3 / NEAR; img.rect(x, y, .0275, 1 / NEAR, INK, .85); img.rect(x, y + 1 / NEAR, .0275, 1 / NEAR, hex('#5d5145'), .35) } // speaker slits
  img.rect(0, .4688, .68, 1 / NEAR, INK, .7); img.rect(0, .4727, .68, 1 / NEAR, hex('#6a5d50'), .5) // the joint above the strip
  write(img, 'NORDVISION', .035, .4805, hex('#bdb39a'), .9, 0, 2)
  img.rect(.335, .49, .155, .048, INK, .92); for (let i = 0; i < 4; i++) img.rect(.352 + i * .034, .503, .016, .012, hex('#4c4238'), .9) // behind the flap
  for (const [i, x] of [.513, .5475].entries()) { img.rect(x + .007, .4766, .0117, .0039, hex('#a39a84'), .75); if (!i) img.rect(x + .011, .4727, .0039, .0117, hex('#a39a84'), .75) }
  img.blotch(.634, .508, .05, .045, hex('#8a7b68'), .5, 3); img.rect(.5938, .5039, .0078, .0078, hex('#e2452c'), 1) // rubbed round the power button, and the standby light
  rim(img, 0, 0, .68, .56, .006, WORN, .75, 5)
  img.paint(DUST, (x, y) => (y > .455 && y < .468 ? .5 * noise(x * 50, y * 90, 8) : 0), .05, .45, .63, .47)
  for (let i = 0; i < 9; i++) img.blotch(r(.03, .65), r(.48, .54), r(.012, .03), r(.008, .02), GRIME, .3, 20 + i)
  for (let i = 0; i < 12; i++) { const x = r(.01, .66), y = r() > .4 ? r(.48, .55) : r(.004, .02); img.line(x, y, x + r(-.03, .03), y + r(-.004, .004), .001, WORN, .6) }
  // A label somebody gave up on: torn paper and glue left under it.
  img.rect(.008, .325, .045, .092, hex('#8c826d'), .5, .7, 6)
  // Side, 0.20 deep from the front.
  img.paint(DUST, (x, y) => clamp(1 - (y - .0) / .05) * .5 * noise(x * 60, y * 40, 2), .7, 0, .9, .06); rim(img, .7, 0, .2, .56, .005, WORN, .5, 9)
  for (let i = 0; i < 5; i++) img.streak(r(.72, .88), r(.01, .1), r(.1, .3), .014, DUST, .22, 230 + i)
  for (let i = 0; i < 6; i++) { const x = r(.72, .87), y = r(.2, .5); img.line(x, y, x + r(-.05, .05), y + r(-.02, .02), .002, WORN, .5) }
  // Top, 0.20 deep with the front edge down. Dust you could write in, thinner where hands lift it, one finger drawn through.
  img.paint(hex('#a0977f'), (x, y) => mix(.55, .9, fbm(x * 9, y * 14, 4)) * clamp((.785 - y) / .03) * mix(.8, 1, hash(x * 999 | 0, y * 999 | 0, 4)), 0, .58, .68, .78)
  img.paint(hex('#40372f'), (x, y) => (Math.abs(y - .69 - Math.sin(x * 14) * .022) < .0075 && x > .2 && x < .47 ? .75 * noise(x * 70, y * 70, 3) + .2 : 0), 0, .58, .68, .78)
  img.blotch(.09, .76, .05, .025, hex('#40372f'), .7, 31); img.blotch(.6, .755, .045, .025, hex('#40372f'), .6, 32)
  // The hump, 0.60 x 0.30: vents, then dust over them.
  for (let i = 0; i < 46; i++) if (i % 12 < 10) for (const [y, h] of [[.835, .05], [1.01, .045]]) img.rect(.02 + i * 3 / NEAR, y, 1 / NEAR, h, INK, .9)
  img.paint(DUST, (x, y) => .55 * fbm(x * 12, y * 12, 7) * mix(.6, 1, hash(x * 999 | 0, y * 999 | 0, 5)), 0, .8, .6, 1.1)
  // Small parts: cardboard, the label and its back, buttons, plain dark.
  img.rect(.7, .58, .12, .1, hex('#a3865c'), 1, .12, 3); for (let i = 0; i < 8; i++) img.rect(.7, .584 + i * .0117, .12, .0039, hex('#8c7049'), .45); img.rect(.758, .58, .004, .1, hex('#6d5535'), .8)
  img.rect(.84, .58, .046, .094, hex('#c9c0a6'), 1, .1, 4); img.rect(.844, .584, .038, .014, hex('#4d6472'), .9)
  for (const [i, c] of ['#5f8050', '#93a054', '#c0aa50', '#b98246', '#a2523c'].entries()) img.rect(.844, .605 + i * .0117, .012 + i * .0055, .0078, hex(c), .9)
  img.rect(.871, .628, .0078, .0117, INK, .8); img.blotch(.866, .63, .03, .05, hex('#a2946a'), .4, 5)
  img.rect(.9, .58, .05, .1, hex('#bdb397'), 1, .2, 6)
  img.rect(.7, .7, .2, .06, hex('#544a40'), 1, .1, 7); img.rect(.7, .7, .2, .005, hex('#8b7e6c'), .7)
  img.rect(.92, 0, .14, .56, hex('#1d1814'), 1, .15, 8)
  // Stand: dark veneer. Outside of a side 0.42 x 0.45 at (.62, .80), inside and shelves at (0, 1.12), smoked glass at (.62, 1.26).
  for (const [x, y, w, h, c, up] of [[.62, .8, .44, .45, '#4a3323', 1], [0, 1.12, .6, .54, '#2e2119', 0]] as const) {
    recolour(img, x, y, w, h, base, c)
    img.paint(INK, (px, py) => { const [a, l] = up ? [px, py] : [py, px]; return .45 * clamp(noise(a * 110 + noise(l * 5, 0, 2) * 5, l * 7, 12) * 2 - .9) }, x, y, x + w, y + h)
  }
  rim(img, .62, .8, .42, .45, .007, hex('#a07c50'), .75, 14); img.paint(GREY, (x, y) => clamp((y - 1.17) / .08) * .35 * noise(x * 40, y * 40, 6), .62, 1.1, 1.06, 1.25)
  img.paint(DUST, (x, y) => .5 * clamp((y - 1.5) / .14) * noise(x * 40, y * 40, 6), 0, 1.4, .6, 1.66)
  img.rect(.62, 1.26, .3, .39, hex('#1f201b'), 1, .08, 3)
  img.paint(hex('#5e6253'), (x, y) => { const q = x + y * .35 - 1.2; return q > 0 && q < .05 || q > .07 && q < .085 ? .4 : 0 }, .62, 1.26, .92, 1.65) // a faint streak of the window
  for (let i = 0; i < 7; i++) img.blotch(r(.85, .91), r(1.4, 1.52), .014, .012, hex('#7d7a68'), .4, 240 + i) // fingers by the edge
  img.rect(.94, 1.26, .12, .39, hex('#23211d'), 1, .3, 9) // cable
  await save(img, 'tv', 64)
}
/** Glass of a set that is off: dull, wiped once in a circle with something that wasn't clean. 0..1 over the glass. */
async function screenTv() {
  const img = await surface('plastic', 133, 100, NEAR, '#262a24', 4, 5), r = rng(211)
  img.paint(hex('#4b5145'), (x, y) => clamp(1 - Math.hypot((x - .12) / .11, (y - .09) / .08)) * .5)
  for (let i = 0; i < 9; i++) { const R = .05 + i * .012, a0 = r(0, 5); img.paint(hex('#6b6f60'), (x, y) => { const a = (Math.atan2(y - .2, x - .27) - a0 + 12.6) % 6.283; return Math.abs(Math.hypot(x - .27, y - .2) - R) < .004 && a < 2.2 ? .3 * Math.sin(a / 2.2 * 3.14) * noise(x * 90, y * 90, i) : 0 }) }
  img.paint(DUST, (x, y) => .3 * clamp(1 - Math.min(x, .52 - x, y, .39 - y) / .03) * noise(x * 60, y * 60, 3))
  await save(img, 'screen_tv', COLOURS)
}

/** Computer: monitor, tower, keyboard, mouse, note. Four batches of beige that aged apart. */
async function pc() {
  const base = '#cbbf98', img = await atlas(.96, 1.06, base, 7, 6), r = rng(301), SUN = hex('#b3924f'), SEAM = hex('#5b5139'), LIGHT = hex('#e3dcc2')
  const seam = (x: number, y: number, w: number, h: number) => { img.rect(x, y, w, 1 / NEAR, SEAM, .8); img.rect(x, y + h, w, 1 / NEAR, SEAM, .8); img.rect(x, y, 1 / NEAR, h, SEAM, .8); img.rect(x + w, y, 1 / NEAR, h + 1 / NEAR, SEAM, .8) }
  // Its shell, .36 x .36, y is depth from the front: joint, vents, dust.
  img.paint(SUN, (x, y) => .3 * fbm(x * 6, y * 6, 8), .58, 0, .94, .36); img.rect(.58, .117, .36, .0039, SEAM, .7)
  for (let i = 0; i < 26; i++) if (i % 9 < 8) img.rect(.63 + i * .0117, .18, .0039, .07, hex('#3d3626'), .85)
  img.paint(DUST, (x, y) => .55 * fbm(x * 10, y * 10, 5) * clamp(y / .05), .58, 0, .94, .36)
  // Tower front .18 x .42.
  const T = .38, box = (x: number, y: number, w: number, h: number, c: string, a = 1) => { img.rect(T + x, y, w, h, hex(c), a); seam(T + x, y, w, h) }
  img.paint(SUN, (x, y) => .2 * fbm(x * 9, y * 9, 13), T, 0, T + .18, .42)
  box(.0156, .0234, .1445, .0391, '#b99a5c', .85); img.rect(T + .0234, .043, .1289, .0039, SEAM, .8); img.rect(T + .1328, .0508, .0156, .0039, SEAM, .8); img.rect(T + .0273, .0508, .0039, .0039, hex('#6a7a3c'), 1) // the drive, bought later and yellowed harder
  box(.0156, .0664, .1445, .0391, '#d3cbb0', .8)
  box(.0312, .1172, .1016, .0234, '#c3b68e', 1); img.rect(T + .0391, .125, .0859, .0039, hex('#2a251a'), .95); img.rect(T + .1055, .1328, .0156, .0039, hex('#8c8265'), 1)
  img.rect(T + .1289, .1836, .0039, .0039, hex('#5e8a48'), 1); img.rect(T + .1289, .1953, .0039, .0039, hex('#a5702f'), 1)
  img.rect(T + .0234, .1719, .0352, .0234, hex('#7f8c8a'), .9, .1, 3); img.rect(T + .0273, .1797, .0234, .0039, hex('#d9d4c0'), .8); img.blotch(T + .05, .194, .015, .01, hex('#ddd3b4'), .9, 14) // half scraped-off sticker
  for (let i = 0; i < 11; i++) img.rect(T + .0312, .285 + i * .0117, .117, .0039, hex('#4a4230'), .8)
  img.blotch(T + .09, .2, .06, .05, GRIME, .3, 15); img.paint(GREY, (x, y) => clamp((y - .34) / .08) * .5 * noise(x * 40, y * 50, 3), T, .3, T + .18, .42); rim(img, T, 0, .18, .42, .004, GRIME, .3, 16)
  // Tower side .45 x .42 and top .18 x .45, where things have stood.
  img.paint(SUN, (x, y) => .42 * fbm(x * 4, y * 4, 21) * (x < .2 ? 1 : .6), 0, .44, .45, .86); rim(img, 0, .44, .45, .42, .006, GRIME, .3, 22)
  img.paint(GREY, (x, y) => clamp((y - .76) / .1) * .5 * noise(x * 30, y * 40, 4), 0, .7, .45, .86); for (let i = 0; i < 8; i++) { const x = r(.03, .4), y = r(.5, .82); img.line(x, y, x + r(-.07, .07), y + r(-.02, .02), .002, i % 2 ? GREY : LIGHT, .5) }
  img.paint(DUST, (x, y) => .6 * fbm(x * 9, y * 9, 24), .47, .44, .65, .89); img.rect(.5, .56, .1, .15, hex(base), .5, .3, 25)
  // Keyboard .40 x .15. Keys on a grid of 5 texels: cap, lighter top edge, dark crumbs between.
  const K = .88, k5 = 5 / NEAR, x0 = 3 / NEAR
  recolour(img, 0, K, .4, .15, base, '#c4b78f'); rim(img, 0, K, .4, .15, .004, GRIME, .35, 26)
  const key = (cx: number, cy: number, n: number, dark: boolean, tall = 1) => {
    const x = x0 + cx * k5, y = K + (4 + cy * 5) / NEAR, w = n * k5 - 1 / NEAR, h = tall * k5 - 1 / NEAR, worn = hash(cx * 7 | 0, cy, 6)
    img.rect(x - 1 / NEAR, y - 1 / NEAR, w + 2 / NEAR, h + 2 / NEAR, hex('#4a4230'), .8)
    img.rect(x, y, w, h, hex(dark ? '#a59b7c' : '#d6ccac'), 1, .06, 30); img.rect(x, y, w, 1 / NEAR, hex(dark ? '#b9af90' : '#e9e1c6'), .9); img.rect(x, y + h - 1 / NEAR, w, 1 / NEAR, hex('#94885f'), .45)
    if (n < 5) img.rect(x + 1 / NEAR, y + 1 / NEAR, (n > 1 ? 3 : 1) / NEAR, 1 / NEAR, hex('#3b372b'), worn > .85 ? .25 : .85)
    if (worn > .55) img.rect(x, y, w, h, GRIME, .14)
  }
  for (const [cx, n] of [[0, 1], [1.6, 4], [6, 4], [10.4, 4]] as const) for (let i = 0; i < n; i++) key(cx + i, 0, 1, cx === 6 || n === 1)
  for (let i = 0; i < 13; i++) key(i, 1.4, 1, false); key(13, 1.4, 1.6, true)
  key(0, 2.4, 1.4, true); for (let i = 0; i < 12; i++) key(1.4 + i, 2.4, 1, false); key(13.4, 2.4, 1.2, true)
  key(0, 3.4, 1.8, true); for (let i = 0; i < 11; i++) key(1.8 + i, 3.4, 1, false); key(12.8, 3.4, 1.8, true)
  key(0, 4.4, 2.2, true); for (let i = 0; i < 10; i++) key(2.2 + i, 4.4, 1, false); key(12.2, 4.4, 2.4, true)
  key(0, 5.4, 1.4, true); key(1.4, 5.4, 1.4, true); key(2.8, 5.4, 7, false); key(9.8, 5.4, 1.4, true); key(11.2, 5.4, 3.4, true)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) if (i < 3 || j === 0 || j === 1 || j === 3) key(15.4 + i, 1.4 + j, 1, i === 3 || j === 0, i === 3 && j ? 2 : 1)
  for (let i = 0; i < 3; i++) img.rect(x0 + (15.8 + i * 1.2) * k5, K + .0234, .0039, .0039, i ? hex('#4c4a35') : hex('#6fae55'), .9)
  for (let i = 0; i < 8; i++) img.blotch(r(.03, .36), K + r(.03, .13), r(.012, .03), r(.008, .016), GRIME, .28, 330 + i)
  // Mouse, cable.
  recolour(img, .52, .91, .07, .12, base, '#c2b58b'); img.rect(.5537, .91, .0039, .045, SEAM, .85); img.rect(.52, .953, .07, .0039, SEAM, .8); img.blotch(.555, .99, .034, .04, GRIME, .5, 42); img.blotch(.54, .93, .012, .015, GRIME, .35, 43); img.blotch(.57, .93, .012, .015, GRIME, .35, 44)
  img.rect(.72, .78, .1, .24, hex('#8f866c'), 1, .1, 46)
  img.paint(SUN, (x, y) => .2 * fbm(x * 9, y * 9, 47), .72, .44, .94, .76)
  // Underneath, `front`: twice the detail, because the `pc` camera all but touches it.
  const front = await monitorFront(base, SUN, SEAM, LIGHT), all = new Img(img.w, img.h + front.h, NEAR)
  all.d.set(img.d); all.d.set(front.d, img.d.length)
  await save(all, 'pc', 96)
}
/** Monitor front .36 x .31 at (0, 0), note .08 x .08 at (.365, 0), darkness .11 x .11 at (.365, .09). `t` counts texels: small parts are drawn on the grid, where pc.py has them standing out. */
async function monitorFront(base: string, SUN: RGB, SEAM: RGB, LIGHT: RGB) {
  const ppm = 2 * NEAR, img = await surface('plastic', 246, 161, ppm, base, 6, 4), r = rng(301)
  const t = (x: number, y: number, w: number, h: number, c: RGB | string, a = 1) => img.rect(x / ppm, y / ppm, w / ppm, h / ppm, typeof c === 'string' ? hex(c) : c, a)
  // Glass opening .04-.32 by .035-.25. Yellowed from the top, dirty low down.
  img.paint(SUN, (x, y) => mix(.34, .04, y / .31) * mix(.6, 1.2, fbm(x * 8, y * 8, 3)), 0, 0, .36, .31)
  rim(img, 0, 0, .36, .31, .004, LIGHT, .5, 4)
  img.blotch(.31, .29, .05, .03, GRIME, .3, 5); img.blotch(.02, .16, .025, .07, GRIME, .24, 6); img.blotch(.345, .1, .02, .06, GRIME, .2, 7)
  img.paint(GRIME, (x, y) => { const d = Math.max(.04 - x, x - .32, .035 - y, y - .25); return d > 0 && d < .012 ? .32 * (1 - d / .012) * noise(x * 60, y * 60, 9) : 0 }, 0, 0, .36, .31)
  for (let i = 0; i < 4; i++) img.streak(r(.03, .33), r(.0, .25), r(.03, .08), .008, GRIME, .22, 310 + i)
  /** Lit from above: light top edge, dark foot, and a shadow on whatever is behind. */
  const cap = (x: number, y: number, w: number, h: number, c: string, shadow = 2) => {
    t(x + 1, y + h, w, shadow, INK, .3); t(x, y + h, w, 1, INK, .45)
    t(x, y, w, h, c); t(x, y, w, 1, LIGHT, .85); t(x, y + 1, 1, h - 2, LIGHT, .35); t(x + w - 1, y + 1, 1, h - 1, SEAM, .35); t(x, y + h - 1, w, 1, SEAM, .6)
  }
  const well = (x: number, y: number, w: number, h: number) => { // the frame round a group of buttons, and its dark floor
    t(x, y + h, w + 1, 1, INK, .3); t(x, y, w, h, '#bdb189'); t(x, y, w, 1, LIGHT, .8); t(x, y + h - 1, w, 1, SEAM, .45); t(x + w - 1, y, 1, h, SEAM, .3)
    t(x + 2, y + 2, w - 4, h - 4, '#5f563e'); t(x + 2, y + 2, w - 4, 1, INK, .5); t(x + 1, y + h - 2, w - 2, 1, LIGHT, .4)
  }
  cap(10, 139, 28, 9, '#aca281', 1); [...'DATOR'].forEach((ch, i) => SMALL[ch].forEach((row, y) => [...row].forEach((on, x) => { if (on === '1') t(14 + i * 4 + x, 141 + y, 1, 1, '#5d5540', hash(i * 9 + x, y, 8) > .12 ? .8 : .35) }))) // a badge from nobody
  well(103, 138, 43, 12); for (let i = 0; i < 4; i++) { cap(106 + i * 10, 141, 7, 6, '#c3b78f', 1); t(108 + i * 10, 135, 3, 1, SEAM, .7); if (i % 2) t(109 + i * 10, 134, 1, 3, SEAM, .7) }
  t(149, 143, 2, 3, '#5fae4c'); t(149, 143, 1, 1, '#c4eba0'); t(149, 146, 2, 1, INK, .4); t(149, 142, 2, 1, INK, .35)
  well(153, 135, 18, 15); cap(156, 138, 12, 9, '#c3b78f', 1); img.blotch(162 / ppm, 143 / ppm, .009, .007, GRIME, .4, 45); t(162, 140, 1, 3, SEAM, .8); t(160, 141, 1, 3, SEAM, .7); t(164, 141, 1, 3, SEAM, .7); t(161, 144, 3, 1, SEAM, .7) // greasy, with the sign for power
  // The note, in felt pen.
  const N = .365, PEN = hex('#23283a'), pen = (...p: number[]) => { for (let i = 0; i + 3 < p.length; i += 2) img.line(N + p[i], p[i + 1], N + p[i + 2], p[i + 3], .0022, PEN, .92) }
  img.rect(N, 0, .08, .08, hex('#cfc070'), 1, .05, 40); img.rect(N, 0, .08, .0156, hex('#b5a557'), .45); img.blotch(N + .07, .07, .02, .02, hex('#9c8a48'), .5, 41); img.line(N + .003, .052, N + .078, .047, .001, hex('#a8984e'), .6)
  pen(.0145, .0255, .0155, .042); pen(.0155, .031, .020, .0265, .025, .027, .027, .031, .0275, .0425)
  pen(.034, .0345, .0445, .0325, .043, .0275, .039, .026, .035, .029, .0335, .036, .036, .041, .041, .0425, .046, .040)
  pen(.056, .0275, .0565, .046, .054, .0515, .050, .0525, .047, .050); pen(.0555, .0205, .0562, .0215)
  img.rect(.363, .088, .12, .12, hex('#2b271e'), 1, .1, 45)
  return img
}

/** Window, curtains, fern and radiator. */
async function windowSet() {
  const base = '#b8ad8c', W = 1.3, H = 2.14, img = await atlas(W, H, base, 6, 5), r = rng(401), BARE = hex('#a98d62'), PAINT = '#4c3625'
  // Curtain .40 x 1.45, laid out flat. Thin cotton: the weave, sun along one edge, a damp hem.
  recolour(img, 0, 0, .4, 1.45, base, '#b3a06c')
  img.paint(hex('#8a7848'), (x, y) => .2 * noise(x * 200, y * 6, 3) + .16 * noise(x * 8, y * 200, 4), 0, 0, .4, 1.45)
  img.paint(hex('#d8caa0'), x => .5 * clamp(1 - x / .16), 0, 0, .4, 1.45); img.paint(hex('#7c6a3c'), (x, y) => .4 * clamp((y - 1.28 + (fbm(x * 9, 0, 6) - .5) * .12) / .16), 0, 1.1, .4, 1.45)
  for (const y of [.03, 1.41]) img.rect(0, y, .4, .0039, hex('#6f5e36'), .55)
  img.blotch(.24, .92, .08, .11, hex('#7f6b3a'), .5, 7, 1); img.blotch(.1, 1.2, .05, .06, hex('#7f6b3a'), .4, 8, 1); img.blotch(.06, .6, .05, .1, GRIME, .22, 9)
  // Wood, painted brown: strips .08 wide, 1.5 long, y runs along the piece. Upright (.42), upright (.51), top (.60), bottom (.69).
  recolour(img, .42, 0, .35, 1.5, base, PAINT)
  img.paint(INK, (x, y) => .35 * clamp(noise(x * 120, y * 6, 12) * 2 - .8), .42, 0, .77, 1.5); img.paint(hex('#8a6a50'), (x, y) => .3 * clamp(noise(x * 90, y * 4, 14) * 2 - 1.1), .42, 0, .77, 1.5)
  for (const x of [.42, .51]) { // flaking from about a third up, worst at the sill
    img.paint(BARE, (px, py) => (fbm(px * 34, py * 14, 15) > 1.12 - .46 * clamp((py - .72) / .58) ? .6 : 0), x, .6, x + .08, 1.3); img.paint(INK, (px, py) => { const q = fbm(px * 34, py * 14, 15) - 1.12 + .46 * clamp((py - .72) / .58); return q < 0 && q > -.035 ? .5 : 0 }, x, .6, x + .08, 1.3)
  }
  // Bottom: whole paint, a little thinner where a hand opens the window. Pale chips here looked like spilled bleach.
  img.paint(hex('#6a4d35'), (x, y) => .5 * clamp(1 - Math.hypot((x - .75) / .03, (y - .5) / .16)), .69, .3, .77, .7)
  img.paint(hex('#5d5a45'), (x, y) => .5 * clamp(fbm(x * 16, y * 9, 18) * 2 - .8) * .5, .69, 0, .77, 1.5) // rot-grey below
  // Sill .17 deep, y along it. Plain paint, gone a little yellow, with dust thin on top and thicker by the frame.
  img.rect(.785, 0, .19, 1.51, hex('#d8d0b3'), 1); img.paint(hex('#c9be98'), (x, y) => .4 * fbm(x * 5, y * 2.5, 20), .785, 0, .975, 1.51)
  img.paint(hex('#b0a78c'), (x, y) => clamp((.09 - x + .79) / .09) * .3 + .1 * hash(x * 256 | 0, y * 256 | 0, 19), .785, 0, .975, 1.51)
  for (let i = 0; i < 32; i++) r() // the radiator's chips stay where they were
  // Pot, soil, stem, and two fronds: from the rib outwards, darker to lighter.
  img.rect(.985, 0, .315, .145, hex('#a5674a'), 1); img.paint(hex('#8b5239'), (x, y) => .35 * noise(x * 30, y * 40, 21), .985, 0, 1.3, .145); img.rect(.985, 0, .315, .027, hex('#b87a5a'), .8)
  img.rect(.985, .155, .125, .125, hex('#33291d'), 1, .2, 22); img.rect(1.125, .155, .07, .125, hex('#4f6b2c'), 1)
  for (const [x, dark, light] of [[1.205, '#2f6b2a', '#62a53c'], [1.255, '#3a7d2e', '#83bd4a']] as const) { img.rect(x, .155, .05, .17, hex(dark), 1); img.paint(hex(light), px => clamp((px - x - .008) / .034) * .9, x, .155, x + .05, .325) }
  img.rect(.99, .34, .1, .2, hex('#8b8778'), 1, .1, 27); img.rect(1.12, .34, .1, .2, hex('#1b1712'), 1, .1, 28) // curtain rail, darkness
  // Radiator front 1.30 x .60 at y 1.53. Thick old paint: runs, chips down to earlier colours, rust near the valve on the right.
  const Y = 1.53
  recolour(img, 0, Y, 1.3, .61, base, '#c9c1a4'); img.paint(hex('#a08f5e'), (x, y) => .3 * fbm(x * 5, y * 5, 31), 0, Y, 1.3, H)
  for (let i = 0; i < 26; i++) { const x = r(.02, 1.28), y = Y + r(.02, .4); img.streak(x, y, r(.05, .16), .012, hex('#e0d9c0'), .6, 440 + i) }
  for (let i = 0; i < 44; i++) { const x = r(.01, 1.28), y = r() > .5 ? Y + r(.0, .06) : Y + r(.3, .58), c = i % 3; img.blotch(x, y, r(.006, .016), r(.008, .024), hex('#6f6a58'), .85, 470 + i); if (c) img.blotch(x, y, .006, .008, c > 1 ? hex('#7f8f74') : RUST, .9, 520 + i) }
  img.paint(DUST, (x, y) => clamp(1 - (y - Y) / .05) * .6 * noise(x * 50, y * 60, 33), 0, Y, 1.3, Y + .06); img.paint(GRIME, (x, y) => clamp((y - Y - .45) / .15) * .4 * noise(x * 30, y * 30, 34), 0, Y + .4, 1.3, H)
  img.blotch(1.25, Y + .52, .09, .1, RUST, .85, 35); img.blotch(1.26, Y + .53, .05, .06, hex('#4d2a18'), .7, 36); for (let i = 0; i < 5; i++) img.streak(r(1.17, 1.29), Y + r(.38, .48), r(.06, .14), .012, RUST, .7, 560 + i)
  await save(img, 'window', 64)
}

/** Socket, light switch, loose skirting. And the strip light, 1.2 x .16, which should be drawn unlit. */
async function fittings() {
  const img = await atlas(.34, .3, '#cfc5a2', 6, 5), SEAM = hex('#5b5139')
  // Switch .08 square at (0, 0), socket plate .08 x .15 at (.09, 0), skirting .30 x .06 at (0, .16), darkness, dirty edge.
  img.rect(.0195, .0195, .043, .043, hex('#dcd3b4'), .7); img.rect(.0195, .0195, .043, .0039, SEAM, .6); img.rect(.0195, .0586, .043, .0039, SEAM, .8); img.rect(.0195, .0195, .0039, .043, SEAM, .6); img.rect(.0586, .0195, .0039, .043, SEAM, .6)
  img.blotch(.05, .036, .024, .026, hex('#5a5648'), .4, 3); img.blotch(.012, .06, .02, .03, hex('#5a5648'), .45, 4); rim(img, 0, 0, .08, .08, .005, GRIME, .45, 5)
  for (const y of [.0391, .1133]) { img.paint(hex('#a89e7e'), (px, py) => (Math.hypot(px - .131, py - y) < .0225 ? .9 : 0), .09, y - .04, .17, y + .04); for (const x of [.121, .1367]) img.rect(x, y - .003, .0058, .0058, hex('#17130d'), 1); img.paint(SEAM, (px, py) => (Math.abs(Math.hypot(px - .131, py - y) - .0225) < .0025 ? .7 : 0), .09, y - .04, .17, y + .04) }
  img.blotch(.14, .07, .03, .03, hex('#5a5648'), .5, 6); img.blotch(.155, .13, .02, .02, hex('#6a4a26'), .5, 7); rim(img, .09, 0, .08, .15, .005, GRIME, .45, 8)
  recolour(img, 0, .16, .34, .07, '#cfc5a2', '#cdc29e'); img.paint(GREY, (x, y) => .6 * clamp((y - .19) / .03) * noise(x * 40, y * 60, 9), 0, .16, .34, .23); rim(img, 0, .16, .3, .06, .004, hex('#8a7452'), .7, 10)
  img.rect(.19, 0, .15, .07, hex('#17130d'), 1); img.rect(0, .24, .34, .06, hex('#8f866b'), 1, .15, 11)
  await save(img, 'fittings', COLOURS)
  const s = await atlas(1.2, .2, '#e6dcae', 3, 4), glow = hex('#fbf7de'), r = rng(601)
  s.paint(glow, (x, y) => (y < .12 ? .85 * clamp(1 - Math.abs(y - .06) / .05) * clamp(Math.min(x, 1.2 - x) / .16 + .1) : 0)) // the tube behind the plastic
  s.paint(hex('#b99a4e'), (x, y) => (y < .12 ? .5 * clamp(1 - Math.min(x, 1.2 - x) / .13) + .22 * fbm(x * 7, y * 12, 5) : 0))
  for (let i = 0; i < 24; i++) s.rect(i * .05, 0, .0039, .12, hex('#c9bb85'), .45) // ribs
  const fly = (x: number, y: number) => { s.rect(x, y, .0156, .0117, INK, .92); s.rect(x + .0156, y + .0039, .0039, .0039, INK, .9); s.rect(x - .0039, y - .0039, .0039, .0039, INK, .6); s.rect(x + .0039, y + .0117, .0039, .0039, INK, .6) }
  fly(.402, .082); fly(.797, .043); for (let i = 0; i < 14; i++) s.rect(r(.05, 1.15), r(.02, .11), .0039, .0039, hex('#6d5c2e'), .7)
  s.rect(0, .12, 1.2, .08, hex('#a8a083'), 1, .1, 12); s.paint(GRIME, (x, y) => .3 * fbm(x * 8, y * 20, 13), 0, .12, 1.2, .2)
  await save(s, 'strip_light', COLOURS)
}

/** Bookcase, its books and the tape. Spines come from spines.json, which the model reads too. */
async function bookcase() {
  const base = '#cdbd96', img = await atlas(1.62, 1.9, base, 4, 4), r = rng(701), PALE = hex('#dccfac'), BOARD = hex('#9a7444')
  // Hardboard back .76 x .93 at (0, 0), used twice. Inside of a side .28 x 1.9 at (.78, 0), outside at (1.08, 0), front edge to the right of both.
  recolour(img, 0, 0, .76, .93, base, '#a3906a'); for (let i = 0; i < 9; i++) img.streak(r(.02, .74), r(0, .5), r(.15, .4), .02, GRIME, .16, 700 + i)
  for (let i = 0; i < 5; i++) img.rect(r(.03, .7), .02 + i * .18, .012, .09, hex('#8a7653'), .35, .5, 710 + i) // where books rubbed
  for (let i = 0; i < 26; i++) for (const x of [.84, 1.0]) img.rect(x, .1 + i * .064, .0039, .0039, INK, .75) // peg holes
  for (const x of [.78, 1.08]) { rim(img, x, 0, .28, 1.9, .004, BOARD, .4, 720); img.paint(GREY, (_, y) => clamp((y - 1.72) / .18) * .4 * noise(_ * 40, y * 40, 6), x, 1.7, x + .28, 1.9) }
  for (let i = 0; i < 12; i++) { const x = r(1.1, 1.3), y = r(.2, 1.8); img.line(x, y, x + r(-.05, .05), y + r(-.03, .03), .002, i % 3 ? GREY : PALE, .5) }
  img.blotch(1.2, .5, .1, .16, GRIME, .14, 731); img.blotch(1.16, 1.5, .09, .12, GRIME, .12, 732); img.rect(1.16, .62, .07, .05, PALE, .55, .3, 3); for (let i = 0; i < 3; i++) img.rect(1.16 + i * .021, .62, .012, .05, hex('#b8a67c'), .5, .5, 4) // a sticker that was scraped off
  for (const y of [.07, .435, .8, 1.165, 1.53]) img.rect(1.215, 1.9 - y, .012, .012, hex('#8d8877'), .8) // screw caps
  // A shelf from above, .76 x .26 at (0, .95), front edge down: dust where no book has slid.
  img.paint(hex('#a89d80'), (x, y) => .75 * clamp((y - 1.09) / .05) * mix(.45, 1, fbm(x * 14, y * 14, 4)) * (noise(x * 26, 0, 9) > .62 ? .25 : 1), 0, .95, .76, 1.21)
  // Front edges .76 x .02, four of them from (0, 1.22): laminate strip, more or less of it left.
  for (let k = 0; k < 4; k++) {
    const y = 1.22 + k * .02
    img.rect(0, y, .76, .02, hex('#d6c8a3'), .8); img.rect(0, y + .0156, .76, .0044, GRIME, .3)
    img.paint(BOARD, (x, py) => (noise(x * 16, k * 3, 40 + k) + (py - y) * 9 > .93 ? .95 : 0), 0, y, .76, y + .02)
  }
  img.rect(.41, 1.26, .13, .02, hex('#a8814e'), 1, .15, 8); img.rect(.41, 1.26, .0039, .02, INK, .6) // a whole piece gone, on the shelf that sags
  // Plain cloth, page edges, the tape.
  recolour(img, 1.38, 0, .24, .27, base, '#efe9da'); for (let i = 0; i < 60; i++) img.rect(1.38 + r(0, .23), r(0, .26), .0039, r(.004, .02), GREY, .3); rim(img, 1.38, 0, .24, .27, .006, PALE, .5, 741)
  for (let i = 0; i < 22; i++) img.rect(1.38, .28 + i / NEAR, .24, 1 / NEAR, hex(['#cbbb8f', '#b5a478', '#d3c59c', '#a89668'][Math.floor(r(0, 4))]), .85); img.blotch(1.5, .32, .06, .03, hex('#8f7a4c'), .3, 742)
  img.rect(1.38, .38, .24, .2, hex('#24211d'), 1, .08, 9); rim(img, 1.38, .38, .19, .11, .004, hex('#5d574c'), .6, 743) // lid .19 x .11 at (1.38, .38), spine .19 x .027 at (1.38, .5)
  for (const x of [1.421, 1.499]) { img.rect(x, .41, .034, .034, hex('#3b372f'), 1); img.rect(x + .01, .42, .014, .014, hex('#b3aa94'), .8) } img.rect(1.4, .45, .15, .032, hex('#bdb294'), .95, .1, 5)
  img.rect(1.395, .504, .16, .0195, hex('#c8bd9d'), 1, .08, 6); img.rect(1.395, .51, .16, .002, hex('#9a8b68'), .5) // a label nobody filled in
  // Spines.
  const { rows } = JSON.parse(readFileSync('assets-src/blender/scripts/spines.json', 'utf8')) as { rows: { y: number; spines: [number, number, string, string][] }[] }
  let n = 0
  for (const { y, spines } of rows) { let at = 0; for (const [wmm, hmm, colour, style] of spines) {
    const w = wmm / 1000, h = hmm / 1000, x = at, c = hex(colour), u = 1 / NEAR, seed = 760 + n++; at += w + .004
    recolour(img, x, y, w + .002, h, base, colour)
    const light = c[0] + c[1] + c[2] > 390, ink = light ? hex('#5a4a37') : hex('#bfb088')
    /** A line of lettering down the spine, too small to be a word. */
    const title = (from: number, to: number, cx: number, wide: number, a: number) => { for (let q = from; q < to; q += u) if (r() > .3) for (let i = 0; i < wide; i++) if (r() > .42) img.rect(cx + (i - wide / 2) * u, q, u, u, ink, a) }
    const mid = x + w / 2, fat = Math.max(2, Math.min(3, Math.floor(w * NEAR) - 4))
    if (style === 'text') { title(y + h * .12, y + h * r(.35, .6), mid, fat, .5); title(y + h * .76, y + h * .84, mid, 2, .4) }
    if (style === 'bands') { for (const t of [.07, .1, .84, .87]) img.rect(x, y + h * t, w, u, ink, .5); title(y + h * .22, y + h * r(.4, .62), mid, fat, .5) }
    if (style === 'label') { img.rect(x + u, y + h * .12, w - 2 * u, h * .3, hex('#c7b88f'), 1, .1, seed); for (let i = 0; i < 5; i++) for (let q = x + 2 * u; q < x + w - 3 * u; q += u) if (r() > .35) img.rect(q, y + h * .15 + i * 3 * u, u, u, hex('#443728'), .7) }
    if (style === 'cracked') { img.rect(x, y, w, h * .2, ink, .25); title(y + h * .28, y + h * r(.5, .72), mid, fat, .55); for (let i = 0; i < 3; i++) img.rect(x + r(.2, .8) * w, y + r(0, .3) * h, u * .9, h * r(.3, .6), hex('#d9cdab'), .55, .7, seed + i) }
    if (style === 'number') { img.rect(x, y + h * .06, w, h * .13, ink, .5); for (let i = 0; i < 9; i++) img.rect(mid - 1.5 * u + (i % 3) * u, y + h * .08 + Math.floor(i / 3) * u * 2, u, u, c, r() > .3 ? .9 : 0); title(y + h * .27, y + h * r(.45, .65), mid, fat, .5) }
    if (style === 'folder') {
      for (let i = 0; i < w * h * NEAR * NEAR * .3; i++) img.rect(x + r(0, w), y + r(0, h), u, u, r() > .5 ? INK : hex('#a59c82'), .22) // marbled paper
      img.rect(x + .008, y + .03, w - .016, .11, hex('#cfc3a0'), 1, .1, seed); for (let i = 0; i < 4; i++) img.rect(x + .013, y + .045 + i * .018, w - .03 - (n + i) % 3 * .008, u, hex('#5c5040'), .7, .6, seed + i)
      img.paint(INK, (px, py) => (Math.hypot(px - mid, py - y - h * .72) < .011 ? 1 : 0), x, y, x + w, y + h); img.paint(hex('#a8a493'), (px, py) => (Math.abs(Math.hypot(px - mid, py - y - h * .72) - .0125) < .002 ? .9 : 0), x, y, x + w, y + h)
      img.rect(x, y + h - .01, w, .0078, hex('#8d897b'), .8)
    }
    rim(img, x, y, w, h, .003, light ? hex('#efe6cb') : hex('#a89573'), .65, seed) // rubbed at both ends
    for (const t of [0, 1]) img.rect(x, t ? y + h - .008 : y, w, .008, light ? GRIME : hex('#b3a17c'), .35, .6, seed + 7)
  } }
  await save(img, 'bookcase', 64)
}

/** What hangs on the walls: the figurine shelf and the seven frames. */
async function hangings() {
  const base = '#bd9d6c', img = await atlas(.72, .5, base, 6, 6, 2 * NEAR), r = rng(801), GRAIN = hex('#94683a'), PALE = hex('#e0c48c')
  const grain = (y0: number, y1: number, seed: number, a: number) => img.paint(GRAIN, (x, y) => a * clamp(noise((y + .012 * noise(x * 5, y * 6, seed)) * 150, x * 3, seed) * 2.4 - 1.05), 0, y0, .72, y1)
  grain(0, .165, 1, .7); grain(.2, .36, 2, .7); grain(.43, .455, 3, .8)
  const knot = (x: number, y: number, s: number) => { img.paint(hex('#6d4422'), (px, py) => { const d = Math.hypot((px - x) / 1.6, py - y); return d < s ? .85 : d < s * 1.8 ? .3 : 0 }, x - .05, y - .05, x + .05, y + .05) }
  knot(.22, .045, .006); knot(.58, .12, .005); knot(.1, .3, .007); knot(.47, .26, .005)
  // Top .70 x .16 at (0, 0), front edge down. Dust, and a clean disc for every figurine, moved a little since last time.
  const feet = [.095, .265, .435, .605], DUSTY = hex('#a39a82')
  img.paint(DUSTY, (x, y) => mix(.6, .92, fbm(x * 16, y * 16, 5)) * mix(.8, 1, hash(x * 999 | 0, y * 999 | 0, 6)) * (feet.some((f, i) => Math.hypot(x - f, y - .08) < .042 || Math.hypot(x - f - [.007, -.004, .006, -.008][i], y - .08 - [.003, .006, -.004, .004][i]) < .04) ? .12 : 1), 0, 0, .7, .16)
  for (const f of feet) img.paint(hex('#c2baa2'), (x, y) => (Math.abs(Math.hypot(x - f, y - .08) - .0435) < .002 ? .55 * noise(x * 60, y * 60, 7) + .2 : 0), f - .05, .03, f + .05, .13)
  // Front edge .70 x .02 at (0, .17). Underside .70 x .16 at (0, .2).
  // The front is seen from half a metre: long thin year rings that hardly wander, a light arris, dirt along the bottom.
  img.paint(GRAIN, (x, y) => .65 * clamp(noise(x * 2.2, (y + .0025 * noise(x * 4, 3, 21)) * 420, 22) * 2.6 - 1.2), 0, .165, .72, .195); img.paint(PALE, (x, y) => .3 * clamp(noise(x * 1.6, (y + .0025 * noise(x * 4, 3, 21)) * 260, 23) * 2 - 1), 0, .165, .72, .195)
  img.rect(0, .168, .7, .0039, PALE, .55); img.rect(0, .1875, .7, .004, GRIME, .3, .3, 4); img.blotch(.3, .28, .12, .05, GRIME, .16, 5); img.blotch(.62, .3, .06, .05, GRIME, .2, 6)
  // Frame mouldings, .72 long: black at .37, gold at .40, pine at .43, outer edge up.
  recolour(img, 0, .37, .72, .025, base, '#2f2b25'); img.rect(0, .3711, .72, .0039, hex('#4e483d'), .6, .3, 7); img.rect(0, .3867, .72, .0039, INK, .6)
  recolour(img, 0, .4, .72, .025, base, '#a98b45'); img.rect(0, .4023, .72, .0039, hex('#d8bf78'), .75, .3, 8); img.rect(0, .4102, .72, .0039, hex('#6d5424'), .7, .2, 9); img.rect(0, .418, .72, .0039, hex('#d0b56c'), .55, .5, 10)
  img.rect(0, .4336, .72, .0039, PALE, .5, .4, 11); img.rect(0, .4453, .72, .0039, hex('#7a5228'), .45)
  for (let i = 0; i < 16; i++) img.rect(r(0, .7), [.37, .4, .43][i % 3] + r(0, .012), r(.006, .02), .0039, hex(['#57503f', '#5a4826', '#8f7c58'][i % 3]), .6)
  // Bracket steel, .72 x .03 at (0, .46), a screw every 4 cm.
  recolour(img, 0, .46, .72, .04, base, '#9b978a'); img.rect(0, .46, .72, .0039, hex('#cbc6b4'), .6); for (let i = 0; i < 18; i++) { img.rect(.0156 + i * .04, .4727, .0078, .0078, hex('#5b574b'), .9); img.rect(.0156 + i * .04, .4727, .0039, .0039, hex('#d0cbb8'), .8) }
  for (let i = 0; i < 6; i++) img.blotch(r(0, .7), .478, .02, .014, RUST, .45, 820 + i)
  await save(img, 'hangings', 48)
}

/** The foot of the bed: the cover laid flat, and pine. */
async function bed() {
  const base = '#738190', img = await atlas(1.9, 2.15, base, 4, 4), PALE = hex('#98a3ab')
  // Washed too often: paler on top of the mattress and along its edges, no pattern. Small creases, lit from the window.
  img.paint(PALE, (x, y) => .42 * clamp(1 - Math.abs(x - .65) / .55) * mix(.4, 1, fbm(x * 4, y * 3, 41)), 0, 0, 1.3, 2.15)
  const crease = (u: number, v: number, seed: number) => Math.max(0, 1 - Math.abs(noise(u + .3 * noise(v, u, seed + 1), v, seed) - .5) * 5) // long and thin: u runs along it
  const fold = (x: number, y: number) => crease(x * 2.2 + y * 1.2, y * 5 - x * 3, 42) + .6 * crease(x * 3 - y * 2.4, y * 4 + x * 7, 48) + .35 * fbm(x * 9, y * 9, 49)
  const lit = (x: number, y: number) => (fold(x, y) - fold(x + .014, y + .01)) * 1.4
  img.paint(hex('#a9b3ba'), (x, y) => clamp(lit(x, y), 0, .6), 0, 0, 1.3, 2.15); img.paint(hex('#46525f'), (x, y) => clamp(-lit(x, y), 0, .6), 0, 0, 1.3, 2.15)
  img.paint(hex('#8a8672'), (x, y) => .22 * clamp(fbm(x * 3, y * 3, 44) * 2.4 - 1.3), 0, 0, 1.3, 2.15)
  // The side of the mattress, yellowed, with its piping.
  recolour(img, 1.31, 0, .2, 2.15, base, '#e2d8bb'); img.paint(hex('#8f8464'), x => Math.abs(x - 1.43) < .004 ? .5 : 0, 1.31, 0, 1.5, 2.15)
  // Pine boards, y along them: three lanes of .12.
  recolour(img, 1.51, 0, .39, 2.15, base, '#a88b62')
  img.paint(hex('#866340'), (x, y) => .55 * clamp(noise((x + .006 * noise(x * 6, y * 4, 45)) * 150, y * 2.4, 46) * 2.4 - 1.05), 1.51, 0, 1.9, 2.15)
  for (const [x, y] of [[1.58, .3], [1.72, .62], [1.83, .25], [1.81, .7]]) img.paint(hex('#6d4422'), (px, py) => { const d = Math.hypot(px - x, (py - y) / 1.7); return d < .006 ? .8 : d < .011 ? .3 : 0 }, x - .03, y - .03, x + .03, y + .03)
  await save(img, 'bed', COLOURS)
}

/** The one lamp that is lit: 0..1 over the lens, brightest in the middle. Smooth, because it is held. */
async function toyLamp() {
  const img = new Img(128, 128, 128, hex('#1fae3f'))
  img.paint(hex('#c9ffb0'), (x, y) => clamp(1.05 - Math.hypot(x - .5, y - .5) * 2.1) ** 1.3)
  await save(img, 'toy_lamp', 64)
}

/** The board by the door: grey felt .60 x .78 at (0, 0), its thin aluminium frame beside it, then four colours of pin. The papers' shadows are painted on: x, y and size in metres, as in noticeboard.py. */
async function noticeboard() {
  const img = await atlas(.75, .8, '#8b8674', 5, 9), r = rng(911)
  img.paint(hex('#5f5b4c'), (x, y) => .3 * fbm(x * 26, y * 26, 41) + .22 * hash(x * 512 | 0, y * 512 | 0, 42), 0, 0, .6, .78) // fibres
  img.rect(.13, .5, .16, .2, hex('#a09a85'), .35); img.blotch(.08, .7, .07, .06, GRIME, .3, 43); img.blotch(.5, .06, .1, .04, hex('#a8a28c'), .3, 44)
  for (let i = 0; i < 46; i++) img.rect(r(.02, .57), r(.02, .75), .0039, .0039, hex('#2e2a20'), .75) // old pin holes
  for (const [x, y, w, h] of [[.385, .23, .39, .4], [.095, .1375, .155, .215], [.1, .35, .165, .2], [.15, .6175, .25, .28], [.43, .6075, .24, .27]])
    img.paint(hex('#1d1a12'), (px, py) => .6 * clamp(1 - Math.max(Math.abs(px - x - .005) - w / 2, Math.abs(py - y - .008) - h / 2, 0) / .014), x - w, y - h, x + w, y + h)
  img.paint(hex('#1d1a12'), (x, y) => .4 * clamp(1 - y / .02) + .25 * clamp(1 - x / .014), 0, 0, .6, .78) // shade of the frame
  img.rect(.6, 0, .06, .8, hex('#aeab9c'), 1, .06, 45); img.paint(hex('#77756a'), (x, y) => .3 * noise(x * 30, y * 24, 46) + (hash(x * 256 | 0, 3, 47) > .7 ? .12 : 0), .6, 0, .66, .8)
  ;['#c22a1e', '#1f58b8', '#1c8a45', '#e9e4d2'].forEach((c, i) => img.rect(.66, i * .06, .09, .06, hex(c), 1))
  await save(img, 'noticeboard', 16)
}

const flat = { src: 'plastic' }
const jobs: Record<string, () => Promise<void>> = {
  wallpaper, door, 'wear-frame': wearFrame, 'stairwell-wall': stairwellWall, 'wear-room': wearRoom, 'wear-desk': wearDesk, 'wear-stairwell': wearStairwell,
  'wear-left': wearLeft, 'wear-right': wearRight, 'wear-floor': wearFloor,
  tv, screen_tv: screenTv, pc, window: windowSet, fittings, bookcase, hangings, bed, toy_lamp: toyLamp, noticeboard,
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
