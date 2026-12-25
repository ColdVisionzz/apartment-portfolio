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
/** Standing screen, lying screen, and a lying phone: short and wide. */
export type Shape = 'portrait' | 'landscape' | 'low'
/** `rests`: on a standing phone, the places a swipe goes between, left to right. `portrait` is the one the view starts at.
 *  `drag` is how many of them a finger passes right across the screen. `fit` works the pose out for the exact shape of the window. */
export type Framing = { landscape: Pose; portrait: Pose; low?: Pose; rests?: Pose[]; drag?: number; fit?: (shape: Shape, aspect: number) => Pose }
/** Lying screens up to this many CSS px high count as a lying phone. */
export const LOW = 500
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
export const HEIGHT = { landscape: 450, portrait: 480, low: 450 }
export const PIXELS = { bits: 5, dither: .9, scanlines: .05 }
/** Degrees; `finger` is degrees per px of a sideways drag. */
export const LEAN = { mouse: 5, finger: .03, pitch: 2, ease: 6 }
/** What a thing that lights up looks like: how much of its own colour turns into the one in `GLOWS`, and how much brighter it gets.
 *  `dark` and `light` are how bright that colour is where the thing is black and where it is white, so its print and shading show through.
 *  `glass` is the share of all this that a lit screen or a window pane takes. */
export const HIGHLIGHT = { colour: .45, lift: .22, dark: .48, light: 1.35, glass: .14 }
/** What is read, and how many times it is looked at across one of the room's pixels: its letters stay whole when they are shrunk that far. */
export const PRINT = { looks: 4, on: ['cereal', 'book_1', 'book_2', 'book_3', 'book_4', 'print_calendar', 'print_cv', 'print_cv_page', 'print_noticeboard', 'print_flyer', 'print_ad', 'print_figurines', 'print_player', 'print_door'] }
/** A print whose black has to be as black as on the flyer beside it: how light its own black ink is, as light from 0 to 1, and `dark` in `HIGHLIGHT` while it is lit. */
export const INK: Record<string, { black: number; dark: number }> = { print_ad: { black: .018, dark: 0 } }
/** Where the usual highlight isn't right, by thing or by material: how much of it, and how much brighter its colour. The flyer is read while it is lit.
 *  Light blue has to win over the yellow of the cereal box. The diplomas in the room and the window frame are brown, the suitcase is black, the player has black and orange, the door is brown too, and the padlock has the opposite colour of its own. */
export const STRENGTH: Record<string, [much: number, bright: number]> = { print_flyer: [.35, 1], diplomas: [1.35, 1.25], print_diplomas: [.7, 1.4], cereal: [1.25, 1], window: [1.1, 1.4], figurine_door: [1.5, 1.35], figurine_player: [1.5, 1.2], figurine_suitcase: [1.4, 1.3], figurine_padlock: [1.5, 1.1] }
/** The colour each thing takes on. Side by side they are never alike. */
export const GLOWS: Record<string, string> = {
  bookshelf: '#f4b47c', cereal: '#58b4ff', pc: '#aee6c4', tv: '#cbb6f2', figurines: '#f5aaa4', diplomas: '#ffd95e', window: '#c2ebea', calendar: '#f7b0cb',
  book_1: '#f4b47c', book_2: '#a3d3f0', book_3: '#aee6c4', book_4: '#f5aaa4',
  figurine_door: '#ffa040', figurine_player: '#d3e58f', figurine_suitcase: '#f5aaa4', figurine_bouncer: '#a3d3f0', figurine_padlock: '#cbb6f2', figurine_light: '#aee6c4',
  frame_1: '#f3e09a', frame_2: '#a3d3f0', frame_3: '#f5aaa4', frame_4: '#aee6c4', frame_5: '#f4b47c', frame_6: '#cbb6f2', frame_7: '#c2ebea', frame_8: '#f7b0cb', frame_9: '#d3e58f',
  handle: '#f4b47c', cv: '#a3d3f0', slot: '#f3e09a', light: '#aee6c4', noticeboard: '#f5aaa4', ad: '#fff0cf', note: '#f5aaa4', button_up: '#cbb6f2', button_down: '#aee6c4',
}
/** The idle hint, in seconds: how long without input before it starts, the time between two things, and how long one takes to come and to go. */
export const HINT = { after: 1, between: .1, come: .25, go: .25 }
/** Walking in with a standing phone: seconds from the first resting place to the last, and back to the desk. */
export const SWEEP = { out: 2.8, home: 1.5 }
/** Seconds. The camera drops and tilts a little on the way, lowest at about two thirds, and settles. */
export const GLIDE = { time: .75, drop: .045, tilt: 1.6 }
/** Seconds the walk through the door takes, the first time and after that. */
export const INTRO = { first: 4.6, again: 2 }
const pose = (x: number, y: number, z: number, p: Partial<Pose> = {}): Pose => ({ pos: [x, y, z], yaw: 0, pitch: 0, fov: 50, shift: 0, lean: 12, ...p })
/** Phone cameras along the figurine shelf, the wall of diplomas and the shelf of job books, by where they stand. */
/** The figurine shelf with everything on it: where its board meets the wall, and how much larger it is than it was modelled, so that all of them can be told apart from the doorway. `along`: where each stands, metres from the middle of the board as it was before the fifth came. */
export const TOYS = { x: 2.3, y: 1.67, z: 1.4, size: 1.6, board: [-.55, .35], along: { door: -.491, player: -.353, suitcase: -.216, bouncer: -.055, padlock: .088, light: .219 }, turn: { door: -76, player: -80, suitcase: -90, bouncer: -90, padlock: -90, light: -98 } } as const
/** A camera in front of it, metres from the wall, above the board and along it, in the model's own size. */
const toys = (away: number, up: number, along: number, p: Partial<Pose>) => pose(TOYS.x - away * TOYS.size, TOYS.y + up * TOYS.size, TOYS.z + along * TOYS.size, { yaw: -90, lean: 5, ...p })
const shelf = (away: number, along: number) => toys(away, .05, along, { fov: 28, shift: .01 }), wall = (x: number, z: number, shift: number) => pose(x, 1.5, z, { yaw: 90, shift })
/** The CV slides out of the slot before it comes to the hand: the share of the way that takes, metres, and seconds for all of the way. */
export const OUT = .35, SLIDE = { far: .078, time: .8 }
export const HELD = { /** The size of the pixels of what is held, in the room's pixels. Only the CV has smaller ones, so that it can be read. */ pixels: 1, cv: .5, /** Degrees a second that a disc in it turns. */ spin: 30, fov: 28, fill: .85, fillWidth: .92, rise: .022, dim: .38, /** What the other figurines fade to behind the one in the hand, so its outline is clear. */ others: '#1d3020', lift: .5, zoom: [.8, 2.6], /** On a lying phone, where the buttons are a bigger part of the height. */ low: { fill: .75, rise: .045 }, /** With its text beside it: how much of the left half it may reach across. */ beside: .94, ambient: .86, key: .22 } as const

/** The computer's glass. `blink` is ms between the cursor's two states. */
export const MONITOR = { glow: 1, blink: 530 }
/** The calendar's page when it turns: metres, the radius of its bend, seconds, and the colour of its back. `scale` is how much bigger the calendar hangs than it was modelled. */
export const LEAF = { scale: 5 / 3, w: .4, h: .6, r: .014, time: .55, back: '#d3c9aa' }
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
    landscape: pose(0, 1.6, 3.2, { shift: .19 }), low: pose(0, 1.3, 2.35, { shift: .2 }),
    portrait: pose(-.275, 1.6, 4.5, { shift: .16, lean: 3 }), // far enough back for the noticeboard
  },
  close: {
    landscape: pose(0, .69, .54, { pitch: -5, lean: 4 }), low: pose(0, .67, .36, { pitch: -5, lean: 4 }),
    portrait: pose(0, .7, .74, { pitch: -5, lean: 3 }),
  },
}

/** A standing phone's resting places in the room, near enough for things to fill most of the height: diplomas and bookshelf, window, desk and calendar, TV and figurines. */
const HUB = [pose(-.6, 1.6, 4.65, { yaw: 19, pitch: -8, fov: 43 }), pose(-.4, 1.6, 4.65, { yaw: 2.5, pitch: -8, fov: 41 }), pose(.3, 1.6, 4.65, { yaw: -12.2, pitch: -8, fov: 43 }), pose(-.2, 1.6, 4, { yaw: -41, pitch: -8, fov: 50 })]

export const ROOM: SceneStyle & {
  /** Where the front door stands, z in the room. */
  doorway: number
  /** Just inside the door, where the intro stops for a breath. */
  step: Framing
  cameras: Record<Exclude<ViewId, 'door' | 'noticeboard' | 'pc' | 'tv' | 'calendar'>, Framing>
  /** How much brighter than painted the diplomas' paper and the figurines are, so they stand out from the dark wall. */
  paper: number; toys: number
  /** Where frames hang other than in the model, metres right and up. */
  hang: Record<string, [x: number, y: number]>
  dressing: Record<'box' | 'mug' | 'chair' | 'monitor' | 'tv' | 'bookcase' | 'window' | 'shelf' | 'frames' | 'calendar' | 'bed', Placed>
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
      landscape: pose(0, 1.6, 4.3, { pitch: -8, fov: 65 }), low: pose(0, 1.45, 4.35, { pitch: -7, fov: 55 }),
      portrait: HUB[2], rests: HUB, drag: 1.2,
    },
    cereal: { landscape: pose(1.08, 1.22, 1.17, { pitch: -20, fov: 46 }), low: pose(1.1, 1.1, 1.08, { pitch: -16 }), portrait: pose(1.145, 1.5, 1.3, { pitch: -27, fov: 46, shift: .045 }) },
    bookshelf: { landscape: pose(-1.66, 1.4, 1.35, { pitch: -8 }), low: pose(-1.72, 1.37, .92, { pitch: -3 }), portrait: pose(-1.775, 1.3, 1.47, { shift: .08 }) }, // four spines fill a phone
    figurines: { // two at a time on a phone, whole, and nothing of the next
      landscape: toys(.9, .065, -.129, { fov: 40 }), low: toys(.74, .065, -.129, { fov: 38 }), portrait: shelf(1.35, -.414), rests: [shelf(1.35, -.414), shelf(1.42, -.135), shelf(1.35, .157)], drag: 1.15,
    },
    diplomas: { landscape: pose(-.94, 1.535, 1.68, { yaw: 88 }), low: pose(-.94, 1.535, 1.81, { yaw: 88 }), portrait: wall(-.25, 2.012, .05), rests: [wall(-.25, 2.012, .05), wall(-.57, 1.188, -.04)], drag: .9 }, // two columns at a time on a phone
    window: { landscape: pose(-.35, 1.4, 2.05, { shift: .06 }), low: pose(-.42, 1.4, 1.66), portrait: pose(-.45, 1.4, 4.2, { shift: .16 }) },
  },
  paper: 1.4, toys: 1,
  hang: { frame_1: [0, .02], frame_2: [-.012, .02], frame_3: [0, .02], frame_4: [-.02, -.03], frame_5: [0, -.03], frame_6: [0, -.03], frame_7: [0, .02] },
  dressing: { box: { x: 1.08, z: .44, turn: -15 }, mug: { x: 1.29, z: .49, turn: -35 }, chair: { x: .3, z: .5, turn: 3 }, monitor: { x: 1.76, z: .25, turn: -20 },
    tv: { x: 1.86, z: 1.72, turn: -30 }, bookcase: { x: -1.75, z: .15, turn: 0 }, window: { x: -.5, z: 0, turn: 0 },
    shelf: { x: 2.299, z: TOYS.z, turn: -90 }, frames: { x: -2.299, z: 1.65, turn: 90 }, calendar: { x: .72, z: .006, turn: 0 }, bed: { x: -1.8, z: 2.5, turn: 0 } },
}

/** Cameras worked out from the model: how much of the picture the thing fills, of the height and at most of the width. `down` is degrees, `shift` puts it in the upper part. */
export const FACE = {
  pc: { landscape: { fill: .63, fov: 46, down: 6, shift: .07, lean: 1 }, portrait: { fill: .96, fov: 40, down: 4, shift: .14, lean: 1 }, low: { fill: .9, fov: 46, down: 3, shift: .02, lean: 1 } },
  frame: { landscape: { fill: .8, fov: 40, down: 0, shift: 0, lean: 3 }, portrait: { fill: .9, fov: 40, down: 0, shift: .06, lean: 3 }, low: { fill: .82, fov: 40, down: 0, shift: 0, lean: 3 } },
  /** The two certificates are small. As near as the others, the wallpaper round them would be all blocks. */
  small: { fill: .6, fov: 40, down: 0, shift: 0, lean: 3 },
  /** With the ad that hangs from its lower edge. */
  board: { landscape: { fill: .875, fov: 40, down: 0, shift: .05, lean: 3 }, portrait: { fill: .9, wide: .94, fov: 40, down: 0, shift: .05, lean: 3 }, low: { fill: .875, fov: 40, down: 0, shift: .05, lean: 3 } },
  // Whole, with room for a button and a name under it. On a lying phone it takes all of the height.
  calendar: { landscape: { fill: .82, fov: 40, down: 0, shift: .055, lean: 3 }, portrait: { fill: .82, wide: .94, fov: 40, down: 0, shift: .03, lean: 3 }, low: { fill: .96, fov: 40, down: 0, shift: 0, lean: 2 } },
  // Measured with its depth, a TV that looks 80% high is .875.
  tv: { landscape: { fill: .875, fov: 40, down: 0, shift: 0, lean: 2.5 }, portrait: { fill: .8, wide: .9, fov: 46, down: 0, shift: -.1, lean: 2 }, low: { fill: .875, fov: 40, down: 0, shift: 0, lean: 2.5 } },
}


/** The painted view from the window: how far it reaches, in metres sideways or up per metre away, and dots per such unit. After a change run `npx tsx scripts/outside.ts`. */
export const OUTLOOK = { left: -.7, right: .5, top: .3, bottom: -.42, dots: 640 }
/** Outside the window. `light` tints the painted yard, `lamps` is how strongly windows and lamp posts glow (`few`: only those that are on early), `haze` the sky and how thick the air is. */
export const OUTSIDE: Record<Time, { light: string; lamps: number; few: boolean; haze: Record<Sky['weather'], [colour: string, thick: number]> }> = {
  day: { light: '#e2e3df', lamps: 0, few: true, haze: { clear: ['#e6e6e3', .6], cloud: ['#d2d5d2', .75], rain: ['#bcc2c1', 1.3], snow: ['#c3c8c8', 1.4], fog: ['#d6d6d1', 3.2] } },
  dusk: { light: '#7d8792', lamps: .6, few: true, haze: { clear: ['#8493a1', .9], cloud: ['#74808b', 1], rain: ['#626e78', 1.5], snow: ['#7e8993', 1.7], fog: ['#7c858c', 4.5] } },
  night: { light: '#3a4042', lamps: .75, few: false, haze: { clear: ['#151a1e', .6], cloud: ['#1d2224', .8], rain: ['#1a2023', 1.2], snow: ['#2a3032', 1.5], fog: ['#2c3031', 4] } },
}
/** Daylight that gets through when the sky isn't clear. */
export const OVERCAST = .75
