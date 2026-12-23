import type { ViewId } from '../types'
import type { Sky, Time } from '../world/sky'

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
/** `slide`: in portrait a sideways drag moves from the left end, through `portrait`, to the right end. `drag` is how many metres for one right across the screen. */
export type Framing = { landscape: Pose; portrait: Pose; slide?: [left: Pose, right: Pose]; drag?: number }
export type Placed = { x: number; z: number; turn: number }

export type SceneStyle = {
  /** How strongly corners darken, 0..1. */
  ao: number
  shadow: number
  /** 0 = colour as painted, 1 = grey. */
  fade: number
  light: Record<Time, Light>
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
/** Phone cameras along the figurine shelf, the wall of diplomas and the shelf of job books, by where they stand. */
const shelf = (x: number, z: number) => pose(x, 1.5, z, { yaw: -90, fov: 28, shift: .01, lean: 5 }), wall = (x: number, z: number, shift: number) => pose(x, 1.5, z, { yaw: 90, shift }), books = (x: number) => pose(x, 1.3, 1.47, { shift: .08 })
export const HELD = { fov: 28, fill: .85, fillWidth: .92, rise: .022, dim: .38, lift: .5, zoom: [.8, 2.6], ambient: .86, key: .22 } as const

/** The computer's glass. `blink` is ms between the cursor's two states. */
export const MONITOR = { glow: 1, blink: 530 }
/** New plastic: what its shine mirrors. Lights are colour, strength, width, height and place round the toy, +z towards the visitor. */
export const GLOSS = {
  roughness: .16, shine: 1, blur: .012, room: '#3a3d30',
  lights: [['#ffffff', 5, 3, 4, -4, 2.2, 3.4], ['#fff6dc', 4, 5, .7, 1, 5, 1.5], ['#cdbd96', .9, 12, 12, 0, -5, 0]] as [string, number, number, number, number, number, number][],
}

export const DOOR: SceneStyle & { camera: Framing; close: Framing; /** Stairwell lamp after it has clicked off. */ off: Light } = {
  ao: .3, shadow: .45, fade: .12,
  light: {
    day: { ambient: ['#f5ecd8', .87], key: ['#f7efd9', .2], keyFrom: [.4, 2, 3], strip: ['#f4ebcd', .1] },
    dusk: { ambient: ['#ede4c8', .75], key: ['#f1eacb', .17], keyFrom: [.4, 2, 3], strip: ['#f1eac6', .15] },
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
  step: Framing
  cameras: Record<Exclude<ViewId, 'door' | 'pc'>, Framing>
  /** How much brighter than painted the diplomas' paper and the figurines are, so they stand out from the dark wall. */
  paper: number; toys: number
  /** Where frames hang other than in the model, metres right and up. */
  hang: Record<string, [x: number, y: number]>
  dressing: Record<'box' | 'mug' | 'chair' | 'monitor' | 'tv' | 'bookcase' | 'window' | 'shelf' | 'frames' | 'calendar', Placed>
} = {
  ao: .5, shadow: .55, fade: .2,
  light: {
    day: { ambient: ['#f0e8d0', .64], key: ['#f0f0e4', .25], keyFrom: [-3, 1.6, 1.8], strip: ['#f2eed4', .32] },
    dusk: { ambient: ['#d9d5ba', .51], key: ['#a3b1bd', .17], keyFrom: [-3, 1.3, 1.7], strip: ['#eeeac9', .46] },
    night: { ambient: ['#d3cdaa', .42], key: ['#8f9a8c', .05], keyFrom: [-3, 1, 1.5], strip: ['#ece7c4', .58] },
  },
  doorway: 5.216,
  step: { landscape: pose(0, 1.6, 4.7, { pitch: -4, fov: 60 }), portrait: pose(0, 1.6, 4.7, { yaw: -9, pitch: 1, fov: 52 }) },
  cameras: {
    hub: {
      landscape: pose(0, 1.6, 4.3, { pitch: -8, fov: 65 }),
      portrait: pose(.5, 1.6, 4.3, { yaw: -17, pitch: -8, fov: 65 }),
      slide: [pose(-.95, 1.6, 4.3, { yaw: 21, pitch: -8, fov: 65 }), pose(.5, 1.6, 3.4, { yaw: -40, pitch: -8, fov: 65 })], drag: 1.7,
    },
    cereal: { landscape: pose(1.06, 1.15, 1.12, { pitch: -16 }), portrait: pose(1.12, 1.15, 1.2, { pitch: -11.8 }) },
    bookshelf: { landscape: pose(-1.66, 1.4, 1.35, { pitch: -8 }), portrait: books(-1.775), slide: [books(-1.775), books(-1.5)], drag: .45 }, // four spines fill a phone; the end of the bookcase is a short slide away
    figurines: { // two at a time on a phone, never half a one
      landscape: pose(1.735, 1.51, 1.55, { yaw: -90, fov: 40, lean: 5 }), portrait: shelf(.975, 1.426), slide: [shelf(.975, 1.426), shelf(1.1, 1.687)], drag: .3,
    },
    tv: { landscape: pose(1.12, .92, 2.51, { yaw: -39, fov: 62, shift: .042 }), portrait: pose(.42, 1.4, 3.22, { yaw: -44, shift: .36 }) },
    diplomas: { landscape: pose(-.94, 1.535, 1.68, { yaw: 88 }), portrait: wall(-.25, 2.012, -.082), slide: [wall(-.25, 2.012, -.082), wall(-.57, 1.188, -.04)], drag: .8 }, // two columns at a time on a phone
    window: { landscape: pose(-.35, 1.4, 2.05, { shift: .06 }), portrait: pose(-.45, 1.4, 4.2, { shift: .16 }) },
  },
  paper: 1.4, toys: 1.45,
  hang: { frame_1: [0, .02], frame_2: [-.012, .02], frame_3: [0, .02], frame_4: [-.02, -.03], frame_5: [0, -.03], frame_6: [0, -.03], frame_7: [0, .02] },
  dressing: { box: { x: 1.08, z: .28, turn: 14 }, mug: { x: 1.235, z: .4, turn: -35 }, chair: { x: .3, z: .5, turn: 3 }, monitor: { x: 1.76, z: .25, turn: -20 },
    tv: { x: 1.86, z: 1.72, turn: -30 }, bookcase: { x: -1.75, z: .15, turn: 0 }, window: { x: -.5, z: 0, turn: 0 },
    shelf: { x: 2.299, z: 1.55, turn: -90 }, frames: { x: -2.299, z: 1.65, turn: 90 }, calendar: { x: 2.299, z: .5, turn: -90 } },
}

/** Cameras worked out from the model: how much of the picture the thing fills. `down` is degrees, `shift` puts it in the upper part. */
export const FACE = {
  pc: { landscape: { fill: .63, fov: 46, down: 6, shift: .07, lean: 1 }, portrait: { fill: .96, fov: 40, down: 4, shift: .14, lean: 1 } },
  frame: { landscape: { fill: .8, fov: 40, down: 0, shift: 0, lean: 3 }, portrait: { fill: .9, fov: 40, down: 0, shift: .06, lean: 3 } },
}


/** Outside the window. `seen` is how clearly the blocks show through the haze, `lit` the share of lit windows. */
export const OUTSIDE: Record<Time, { block: string; lit: number; haze: Record<Sky['weather'], [colour: string, seen: number]> }> = {
  day: { block: '#8f9088', lit: 0, haze: { clear: ['#e6e6e3', .16], cloud: ['#d2d5d2', .24], rain: ['#bcc2c1', .3], snow: ['#b7bdbe', .2], fog: ['#dcdcd7', .045] } },
  dusk: { block: '#39424b', lit: .14, haze: { clear: ['#8493a1', .55], cloud: ['#74808b', .6], rain: ['#626e78', .6], snow: ['#7e8993', .4], fog: ['#838c93', .13] } },
  night: { block: '#1d2224', lit: .3, haze: { clear: ['#0d1217', 1], cloud: ['#14191c', 1], rain: ['#12171a', 1], snow: ['#1e2427', .8], fog: ['#2c3031', .35] } },
}
/** Daylight that gets through when the sky isn't clear. */
export const OVERCAST = .75
