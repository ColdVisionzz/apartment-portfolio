import type { ViewId } from '../types'

// Every look setting lives here. Colours are sRGB hex. Light intensities are multiplied by PI in
// the engine, so 1 means "a white surface comes out white".
export type Light = {
  ambient: [string, number]
  /** Daylight from the window side, or the stairwell lamp. */
  key: [string, number]; keyFrom: [number, number, number]
  /** Strip light from above. */
  strip: [string, number]
}
/** Angles in degrees. `yaw` is positive to the left. */
export type Pose = { pos: [number, number, number]; yaw: number; pitch: number; /** Vertical field of view. */ fov: number; /** Lens shift: looks lower while lines stay upright. */ shift: number; /** Lean limit. */ lean: number }
/** `slide`: in portrait a sideways drag moves from the left end, through `portrait`, to the right end. */
export type Framing = { landscape: Pose; portrait: Pose; slide?: [left: Pose, right: Pose] }
export type Placed = { x: number; z: number; turn: number }

export type SceneStyle = {
  /** How strongly corners darken, 0..1. */
  ao: number
  shadow: number
  /** 0 = colour as painted, 1 = grey. */
  fade: number
  light: Record<'day' | 'night', Light>
}

/** Room render height. The engine picks the nearest whole pixel scale, so pixels stay square. */
export const HEIGHT = { landscape: 450, portrait: 480 }
export const PIXELS = { bits: 5, dither: .9, scanlines: .05 }
/** Degrees; `finger` is degrees per px of a sideways drag. */
export const LEAN = { mouse: 5, finger: .03, pitch: 2, ease: 6 }
/** Outline in CSS pixels. The thin dark edge keeps it visible on the pale wall. */
export const OUTLINE = { width: 2.5, colour: '#fff6e2', edge: 1, edgeColour: '#1d170e', edgeAlpha: .55 }
/** Seconds. The camera drops and tilts a little on the way, lowest at about two thirds, and settles. */
export const GLIDE = { time: .75, drop: .045, tilt: 1.6 }
/** Seconds the walk through the door takes, the first time and after that. */
export const INTRO = { first: 4.6, again: 2 }
const pose = (x: number, y: number, z: number, p: Partial<Pose> = {}): Pose => ({ pos: [x, y, z], yaw: 0, pitch: 0, fov: 50, shift: 0, lean: 12, ...p })
export const HELD = { fov: 28, fill: .85, fillWidth: .92, rise: .022, dim: .38, lift: .5, zoom: [.8, 2.6], ambient: .86, key: .22 } as const

export const DOOR: SceneStyle & { camera: Framing; close: Framing; /** Stairwell lamp after it has clicked off. */ off: Light } = {
  ao: .3, shadow: .45, fade: .12,
  light: {
    day: { ambient: ['#f5ecd8', .87], key: ['#f7efd9', .2], keyFrom: [.4, 2, 3], strip: ['#f4ebcd', .1] },
    night: { ambient: ['#e6dcb8', .62], key: ['#ece4ba', .15], keyFrom: [.4, 2, 3], strip: ['#eee8be', .2] },
  },
  off: { ambient: ['#9ba08c', .3], key: ['#a9ac98', .07], keyFrom: [2.5, 2, 2], strip: ['#a9ac98', .02] },
  camera: {
    landscape: pose(0, 1.6, 3.2, { shift: .19 }),
    portrait: pose(0, 1.6, 3.1, { shift: .22, lean: 3 }),
  },
  close: {
    landscape: pose(0, .69, .54, { pitch: -5, lean: 4 }),
    portrait: pose(0, .7, .74, { pitch: -5, lean: 3 }),
  },
}

export const ROOM: SceneStyle & {
  /** Where the front door stands, z in the room. */
  doorway: number
  /** Just inside the door, where the intro stops for a breath. */
  step: Pose
  cameras: Record<Exclude<ViewId, 'door'>, Framing>
  dressing: Record<'box' | 'mug' | 'chair' | 'monitor' | 'tv' | 'bookcase', Placed>
} = {
  ao: .5, shadow: .55, fade: .2,
  light: {
    day: { ambient: ['#f0e8d0', .64], key: ['#f0f0e4', .25], keyFrom: [-3, 1.6, 1.8], strip: ['#f2eed4', .32] },
    night: { ambient: ['#d3cdaa', .42], key: ['#8f9a8c', .05], keyFrom: [-3, 1, 1.5], strip: ['#ece7c4', .58] },
  },
  doorway: 5.216,
  step: pose(0, 1.6, 4.7, { pitch: -4, fov: 60 }),
  cameras: {
    hub: {
      landscape: pose(0, 1.6, 4.3, { pitch: -8, fov: 65 }),
      portrait: pose(1.05, 1.6, 4.3, { pitch: -8, fov: 65 }),
      slide: [pose(-.95, 1.6, 4.3, { yaw: 21, pitch: -8, fov: 65 }), pose(1.25, 1.6, 4.3, { yaw: -11, pitch: -8, fov: 65 })],
    },
    pc: { landscape: pose(1.5, 1.15, 1.12, { yaw: -8, pitch: -16 }), portrait: pose(1.41, 1.15, 1.21, { yaw: -19, pitch: -11 }) },
    cereal: { landscape: pose(1.06, 1.15, 1.12, { pitch: -16 }), portrait: pose(1.12, 1.15, 1.2, { pitch: -11.8 }) },
    bookshelf: { landscape: pose(-1.55, 1.4, 2.6, { shift: .2 }), portrait: pose(-1.7, 1.4, 3.3, { shift: .29 }) },
    figurines: { landscape: pose(1.38, 1.4, 1.36, { yaw: -86 }), portrait: pose(.42, 1.4, 1.33, { yaw: -89, shift: .06 }) },
    tv: { landscape: pose(.62, 1.4, 2.4, { yaw: -48, shift: .38 }), portrait: pose(.42, 1.4, 2.8, { yaw: -44, shift: .42 }) },
    diplomas: { landscape: pose(-.7, 1.4, 1.75, { yaw: 87 }), portrait: pose(1.5, 1.4, 1.68, { yaw: 90, shift: .04 }) },
    window: { landscape: pose(-.2, 1.4, 2.05, { shift: .06 }), portrait: pose(-.3, 1.4, 4.2, { shift: .16 }) },
  },
  dressing: { box: { x: 1.08, z: .28, turn: 14 }, mug: { x: 1.235, z: .4, turn: -35 }, chair: { x: .175, z: .27, turn: 3 }, monitor: { x: 1.76, z: .25, turn: -20 },
    tv: { x: 1.85, z: 1.3, turn: -42 }, bookcase: { x: -1.75, z: .15, turn: 0 } },
}
