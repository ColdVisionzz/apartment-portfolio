import { BURST, HUM, MASTER, PLACE, SPEAKER, TICKS } from '../render/sound-style'
import { createEffects, type Effect } from './effects'

type Point = readonly [x: number, y: number, z: number]
type Bus = { at: Point; level: GainNode; pan: StereoPannerNode; gain: number; side: number }
const KEY = 'sound'

/** All sound on the site goes through here: things in the room -> their place in it -> duck -> switch -> limiter. */
export function createSound() {
  let on = true, ducked = false
  try { on = localStorage.getItem(KEY) !== 'off' } catch { /* private window: on every time */ }
  let ctx: AudioContext | null = null, graph: ReturnType<typeof build> | null = null
  let video: HTMLVideoElement | null = null, tvAt: Point = [0, 0, 0], tvBus: Bus | null = null, routed = false, humming = false
  let hallLevel = -1
  let meant = -Infinity // when the TV was last meant to be heard, ms
  let ear: { pos: Point; yaw: number; open: number } = { pos: [0, 0, 0], yaw: 0, open: 0 }
  const buses: Bus[] = []
  // The other sounds: where the things stand that make them, what was asked for before they existed, and what is still to come.
  let places: Partial<Record<Effect, Point>> | null = null, fx: ReturnType<typeof createEffects> | null = null, furnished = false
  let asked: { name: Effect; wait: number; at: number }[] = [], coming: { src: AudioScheduledSourceNode; at: number }[] = []

  const FADED = 5 * Math.max(MASTER.fade, PLACE.follow) * 1000 // ms until a fade out is over
  const running = () => ctx?.state === 'running'
  /** Every change slides, so nothing clicks. */
  const slide = (p: AudioParam, to: number, time: number) => p.setTargetAtTime(to, ctx!.currentTime, time)

  function build(c: AudioContext) {
    const gain = (value: number) => new GainNode(c, { gain: value })
    const duck = gain(ducked ? SPEAKER.ducked : 1), master = gain(0), hall = gain(1 - ear.open); hall.connect(duck)
    const limiter = new DynamicsCompressorNode(c, { threshold: MASTER.ceiling, knee: 0, ratio: 20, attack: .002, release: .12 })
    const level = gain(10 ** (MASTER.ceiling * .95 * .6 / 20)) // browsers turn a compressor's output up by 60% of what it can take away; this takes it back
    // What really leaves, left and right, for `state`.
    const split = new ChannelSplitterNode(c, { numberOfOutputs: 2 }), ears = [0, 1].map(i => { const a = new AnalyserNode(c, { fftSize: 4096 }); split.connect(a, i); return a })
    duck.connect(master).connect(limiter).connect(level).connect(c.destination); level.connect(split)

    // The TV's speaker. The curve leaves quiet sound alone and rounds off the loud.
    const k = SPEAKER.drive, curve = Float32Array.from({ length: 1025 }, (_, i) => { const x = i / 512 - 1; return k ? Math.tanh(k * x) / k : x })
    const tv = new BiquadFilterNode(c, { type: 'highpass', frequency: SPEAKER.low }), cone = gain(SPEAKER.volume)
    tv.connect(new BiquadFilterNode(c, { type: 'lowpass', frequency: SPEAKER.high }))
      .connect(new BiquadFilterNode(c, { type: 'peaking', frequency: SPEAKER.middle.at, gain: SPEAKER.middle.lift, Q: SPEAKER.middle.narrow }))
      .connect(new WaveShaperNode(c, { curve, oversample: '2x' })).connect(cone)

    const hum = gain(0); hum.connect(tv)
    for (const [frequency, strength] of HUM.tones) { const o = new OscillatorNode(c, { frequency }); o.connect(gain(strength)).connect(hum); o.start() }
    const noise = new AudioBuffer({ length: Math.ceil(BURST.time * c.sampleRate), sampleRate: c.sampleRate }), data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    return { duck, master, hall, ears, tv, cone, hum, noise }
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
  /** A place in the room to play something from: connect to `level`. Null until the first press. */
  function bus(at: Point) {
    if (!ctx || !graph) return null
    const b: Bus = { at, level: new GainNode(ctx, { gain: 0 }), pan: new StereoPannerNode(ctx), gain: 0, side: 0 }
    b.level.connect(b.pan).connect(graph.duck); buses.push(b); aim(b)
    return b
  }

  /** Lets the TV be heard, once the browser lets us. A picture whose sound goes to a sleeping context would stand still, so never before. */
  function open() {
    if (!running() || !on) return
    if (video && !routed) {
      routed = true
      ctx!.createMediaElementSource(video).connect(graph!.tv)
      tvBus = bus(tvAt); graph!.cone.connect(tvBus!.level)
    }
    if (video) video.muted = false
    fx ??= createEffects(ctx!, graph!.hall)
    furnish()
    for (const a of asked) if (performance.now() - a.at < 800) sound.play(a.name, a.wait)
    asked = []
    slide(graph!.hum.gain, humming ? HUM.volume : 0, HUM.fade)
    if (!document.hidden) slide(graph!.master.gain, MASTER.volume, MASTER.fade)
  }
  /** What always sounds: the strip light, the computer's fan, the stairwell, and now and then the radiator. */
  function furnish() {
    if (furnished || !fx || !places) return
    furnished = true
    fx.loop('stairwell', graph!.hall)
    for (const name of ['hum', 'fan'] as const) if (places[name]) fx.loop(name, bus(places[name])!.level)
    const pipe = places.radiator && bus(places.radiator), tick = () => { if (pipe && running()) fx!.play('radiator', pipe.level); setTimeout(tick, (TICKS[0] + Math.random() * (TICKS[1] - TICKS[0])) * 1000) }
    setTimeout(tick, TICKS[0] * 1000)
  }
  const wake = () => { if (ctx && !document.hidden) ctx.resume().then(open, () => { /* the next press tries again */ }) }
  document.addEventListener('visibilitychange', () => { if (document.hidden) void ctx?.suspend(); else wake() })

  const sound = {
    /** Any press or key, in its own event: the browser only starts sound there. Cheap once it runs. */
    press() {
      if (document.hidden || (!on && !routed)) return
      if (!ctx) try { ctx = new AudioContext(); graph = build(ctx) } catch { ctx = null; return } // no sound on this machine
      if (running()) { if (!routed || video?.muted) open() } else wake()
    },
    get on() { return on },
    /** The switch. Remembered on this device. */
    set(next: boolean) {
      on = next
      try { localStorage.setItem(KEY, on ? 'on' : 'off') } catch { /* private window */ }
      if (on) { sound.press(); open() } else if (graph) slide(graph.master.gain, 0, MASTER.fade)
    },
    /** The TV's picture and where it stands. Calling again changes nothing. */
    tv(element: HTMLVideoElement, at: Point) { if (video) return; video = element; tvAt = at; open() },
    /** Where the things stand that sound by themselves. */
    at(all: Partial<Record<Effect, Point>>) { places = all; furnish() },
    /** One of the small sounds, in `wait` seconds. False if nothing sounds, or not yet. */
    play(name: Effect, wait = 0): boolean {
      if (!on) return false
      if (!fx || !running()) { asked.push({ name, wait, at: performance.now() }); return false }
      const src = fx.play(name, graph!.master, wait), now = ctx!.currentTime
      coming = coming.filter(c => c.at > now); if (src && wait) coming.push({ src, at: now + wait })
      return !!src
    },
    /** Forgets what was still to come. */
    cancel() { asked = []; if (ctx) coming.forEach(c => { if (c.at > ctx!.currentTime) c.src.stop() }); coming = [] },
    /** Whether the TV can be heard now, so it plays on when nobody looks, and until a fade out is over. */
    heard: () => running() && routed && !document.hidden && performance.now() - meant < FADED,
    /** A short, soft burst of static from the TV. */
    burst() {
      if (!sound.heard()) return
      const t = ctx!.currentTime, src = new AudioBufferSourceNode(ctx!, { buffer: fx?.static() ?? graph!.noise }), g = new GainNode(ctx!, { gain: 0 })
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(BURST.volume, t + BURST.rise)
      g.gain.setValueAtTime(BURST.volume, t + BURST.time * .5); g.gain.linearRampToValueAtTime(0, t + BURST.time)
      src.connect(g).connect(graph!.tv); src.start()
      src.onended = () => g.disconnect()
    },
    /** The tube's hum, for a clip without sound. */
    hum(next: boolean) { if (next === humming) return; humming = next; if (graph) slide(graph.hum.gain, next ? HUM.volume : 0, HUM.fade) },
    /** Every frame: where the visitor's head is, in the room's metres and degrees (positive to the left). `open`: 1 in the room, 0 behind the closed door. */
    place(pos: Point, yaw: number, open: number) { ear = { pos, yaw, open }; if (on && open) meant = performance.now(); if (!graph) return; buses.forEach(aim); if (Math.abs(1 - open - hallLevel) > .001) slide(graph.hall.gain, hallLevel = 1 - open, PLACE.follow) },
    /** Lower while something is held or read. */
    duck(next: boolean) { if (next === ducked) return; ducked = next; if (graph) slide(graph.duck.gain, ducked ? SPEAKER.ducked : 1, SPEAKER.duck) },
    bus,
    /** For tests: leaves only the TV, so its level can be measured. */
    alone() { fx = { loop() {}, play: () => null, static: () => null }; furnished = true },
    /** For tests: `rms` and `peak` are measured on what leaves the limiter, left and right. A sleeping context sends nothing out. */
    state() {
      const out = (graph?.ears ?? []).map(a => { const d = new Float32Array(a.fftSize); if (running()) a.getFloatTimeDomainData(d); return d })
      const rms = out.map(d => Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length)), peak = out.map(d => d.reduce((s, v) => Math.max(s, Math.abs(v)), 0))
      return {
        context: ctx?.state ?? 'none', on, ducked, muted: video?.muted ?? true,
        gain: tvBus?.gain ?? 0, pan: tvBus?.pan.pan.value ?? 0, duck: graph?.duck.gain.value ?? 1, master: graph?.master.gain.value ?? 0,
        rms: [rms[0] ?? 0, rms[1] ?? 0], peak: [peak[0] ?? 0, peak[1] ?? 0],
      }
    },
  }
  return sound
}
export type Sound = ReturnType<typeof createSound>
