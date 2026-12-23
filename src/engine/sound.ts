import { BURST, DUCK, HUM, MASTER, MUSIC, PLACE, SPEAKER, TICKS, WINDOW } from '../render/sound-style'
import type { Heard } from '../world/sky'
import { createEffects, fetchSounds, isEffect, type Effect } from './effects'

type Point = readonly [x: number, y: number, z: number]
type Bus = { at: Point; level: GainNode; pan: StereoPannerNode; gain: number; side: number }
const KEY = 'sound'
const LATE = 600 // ms a sound may come late, because its file wasn't in yet

/** All sound on the site goes through here: music, TV, the things in the room and what is outside the window -> duck -> switch -> limiter. */
export function createSound() {
  let on = true, ducked = false
  try { on = localStorage.getItem(KEY) !== 'off' } catch { /* private window: on every time */ }
  let ctx: AudioContext | null = null, graph: ReturnType<typeof build> | null = null, fx: ReturnType<typeof createEffects> | null = null
  let video: HTMLVideoElement | null = null, routed = false, humming = false
  let meant = -Infinity, inside = -Infinity // when the TV and the music were last meant to be heard, ms
  /** Where the visitor is: their head, how far they are inside (0 behind the closed door), how close to sitting at the TV, and how close to standing at the window. */
  let ear: { pos: Point; yaw: number; open: number; sat: number; sill: number } = { pos: [0, 0, 0], yaw: 0, open: 0, sat: 0, sill: 0 }
  let air: Heard | null = null // what can be heard outside
  let song: AudioBufferSourceNode | null = null
  const buses: Bus[] = []
  // Where the things stand that sound by themselves. Null until the room is ready.
  let places: Partial<Record<Effect, Point>> | null = null, furnished = false
  let asked: { name: Effect; at: number }[] = [], coming: { src: AudioScheduledSourceNode; at: number }[] = []

  const FADED = 5 * Math.max(MASTER.fade, PLACE.follow) * 1000 // ms until a fade out is over
  const running = () => ctx?.state === 'running'
  /** Every change slides, so nothing clicks. */
  const slide = (p: AudioParam, to: number, time: number) => p.setTargetAtTime(to, ctx!.currentTime, time)

  function build(c: AudioContext) {
    const gain = (value: number) => new GainNode(c, { gain: value })
    const music = gain(0), tv = gain(0), duck = gain(ducked ? DUCK.volume : 1), effects = gain(1), hall = gain(1 - ear.open), master = gain(0)
    const limiter = new DynamicsCompressorNode(c, { threshold: MASTER.ceiling, knee: 0, ratio: 20, attack: .002, release: .12 })
    const level = gain(10 ** (MASTER.ceiling * .95 * .6 / 20)) // browsers turn a compressor's output up by 60% of what it can take away; this takes it back
    music.connect(duck); tv.connect(duck); hall.connect(effects); duck.connect(master); effects.connect(master)
    master.connect(limiter).connect(level).connect(c.destination)

    // The TV's speaker. The curve leaves quiet sound alone and rounds off the loud.
    const k = SPEAKER.drive, curve = Float32Array.from({ length: 1025 }, (_, i) => { const x = i / 512 - 1; return k ? Math.tanh(k * x) / k : x })
    const speaker = new BiquadFilterNode(c, { type: 'highpass', frequency: SPEAKER.low })
    speaker.connect(new BiquadFilterNode(c, { type: 'lowpass', frequency: SPEAKER.high }))
      .connect(new BiquadFilterNode(c, { type: 'peaking', frequency: SPEAKER.middle.at, gain: SPEAKER.middle.lift, Q: SPEAKER.middle.narrow }))
      .connect(new WaveShaperNode(c, { curve, oversample: '2x' })).connect(gain(SPEAKER.volume)).connect(tv)
    const hum = gain(0); hum.connect(speaker)
    for (const [frequency, strength] of HUM.tones) { const o = new OscillatorNode(c, { frequency }); o.connect(gain(strength)).connect(hum); o.start() }

    // Outside, behind the glass. Heavy rain comes further into the room than the rest.
    const glass = new BiquadFilterNode(c, { type: 'lowpass', frequency: WINDOW.glass }), pane = gain(0), room = gain(0), out = gain(1)
    pane.connect(glass); room.connect(glass); glass.connect(out).connect(master)
    const layer = (to: AudioNode) => { const g = gain(0); g.connect(to); return g }
    const layers = { rain: layer(pane), downpour: layer(room), wind: layer(pane), city: layer(pane) }

    // For `state`: each of the four as it goes into the mix, and what really leaves, left and right.
    const tap = (n: AudioNode, output = 0) => { const a = new AnalyserNode(c, { fftSize: 32768 }); n.connect(a, output); return a }
    const split = new ChannelSplitterNode(c, { numberOfOutputs: 2 }); level.connect(split)
    return { music, tv, duck, effects, hall, master, speaker, hum, glass, pane, room, layers, ears: { music: tap(music), tv: tap(tv), effects: tap(effects), window: tap(out), left: tap(split, 0), right: tap(split, 1) } }
  }

  /** Where a bus is heard from here: how loud, and how far to the side. */
  function aim(b: Bus) {
    const d = b.at.map((v, i) => v - ear.pos[i]), far = Math.hypot(...d) || 1e-6, yaw = ear.yaw * Math.PI / 180
    const side = (d[0] * Math.cos(yaw) - d[2] * Math.sin(yaw)) / far // 1 is straight to the right; something above or below is in the middle
    const gain = ear.open * (PLACE.near / Math.max(PLACE.near, far)) ** PLACE.falloff
    const pan = Math.sign(side) * Math.max(0, Math.abs(side) - PLACE.centre) / (1 - PLACE.centre) * PLACE.width
    if (Math.abs(gain - b.gain) > .001) slide(b.level.gain, b.gain = gain, PLACE.follow)
    if (Math.abs(pan - b.side) > .002) slide(b.pan.pan, b.side = pan, PLACE.follow)
  }
  /** A place in the room to play something from: connect to `level`. */
  function bus(at: Point) {
    const b: Bus = { at, level: new GainNode(ctx!, { gain: 0 }), pan: new StereoPannerNode(ctx!), gain: 0, side: 0 }
    b.level.connect(b.pan).connect(graph!.effects); buses.push(b); aim(b)
    return b
  }

  /** Music and TV from here. The two cross with equal power, so on the way to the TV there is never a gap. None of either in the stairwell. */
  let mixed = ''
  function mix() {
    if (!graph || !fx) return
    const { open, sat, sill } = ear, t = sat * Math.PI / 2, now = performance.now()
    if (`${open} ${sat} ${sill}` !== mixed) {
      mixed = `${open} ${sat} ${sill}`
      slide(graph.music.gain, open * MUSIC.volume * Math.max(MUSIC.beside, Math.cos(t)) * (1 + sill * (WINDOW.music - 1)), PLACE.follow)
      slide(graph.tv.gain, open * Math.sin(t), PLACE.follow)
      slide(graph.hall.gain, 1 - open, PLACE.follow)
      slide(graph.pane.gain, open * sill, PLACE.follow)
      slide(graph.room.gain, open * Math.max(WINDOW.room, sill), PLACE.follow)
    }
    // The track begins when the door opens, and is let go of once the door has been shut for a moment.
    if (open && on) inside = now
    if (open && on && !song && fx.has('music')) { song = fx.source('music', fx.pick('music')!, true); song.connect(graph.music); song.start() }
    else if (song && now - inside > FADED) { song.stop(); song = null }
  }

  const LAYERS = ['rain', 'downpour', 'wind', 'city'] as const
  /** The weather and the city. Each begins when it is first needed. */
  function blow() {
    if (!graph || !fx || !air) return
    for (const name of LAYERS) { if (air[name]) start(name, () => graph!.layers[name]); slide(graph.layers[name].gain, air[name], WINDOW.change) }
    slide(graph.glass.frequency, air.glass, WINDOW.change)
  }
  /** Now and then a bird or a car, while someone stands at the window. */
  const next = { bird: 0, car: 0 }
  function pass() {
    const now = performance.now(), after = ([least, most]: readonly [number, number]) => now + (least + Math.random() * (most - least)) * 1000
    for (const [name, comes, { first, pause }] of [['bird', air?.birds, WINDOW.birds], ['car', air?.cars, WINDOW.cars]] as const) {
      if (!ear.sill || !comes || !on || !running() || !fx?.has(name)) next[name] = 0
      else if (!next[name]) next[name] = after(first)
      else if (now >= next[name]) { fx.play(name, graph!.pane); next[name] = after(pause) }
    }
  }

  /** Lets everything be heard, once the browser lets us. A picture whose sound goes to a sleeping context would stand still, so never before. */
  function open() {
    if (!running() || !on) return
    if (video && !routed) { routed = true; ctx!.createMediaElementSource(video).connect(graph!.speaker) }
    if (video) video.muted = false
    fx ??= createEffects(ctx!, graph!.hall, () => { late(); furnish(); mix(); blow() })
    fx.unpack(!!places)
    late(); furnish(); mix(); blow()
    slide(graph!.hum.gain, humming ? HUM.volume : 0, HUM.fade)
    if (!document.hidden) slide(graph!.master.gain, MASTER.volume, MASTER.fade)
  }
  /** What always sounds: the stairwell, the strip light, the computer's fan, and now and then the radiator. */
  const going = new Set<string>()
  const start = (name: Effect, out: () => AudioNode) => { if (!going.has(name) && fx!.has(name)) { going.add(name); fx!.play(name, out()) } }
  function furnish() {
    if (!fx) return
    start('stairwell', () => graph!.hall)
    if (!places) return
    for (const name of ['hum', 'fan'] as const) if (places[name]) start(name, () => bus(places![name]!).level)
    if (!places.radiator || furnished) return
    furnished = true
    const pipe = bus(places.radiator), wait = () => (TICKS[0] + Math.random() * (TICKS[1] - TICKS[0])) * 1000, tick = () => { if (running()) fx!.play('radiator', pipe.level); setTimeout(tick, wait()) }
    setTimeout(tick, wait())
  }
  /** Plays what was asked for before its file was in, unless the moment has passed. */
  function late() {
    const now = performance.now(), all = asked.filter(a => now - a.at < LATE)
    asked = all.filter(a => !fx!.has(a.name))
    for (const a of all) if (fx!.has(a.name)) sound.play(a.name, Math.max(0, a.at - now) / 1000)
  }
  const wake = () => { if (ctx && !document.hidden) ctx.resume().then(open, () => { /* the next press tries again */ }) }
  document.addEventListener('visibilitychange', () => { if (document.hidden) void ctx?.suspend(); else wake() })

  const sound = {
    /** Any press or key, in its own event: the browser only starts sound there. Cheap once it runs. */
    press() {
      if (document.hidden || !on) return
      if (!ctx) try { void fetchSounds(!!places); ctx = new AudioContext(); graph = build(ctx) } catch { ctx = null; return } // no sound on this machine
      if (running()) { if (!routed || video?.muted) open() } else wake()
    },
    get on() { return on },
    /** The switch. Remembered on this device. */
    set(next: boolean) {
      on = next
      try { localStorage.setItem(KEY, on ? 'on' : 'off') } catch { /* private window */ }
      if (on) { sound.press(); open() } else { sound.cancel(); if (graph) slide(graph.master.gain, 0, MASTER.fade) }
    },
    /** The TV's picture. Its sound goes through the speaker from then on. Calling again changes nothing. */
    tv(element: HTMLVideoElement) { if (video) return; video = element; open() },
    /** The room is ready, and this is where the things stand that sound by themselves. Only now does the rest load, the window last, and nothing at all while the sound is off. */
    ready(all: Partial<Record<Effect, Point>>) { places = all; if (on) void fetchSounds(true); open() },
    /** What there is to hear outside from now on. */
    outside(next: Heard) { air = next; blow() },
    /** One of the small sounds, in `wait` seconds. False if nothing sounds, or not yet. */
    play(name: string, wait = 0): boolean {
      if (!on || !isEffect(name)) return false
      if (!fx?.has(name) || !running()) { asked.push({ name, at: performance.now() + wait * 1000 }); return false }
      const src = fx.play(name, graph!.effects, wait), now = ctx!.currentTime
      coming = coming.filter(c => c.at > now); if (src && wait) coming.push({ src, at: now + wait })
      return !!src
    },
    /** Forgets what was still to come. */
    cancel() { asked = []; if (ctx) coming.forEach(c => { if (c.at > ctx!.currentTime) c.src.stop() }); coming = [] },
    /** Whether the TV can be heard now, so it plays on when nobody looks, and until a fade out is over. */
    heard: () => running() && routed && !document.hidden && performance.now() - meant < FADED,
    /** A short, soft burst of static from the TV. */
    burst() {
      const buffer = sound.heard() && fx?.pick('static')
      if (!buffer) return
      const t = ctx!.currentTime, src = fx!.source('static', buffer, false), g = new GainNode(ctx!, { gain: 0 })
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(BURST.volume, t + BURST.rise)
      g.gain.setValueAtTime(BURST.volume, t + BURST.time * .5); g.gain.linearRampToValueAtTime(0, t + BURST.time)
      src.connect(g).connect(graph!.speaker); src.start()
      src.onended = () => g.disconnect()
    },
    /** The tube's hum, for a clip without sound. */
    hum(next: boolean) { if (next === humming) return; humming = next; if (graph) slide(graph.hum.gain, next ? HUM.volume : 0, HUM.fade) },
    /** Every frame: where the visitor's head is, in the room's metres and degrees (positive to the left). `open`: 1 in the room, 0 behind the closed door. `sat`: 1 in front of the TV, 0 elsewhere, and between the two on the way. `sill`: the same for the window. */
    place(pos: Point, yaw: number, open: number, sat: number, sill: number) {
      ear = { pos, yaw, open, sat, sill }
      if (on && open && sat) meant = performance.now()
      if (graph) { buses.forEach(aim); mix(); pass() }
    },
    /** Music and TV go down a little while something is held or read. */
    duck(next: boolean) { if (next === ducked) return; ducked = next; if (graph) slide(graph.duck.gain, ducked ? DUCK.volume : 1, DUCK.time) },
    /** For tests: the last `n` samples of music, TV, effects and window as they are after the switch, and of what really leaves. `rms` and `peak` are 0 to 1. A sleeping context sends nothing out. */
    state(n = 4096) {
      const measure = (a: AnalyserNode | undefined, gain = 1) => {
        const d = new Float32Array(a?.fftSize ?? 0); if (running()) a?.getFloatTimeDomainData(d)
        const s = d.subarray(-n)
        return { rms: gain * Math.sqrt(s.reduce((t, v) => t + v * v, 0) / (s.length || 1)), peak: gain * s.reduce((t, v) => Math.max(t, Math.abs(v)), 0) }
      }
      const master = graph?.master.gain.value ?? 0, duck = graph?.duck.gain.value ?? 1, e = graph?.ears
      return {
        context: ctx?.state ?? 'none', on, ducked, muted: video?.muted ?? true, duck, master, song: !!song, count: fx?.count() ?? {},
        music: measure(e?.music, master * duck), tv: measure(e?.tv, master * duck), effects: measure(e?.effects, master), window: measure(e?.window, master), left: measure(e?.left), right: measure(e?.right),
      }
    },
    /** For tests. */
    track: (name = 'music') => fx?.loop(name) ?? null,
  }
  return sound
}
export type Sound = ReturnType<typeof createSound>
