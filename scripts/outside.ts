// Paints what is seen through the window, by following one ray per dot from the fifth floor out over the yard.
// Writes three pictures: `outside` (colour, plain grey daylight), `outside-lights` (what glows at night) and
// `outside-data` (red: distance, green: where snow lies, blue: which lights are on already at dusk).
// Everything is seeded: a rerun gives the same files. Run with `npx tsx scripts/outside.ts`.
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { OUTLOOK } from '../src/render/style'

type V3 = [number, number, number]
/** What one ray meets. `far` is metres, `glow` linear light, `early` 1 when it burns at dusk too. */
type Dot = { c: V3; snow?: number; glow?: V3; early?: number; far?: number }
const lin = (v: number) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), srgb = (v: number) => (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055)
const hex = (s: string): V3 => [1, 3, 5].map(i => lin(parseInt(s.slice(i, i + 2), 16) / 255)) as V3
const mul = (c: V3, k: number): V3 => [c[0] * k, c[1] * k, c[2] * k], mix = (a: V3, b: V3, t: number): V3 => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t) as V3
const step = (lo: number, hi: number, v: number) => { const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo))); return t * t * (3 - 2 * t) }
const hash = (x: number, y: number, s: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1103515245)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const noise = (x: number, y: number, s: number) => {
  const i = Math.floor(x), j = Math.floor(y), u = step(0, 1, x - i), v = step(0, 1, y - j), a = hash(i, j, s), b = hash(i, j + 1, s)
  return (a + (hash(i + 1, j, s) - a) * u) * (1 - v) + (b + (hash(i + 1, j + 1, s) - b) * u) * v
}

// ---------- the houses: whole modules only ----------
/** One module: a bay wide and a floor high, metres. */
export const BAY = 3.2, FLOOR = 2.75
export const EYE = 13.6 // the fifth floor, over a cellar
const PARAPET = .75, DEEP = 11
/** Holes in a module, metres from its lower left corner. W: window, B: balcony door and window, S: stairwell. */
export const OPENINGS: Record<'W' | 'B' | 'S', [x0: number, y0: number, x1: number, y1: number][]> = {
  W: [[.7, .85, 2.5, 2.2]], B: [[.5, .1, 1.3, 2.2], [1.5, .85, 2.7, 2.2]], S: [[1.05, .35, 2.15, 2.4]],
}
type Block = {
  /** The near corner of the long front, metres right and away; the front runs from there to the left (-1) or right (1), turned `turn` degrees away. */
  x: number; z: number; way: -1 | 1; turn: number
  /** One stairwell's share of the front, repeated `units` times. */
  unit: string; units: number; floors: number; wall: string; fronts: string[]; seed: number
}
export const BLOCKS: Block[] = [
  { x: -7.8, z: 92, way: -1, turn: 14, unit: 'WBWSWBW', units: 3, floors: 6, wall: '#a5a196', fronts: ['#85694c', '#6f8078', '#9a9688'], seed: 1 },
  { x: -4.8, z: 160, way: 1, turn: 18, unit: 'WBSBW', units: 2, floors: 8, wall: '#9c9080', fronts: ['#a3a49c', '#7d5346'], seed: 2 },
  { x: 38.2, z: 236, way: 1, turn: 10, unit: 'WBWSWBW', units: 3, floors: 9, wall: '#98988f', fronts: ['#7c8c91', '#96805c'], seed: 3 },
]
export const measure = (b: Block) => ({ bays: b.unit.length * b.units, w: b.unit.length * b.units * BAY, h: b.floors * FLOOR })
const rad = Math.PI / 180
/** Left and right end as seen from the window, metres sideways per metre away. With `deep` 0 only the front, where the windows are. */
export function span(b: Block, deep = DEEP): [number, number] {
  const a = b.turn * rad, { w } = measure(b), along: V3 = [b.way * Math.cos(a), 0, Math.sin(a)], back: V3 = [-b.way * Math.sin(a), 0, Math.cos(a)]
  const t = [[0, 0], [w, 0], [0, deep], [w, deep]].map(([u, d]) => (b.x + along[0] * u + back[0] * d) / (b.z + along[2] * u + back[2] * d))
  return [Math.min(...t), Math.max(...t)]
}

const LAMPS = ['#ffb765', '#ffc67e', '#ffa552', '#ffd9a0', '#f2c9a0', '#e8e0c8'].map(hex)
const GLASS = hex('#363c40')
/** A front, `u` metres from its near corner and `v` above the street. */
function front(b: Block, u: number, v: number): Dot {
  const { bays, h } = measure(b), wall = hex(b.wall)
  if (v > h) return v > h + PARAPET - .2 ? { c: hex('#55564f'), snow: 1 } : { c: mul(wall, .8) } // the edge of the flat roof
  const col = Math.min(bays - 1, Math.floor(u / BAY)), row = Math.min(b.floors - 1, Math.floor(v / FLOOR)), x = u - col * BAY, y = v - row * FLOOR
  const kind = b.unit[col % b.unit.length] as 'W' | 'B' | 'S', unit = Math.floor(col / b.unit.length), id = hash(col, row, b.seed)
  // Rain has run down the concrete for fifty years.
  let c = mul(wall, (.9 + .14 * hash(col, row, b.seed + 5)) * (.88 + .2 * noise(u * .9, v * .12, b.seed)))
  if (x < .09 || x > BAY - .09 || y < .1) c = mul(c, .72)
  if (kind === 'S') c = mul(c, .74)
  if (row === 0 && y < .5) c = mul(c, .6)
  if (kind === 'B') {
    const f = hex(b.fronts[unit % b.fronts.length]), rib = b.seed === 1 && unit !== 2 ? 1 + .13 * Math.sign(Math.sin(u * 16)) : 1
    if (x > .14 && x < BAY - .14) {
      if (y < .14) return { c: mul(wall, 1.05), snow: .3 }
      if (y < 1.12) return { c: mul(f, rib * (y > 1.02 ? 1.25 : .95 + .1 * hash(col, row, 8))), snow: y > 1 ? .9 : 0 }
      c = mul(wall, .42) // in the shade of the balcony above
    }
  }
  if (kind === 'S' && row === 0) { // the front door under its little roof
    if (y > 2.25 && y < 2.5) return { c: hex('#77756b'), snow: .8 }
    if (x > .8 && x < 2.4 && y < 2.25) return { c: hex('#4b3a2c'), glow: mul(hex('#ffd9a0'), x > 1 && x < 2.2 && y > .3 ? .3 : .06), early: 1 }
    return { c }
  }
  for (const [i, [x0, y0, x1, y1]] of OPENINGS[kind].entries()) {
    if (x < x0 || x > x1 || y < y0 || y > y1) continue
    if (kind === 'S') return { c: Math.abs(y - 1.4) < .08 ? c : hex('#5b6260'), ...(hash(unit, 3, b.seed) < .4 && { glow: mul(hex('#e9d49a'), .2), early: 1 }) }
    const edge = Math.min(x - x0, x1 - x, y - y0, y1 - y), bar = kind === 'W' && Math.abs(x - x0 - 1.15) < .06
    if (edge < .1 || bar) return { c: hex('#b9b5a7') }
    // Curtains, blinds or nothing. A quarter of the homes have a light on, each a little different.
    const deep = (x - x0) / (x1 - x0), drape = id < .35 && (deep < .24 || deep > .8), blind = id > .72 && y > y1 - .15 - 1.1 * hash(col, row, 11)
    const on = hash(col, row, b.seed + 43) < .3, lamp = LAMPS[Math.floor(hash(col, row, 21) * LAMPS.length)], strong = .3 + .55 * hash(col, row, 22)
    return {
      c: drape || blind ? hex('#8e897a') : mul(GLASS, .8 + .7 * hash(col, row, 30 + i)),
      ...(on && { glow: mul(lamp, strong * (drape || blind ? .55 : .75 + .25 * step(y0, y1, y))), early: hash(col, row, 41) < .5 ? 1 : 0 }),
    }
  }
  return { c }
}
/** The windowless end of a block, in slabs. */
function gable(b: Block, d: number, v: number): Dot {
  const { h } = measure(b), wall = hex(b.wall)
  if (v > h) return v > h + PARAPET - .2 ? { c: hex('#4a4b45'), snow: 1 } : { c: mul(wall, .55) }
  const x = d % (DEEP / 3), y = v % FLOOR
  return { c: mul(wall, (x < .1 || y < .1 ? .46 : .62) * (.86 + .24 * noise(d * .8, v * .15, b.seed + 9)) * (v < .5 ? .6 : 1)) }
}

// ---------- boxes, and the ray that looks for them ----------
type Face = 'front' | 'side' | 'top'
type Thing = { x0: number; x1: number; y0: number; y1: number; hit(tx: number, ty: number): (Dot & { far: number }) | null }
/** A box on the ground plan, from one corner, `w` along and `d` back. */
function box(x: number, z: number, along: [number, number], back: [number, number], w: number, d: number, y0: number, h: number, paint: (f: Face, u: number, d: number, v: number) => Dot | null): Thing {
  const ends = [[0, 0], [w, 0], [0, d], [w, d]].map(([u, k]) => [x + along[0] * u + back[0] * k, z + along[1] * u + back[1] * k]), t = ends.map(([a, b]) => a / b), near = Math.min(...ends.map(e => e[1])), far = Math.max(...ends.map(e => e[1]))
  const up = [y0, y0 + h].flatMap(y => [(y - EYE) / near, (y - EYE) / far]), o = [-(x * along[0] + z * along[1]), -(x * back[0] + z * back[1]), EYE - y0]
  return {
    x0: Math.min(...t), x1: Math.max(...t), y0: Math.min(...up), y1: Math.max(...up),
    hit(tx, ty) {
      const r = [tx * along[0] + along[1], tx * back[0] + back[1], ty], size = [w, d, h]
      let a = 0, b = 1e9, face = 0
      for (let i = 0; i < 3; i++) {
        const p = -o[i] / r[i], q = (size[i] - o[i]) / r[i]
        if (Math.min(p, q) > a) { a = Math.min(p, q); face = i }
        b = Math.min(b, Math.max(p, q))
      }
      if (a >= b) return null
      const dot = paint((['side', 'front', 'top'] as const)[face], o[0] + r[0] * a, o[1] + r[1] * a, o[2] + r[2] * a)
      return dot && { ...dot, far: a }
    },
  }
}
function house(b: Block): Thing[] {
  const a = b.turn * rad, { w, h } = measure(b), along: [number, number] = [b.way * Math.cos(a), Math.sin(a)], back: [number, number] = [-b.way * Math.sin(a), Math.cos(a)]
  const lifts = Array.from({ length: b.units }, (_, i) => { // the lift machinery sits over each stairwell
    const u = (i * b.unit.length + b.unit.indexOf('S') - .25) * BAY, k = 3
    return box(b.x + along[0] * u + back[0] * k, b.z + along[1] * u + back[1] * k, along, back, BAY * 1.5, 4, h, PARAPET + 1.9, (f, _, __, v) => f === 'top' || v > PARAPET + 1.7 ? { c: hex('#55564f'), snow: 1 } : { c: mul(hex('#85847a'), f === 'side' ? .7 : .95) })
  })
  return [box(b.x, b.z, along, back, w, DEEP, 0, h + PARAPET, (f, u, d, v) => f === 'front' ? front(b, u, v) : f === 'side' ? gable(b, d, v) : { c: hex('#55564f'), snow: 1 }), ...lifts]
}
const CARS: [x: number, z: number, turn: number, colour: string][] = [
  [-29.5, 83, 88, '#6b342e'], [-26.6, 83.3, 92, '#a9aaa5'], [-20.8, 82.8, 90, '#3d4a56'], [-17.9, 83.2, 91, '#c9c7bd'], [-12.2, 83, 87, '#5b6350'],
  [-17.5, 58.4, 1, '#77705c'], [-4.5, 105, 4, '#8d8f8c'], [2.6, 105.4, 2, '#5f322d'], [9.4, 105, 3, '#c4c2b6'],
]
function car([x, z, turn, colour]: typeof CARS[number]): Thing[] {
  const a = turn * rad, along: [number, number] = [Math.cos(a), Math.sin(a)], back: [number, number] = [-Math.sin(a), Math.cos(a)], c = hex(colour), at = (u: number, d: number): [number, number] => [x + along[0] * u + back[0] * d, z + along[1] * u + back[1] * d]
  return [
    box(...at(0, 0), along, back, 4.3, 1.7, .05, .85, (f, u, d, v) => {
      if (f === 'top') return { c: mul(c, 1.15), snow: 1 }
      if (v < .45 && (f === 'front' ? Math.min(Math.abs(u - .8), Math.abs(u - 3.45)) < .34 : false)) return { c: hex('#191a1a') }
      if (v < .17) return { c: hex('#191a1a') }
      if (f === 'side' && v > .45 && v < .65 && (d < .4 || d > 1.3)) return { c: hex('#8d3b30') }
      return { c: mul(c, v > .55 ? .9 : .65) }
    }),
    box(...at(.95, .12), along, back, 2.5, 1.46, .9, .56, (f, u, _, v) => {
      if (f !== 'top' && Math.abs(u - 1.25) > 1.25 - v * .55) return null // raked screens
      if (f === 'top') return Math.abs(u - 1.25) > .95 ? null : { c: mul(c, 1.2), snow: 1 }
      return v < .06 || v > .5 || (f === 'front' && Math.abs(u - 1.3) < .07) ? { c: mul(c, .9) } : { c: hex('#2a3034'), snow: .25 }
    }),
  ]
}

// ---------- flat things that face us: birches and lamp posts ----------
type Line = [x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, bark: number]
function flat(x: number, z: number, lines: Line[], paint: (l: Line, px: number, py: number) => Dot): Thing {
  const xs = lines.flatMap(l => [l[0], l[2]]), ys = lines.flatMap(l => [l[1], l[3]])
  return {
    x0: (x + Math.min(...xs) - .3) / z, x1: (x + Math.max(...xs) + .3) / z, y0: (Math.min(...ys) - .3 - EYE) / z, y1: (Math.max(...ys) + .3 - EYE) / z,
    hit(tx, ty) {
      const px = tx * z - x, py = ty * z + EYE
      for (const l of lines) {
        const dx = l[2] - l[0], dy = l[3] - l[1], t = Math.min(1, Math.max(0, ((px - l[0]) * dx + (py - l[1]) * dy) / (dx * dx + dy * dy))), r = l[4] + (l[5] - l[4]) * t
        if ((px - l[0] - dx * t) ** 2 + (py - l[1] - dy * t) ** 2 < r * r) return { ...paint(l, px, py), far: z }
      }
      return null
    },
  }
}
function birch(x: number, z: number, h: number, seed: number): Thing {
  const lines: Line[] = []
  let n = 0
  const rnd = (lo: number, hi: number) => lo + (hi - lo) * hash(n++, seed, 60)
  const grow = (x0: number, y0: number, a: number, len: number, r: number, deep: number) => {
    const x1 = x0 + Math.sin(a) * len, y1 = y0 + Math.cos(a) * len
    lines.push([x0, y0, x1, y1, Math.max(.022, r), Math.max(.02, r * .7), deep])
    if (deep < 4) for (const side of deep < 3 ? [-1, 1, rnd(-1, 1)] : [-1, 1]) grow(x1, y1, a * (deep > 2 ? 1.25 : .8) + side * rnd(.2, .6), len * rnd(.6, .85), r * .6, deep + 1) // the thinnest twigs hang
  }
  let y = 0, px = 0
  for (let i = 0; i < 6; i++) { // one trunk to the top, thinner branches all the way
    const len = h * .15, a = rnd(-.07, .07), r = .15 * (1 - i / 7)
    lines.push([px, y, px + Math.sin(a) * len, y + len, r, r * .85, 0]); px += Math.sin(a) * len; y += len
    if (i > 0) for (const side of [-1, 1]) grow(px, y, side * rnd(.45, .8), h * .13 * rnd(.8, 1.2), Math.max(.045, r * .5), 1)
  }
  return flat(x, z, lines, ([, , , , , , deep], _, py) => deep < 1 ? { c: noise(py * 2.4, seed, 61) > .66 ? hex('#3a362f') : hex('#b9b6aa'), snow: .15 } : { c: hex('#4f443c'), snow: .4 })
}
const POSTS: [x: number, z: number][] = [[-15.4, 78], [-1.9, 100], [9.6, 97]]
const post = ([x, z]: typeof POSTS[number]) => flat(x, z, [[0, 0, 0, 5, .08, .06, 0], [-.3, 5.05, .3, 5.05, .2, .2, 1]], l => l[6] ? { c: hex('#c4c0ae'), snow: .4, glow: mul(hex('#ffd08a'), 1.5), early: 1 } : { c: hex('#4c4f4a') })

// ---------- the yard ----------
const path = (z: number) => 3.2 + 4 * Math.sin((z - 66) / 27) // metres right, the middle of the footpath
function yard(x: number, z: number): Dot {
  let c = mix(hex('#5d6043'), hex('#777257'), noise(x * .22, z * .12, 71)), snow = .8 + .2 * noise(x * .3, z * .15, 72)
  const asphalt = (k = 1) => { c = mul(hex('#6a6964'), k * (.9 + .2 * noise(x * .5, z * .3, 73))) }
  if (z > 53 && z < 61) { asphalt(.85); snow = .3 + .25 * noise(x * .1, z * 1.2, 74); if (z > 60.5 || z < 53.5) { c = hex('#9a978b'); snow = .7 } }
  else if (z > 61 && z < 64) { asphalt(1.25); snow = .5 }
  else if (x > -46 && x < -7 && z > 76 && z < 89) { asphalt(); snow = .45; const k = ((x + 46) % 2.9 + 2.9) % 2.9; if (k < .14 && z > 82.5) c = hex('#a8a69b') } // parking places
  else if (x > -7 && x < 19 && z > 103 && z < 109) { asphalt(); snow = .45 }
  else if (Math.abs(x - path(z)) < 1.3 && z < 158) { asphalt(1.35); snow = .42 }
  let glow: V3 | undefined
  for (const [px, pz] of POSTS) { const d = Math.hypot(x - px, (z - pz) * .55); if (d < 6) glow = mul(hex('#ffbe70'), (glow?.[0] ?? 0) + .22 * (1 - d / 6) ** 2) }
  for (const [px, pz, t] of CARS) { const a = t * rad, u = (x - px) * Math.cos(a) + (z - pz) * Math.sin(a), d = -(x - px) * Math.sin(a) + (z - pz) * Math.cos(a); if (u > -.4 && u < 4.7 && d > -.5 && d < 2.1) { c = mul(c, .5); snow *= .3 } }
  for (const b of BLOCKS) { // dark along the foot of each house
    const a = b.turn * rad, u = (x - b.x) * b.way * Math.cos(a) + (z - b.z) * Math.sin(a), d = (x - b.x) * -b.way * Math.sin(a) + (z - b.z) * Math.cos(a)
    if (u > -2 && u < measure(b).w && d > -2 && d < DEEP) { c = mul(c, .72); snow *= .85 }
  }
  return { c, snow, glow, early: 1 }
}

async function main() {
  const { left, right, top, bottom, dots } = OUTLOOK, W = Math.round((right - left) * dots), H = Math.round((top - bottom) * dots), N = 4, FAR = 300
  const things = [
    ...POSTS.map(post), birch(-24, 80, 10, 3), birch(-10.2, 86, 9, 8), birch(12.6, 90, 10.5, 5), birch(5.2, 128, 11, 9), birch(22, 118, 12, 12), birch(-38, 78, 9, 14), birch(33, 100, 11, 16),
    ...CARS.flatMap(car), ...BLOCKS.flatMap(house),
  ]
  const out = [0, 1, 2].map(() => Buffer.alloc(W * H * 3))
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const c: V3 = [0, 0, 0], g: V3 = [0, 0, 0], d: V3 = [0, 0, 0]
    for (let s = 0; s < N * N; s++) {
      const tx = left + (i + (s % N + .5) / N) / dots, ty = top - (j + (Math.floor(s / N) + .5) / N) / dots
      let best: (Dot & { far: number }) | null = null
      for (const o of things) if (tx > o.x0 && tx < o.x1 && ty > o.y0 && ty < o.y1) { const h = o.hit(tx, ty); if (h && (!best || h.far < best.far)) best = h }
      if (!best) {
        const woods = -.022 + .017 * noise(tx * 30, 1, 80) + .008 * noise(tx * 140, 1, 81) // spruce behind it all
        if (ty < woods) best = ty < -EYE / 270 ? { ...yard(-EYE / ty * tx, -EYE / ty), far: -EYE / ty } : { c: hex('#4a5147'), snow: .3, far: 270 }
        else { const v = .5 + .5 * (noise(tx * 5 + ty * 4, ty * 16, 90) - .5) + .25 * (noise(tx * 13, ty * 40, 91) - .5); best = { c: [v, v, v], far: FAR } }
      }
      for (let k = 0; k < 3; k++) { c[k] += best.c[k]; g[k] += best.glow?.[k] ?? 0 }
      d[0] += Math.min(1, best.far / FAR); d[1] += best.snow ?? 0; d[2] += best.glow ? best.early ?? 0 : 0
    }
    const o = (j * W + i) * 3, put = (b: Buffer, v: V3, f: (v: number) => number) => v.forEach((x, k) => { b[o + k] = Math.round(255 * Math.min(1, f(x / N / N))) })
    put(out[0], c, srgb); put(out[1], g, srgb); put(out[2], d, v => v)
  }
  for (const [i, [name, colours]] of ([['outside', 128], ['outside-lights', 64], ['outside-data', 128]] as const).entries()) {
    const f = await sharp(out[i], { raw: { width: W, height: H, channels: 3 } }).png({ palette: true, colours, dither: 0, effort: 10 }).toFile(`public/textures/${name}.png`)
    console.log(`${name}.png ${W} x ${H}, ${(f.size / 1024).toFixed(1)} KB`)
  }
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main()
