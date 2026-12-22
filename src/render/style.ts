// Every look setting lives here. Colours are sRGB hex. Light intensities are multiplied by PI in
// the engine, so 1 means "a white surface comes out white".
export type Light = {
  ambient: [string, number]
  /** Daylight from the window side, or the stairwell lamp. */
  key: [string, number]; keyFrom: [number, number, number]
  /** Strip light from above. */
  strip: [string, number]
}
export type Pose = { pos: [number, number, number]; pitch: number; /** Lens shift: looks lower while lines stay upright. */ shift: number; /** Lean limit in degrees. */ lean: number }
export type Framing = { landscape: Pose; portrait: Pose }
export type Placed = { x: number; z: number; turn: number }

export type SceneStyle = {
  /** How strongly corners darken, 0..1. */
  ao: number
  shadow: number
  /** 0 = colour as painted, 1 = grey. */
  fade: number
  light: Record<'day' | 'night', Light>
  camera: Framing
}

/** Room render height. The engine picks the nearest whole pixel scale, so pixels stay square. */
export const HEIGHT = { landscape: 450, portrait: 480 }
export const PIXELS = { bits: 5, dither: .9, scanlines: .05 }
export const LEAN = { mouse: 5, max: 12, pitch: 2, ease: 6 }
export const FOV = 50
/** Outline in CSS pixels. The thin dark edge keeps it visible on the pale wall. */
export const OUTLINE = { width: 2.5, colour: '#fff6e2', edge: 1, edgeColour: '#1d170e', edgeAlpha: .55 }
export const GLIDE = .75
export const HELD = { fov: 28, fill: .85, fillWidth: .92, rise: .022, dim: .38, lift: .5, zoom: [.8, 2.6], ambient: .86, key: .22 } as const

export const DOOR: SceneStyle & { close: Framing; /** Stairwell lamp after it has clicked off. */ off: Light } = {
  ao: .3, shadow: .45, fade: .12,
  light: {
    day: { ambient: ['#f5ecd8', .87], key: ['#f7efd9', .2], keyFrom: [.4, 2, 3], strip: ['#f4ebcd', .1] },
    night: { ambient: ['#e6dcb8', .62], key: ['#ece4ba', .15], keyFrom: [.4, 2, 3], strip: ['#eee8be', .2] },
  },
  off: { ambient: ['#9ba08c', .3], key: ['#a9ac98', .07], keyFrom: [2.5, 2, 2], strip: ['#a9ac98', .02] },
  camera: {
    landscape: { pos: [0, 1.6, 3.2], pitch: 0, shift: .19, lean: 12 },
    portrait: { pos: [0, 1.6, 3.1], pitch: 0, shift: .22, lean: 3 },
  },
  close: {
    landscape: { pos: [0, .69, .54], pitch: -5, shift: 0, lean: 4 },
    portrait: { pos: [.0, .7, .74], pitch: -5, shift: 0, lean: 3 },
  },
}

export const ROOM: SceneStyle & { dressing: Record<'box' | 'mug' | 'chair' | 'monitor', Placed> } = {
  ao: .5, shadow: .55, fade: .2,
  light: {
    day: { ambient: ['#f0e8d0', .64], key: ['#f0f0e4', .25], keyFrom: [-3, 1.6, 1.8], strip: ['#f2eed4', .32] },
    night: { ambient: ['#d3cdaa', .42], key: ['#8f9a8c', .05], keyFrom: [-3, 1, 1.5], strip: ['#ece7c4', .58] },
  },
  camera: {
    landscape: { pos: [1.06, 1.15, 1.12], pitch: -16, shift: 0, lean: 12 },
    portrait: { pos: [1.12, 1.15, 1.2], pitch: -11.8, shift: 0, lean: 12 },
  },
  dressing: { box: { x: 1.08, z: .28, turn: 14 }, mug: { x: 1.235, z: .4, turn: -35 }, chair: { x: .175, z: .27, turn: 3 }, monitor: { x: 1.76, z: .25, turn: -20 } },
}
