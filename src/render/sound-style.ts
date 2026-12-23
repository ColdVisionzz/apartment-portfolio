// Every sound setting lives here. Gains are plain factors: .5 is 6 dB lower, .1 is 20 dB lower. Times are in seconds.

/** Everything together. */
export const MASTER = {
  volume: 1,
  /** How quickly the switch and the door fade. Most of a change is over after three times this. */
  fade: .06,
  /** Nothing gets louder than about this, in dB below full. */
  ceiling: -9,
}

/** How sound spreads in the room. */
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
  /** Volume while something is held or read, and how quickly it gets there. */
  ducked: .3, duck: .18,
}

/** Static between two channels. */
export const BURST = { volume: .11, time: .34, rise: .015 }

/** The tube's hum under a clip without sound: mains overtones the speaker lets through, [Hz, strength]. */
export const HUM = { volume: .05, tones: [[200, 1], [300, .6], [400, .35], [600, .2]] as [number, number][], fade: .15 }
