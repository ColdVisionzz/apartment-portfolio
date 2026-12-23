// Every sound setting lives here. Gains are plain factors: .5 is 6 dB lower, .1 is 20 dB lower. Times are in seconds.

/** Everything together. */
export const MASTER = {
  volume: 1,
  /** How quickly the switch and the door fade. Most of a change is over after three times this. */
  fade: .06,
  /** Nothing gets louder than about this, in dB below full. */
  ceiling: -9,
}

/** The music in the apartment. The file is at about -20 LUFS. */
export const MUSIC = {
  /** Low background, everywhere inside. */
  volume: .16,
  /** What is left of it in front of the TV. */
  beside: .05,
}

/** How much lower everything in the room is while something is held or read, and how quickly it gets there. */
export const DUCK = { volume: .5, time: .18 }

/** How the small sounds of the room spread. */
export const PLACE = {
  /** Metres from which a thing is at its own full volume. Closer is no louder. */
  near: 1.6,
  /** How fast it fades with distance: 1 is as in the open (half at twice as far), higher keeps it nearer the thing. */
  falloff: 1.6,
  /** How far to one side it can go, 0 to 1, and how much off centre still counts as straight ahead (.2 is 11 degrees, so leaning doesn't move it). */
  width: .85, centre: .2,
  /** How quickly level and side follow the camera. */
  follow: .08,
}

/** The old TV's speaker. Clips arrive evened out to -20 LUFS. */
export const SPEAKER = {
  /** Volume right in front of it. Background level at most. */
  volume: .35,
  /** Hz. What the small speaker leaves out below and above. */
  low: 180, high: 5000,
  /** The lifted middle: Hz, dB, and how narrow. */
  middle: { at: 1400, lift: 3.5, narrow: .8 },
  /** Distortion: 0 is clean, 1 a touch, 4 broken. Only the loud parts change. */
  drive: 1.2,
}

/** Static between two channels. */
export const BURST = { volume: .6, time: .34, rise: .015 }

/** The tube's hum under a clip without sound: mains overtones the speaker lets through, [Hz, strength]. */
export const HUM = { volume: .05, tones: [[200, 1], [300, .6], [400, .35], [600, .2]] as [number, number][], fade: .15 }

/** What is heard at the window, through the glass. How loud each recording is stands in EFFECTS; the numbers here are factors of that. */
export const WINDOW = {
  /** Hz. What the glass lets through, and what is left when snow or fog lies over everything. */
  glass: 2800, muffled: 450,
  /** What is left of the music while the visitor stands there. */
  music: .7,
  /** Heavy rain everywhere else in the room. */
  room: .16,
  /** How quickly it follows when the weather changes, in seconds. */
  change: 1.2,
  /** WMO codes that count as heavy rain: heavy rain, also freezing, violent showers and thunder. All other rain is light. */
  heavy: [65, 67, 82, 95, 96, 99],
  /** Wind in m/s: from where it is heard, and where it is at its loudest. In between it grows from half. */
  wind: { from: 8, full: 14 },
  /** The city: by day, from and until these hours, and what is left of it at night and under snow or fog. */
  city: { from: 6, until: 21, night: .5, hushed: .35 },
  /** Birds sing from sunrise until this hour, when the sky is clear or has some clouds (WMO code 2). */
  morning: 10,
  /** Seconds, at least and at most: until the first one after coming to the window, and between two. */
  birds: { first: [2, 9], pause: [12, 45] }, cars: { first: [6, 30], pause: [40, 120] },
} as const

/** The small sounds. Every recording is brought to the same level (its loudest twentieth of a second at -20 dB, or less for a sharp one), so `volume` says how loud a sound is next to the others.
 *  `loop` goes round and round, `echo` answers in the stairwell, `soon` is needed at the closed door, before the rest is in, and `far` is only heard at the window and loads last, after the music.
 *  A recording with the same name in `assets-raw/audio/` takes over after `npm run audio`. */
type Small = { volume: number; loop?: true; echo?: true; soon?: true; far?: true }
const small = <K extends string>(all: Record<K, Small>): Record<K, Small> => all
export const EFFECTS = small({
  // The front door
  lock: { volume: .18, echo: true, soon: true }, door: { volume: .15, echo: true, soon: true }, shut: { volume: .2, soon: true }, stone: { volume: .17, echo: true, soon: true },
  timer: { volume: .2, echo: true, soon: true }, flap: { volume: .16, echo: true, soon: true }, paper: { volume: .17, soon: true },
  // What always sounds. `stairwell` is made in code
  stairwell: { volume: .02, loop: true }, hum: { volume: .02, loop: true }, fan: { volume: .025, loop: true }, radiator: { volume: .1 },
  // In the hand
  card: { volume: .2 }, card_down: { volume: .19 }, slide: { volume: .15 }, book: { volume: .18 }, book_down: { volume: .18 }, plastic: { volume: .16 }, plastic_down: { volume: .18 },
  box: { volume: .15 }, page: { volume: .18 }, calendar: { volume: .18 }, frame: { volume: .18 }, lino: { volume: .16 },
  // The computer and the TV
  click: { volume: .16 }, key: { volume: .14 }, disk: { volume: .12 }, button: { volume: .18 }, static: { volume: 1 },
  // Useless things
  rustle: { volume: .15 }, chair: { volume: .16 }, mug: { volume: .16 }, vhs: { volume: .16 },
  sigh: { volume: .25 },
  // Outside the window
  rain: { volume: .085, loop: true, far: true }, downpour: { volume: .14, loop: true, far: true }, wind: { volume: .16, loop: true, far: true }, city: { volume: .045, loop: true, far: true },
  bird: { volume: .1, far: true }, car: { volume: .05, far: true },
})
/** How much faster or slower a sound may be each time, so it is never quite the same. */
export const VARY = .08
/** The stairwell's answer: how long it rings, and how loud. */
export const ECHO = { time: 1.6, volume: .35 }
/** Seconds between two ticks of the radiator, at least and at most. */
export const TICKS = [5, 16] as const
/** Degrees the cereal box is turned between two rattles. */
export const RATTLES = 150
