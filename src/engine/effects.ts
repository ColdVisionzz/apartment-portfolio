import files from '../content/audio.json'
import { ECHO, EFFECTS } from '../render/sound-style'

export type Effect = keyof typeof EFFECTS
const names = Object.keys(EFFECTS) as Effect[]
const TAU = 2 * Math.PI

/** Every small sound of the house, made by arithmetic: a value from -1 to 1 for each moment `t`, in seconds. The sigh has none: only a real recording will do. Static is made where the TV's burst is. */
function make(name: Effect, rate: number): Float32Array<ArrayBuffer> | null {
  const { time } = EFFECTS[name], n = Math.round(time * rate)
  if (name === 'sigh' || name === 'static') return null
  let low = 0, lower = 0
  /** Noise with the highs taken off, more the smaller `k`. */
  const dull = (k: number) => { low += (Math.random() * 2 - 1 - low) * k; lower += (low - lower) * k; return lower / Math.sqrt(k) }
  const hit = (t: number, at: number, tone: number, decay: number) => (t < at ? 0 : Math.exp(-(t - at) / decay) * (.6 * Math.sin(TAU * tone * (t - at)) + .4 * (Math.random() * 2 - 1)))
  const grains = Array.from({ length: 26 }, () => [Math.random() * time * .7, 2200 + Math.random() * 3800, .2 + Math.random() * .8])
  const at: Record<Exclude<Effect, 'sigh' | 'static'>, (t: number) => number> = {
    hum: t => .5 * Math.sin(TAU * 100 * t) + .3 * Math.sin(TAU * 200 * t) + .12 * Math.sin(TAU * 300 * t) + .06 * Math.sin(TAU * 1100 * t) * (1 + Math.sin(TAU * 100 * t)),
    fan: t => .8 * dull(.09) + .1 * Math.sin(TAU * 118 * t) + .05 * Math.sin(TAU * 236 * t),
    stairwell: () => dull(.012),
    radiator: t => hit(t, 0, 1750, .012) + .5 * hit(t, .006, 2900, .02),
    lock: t => hit(t, 0, 900, .008) + .8 * hit(t, .11, 420, .02) + .4 * hit(t, .118, 2400, .006),
    // The hinge complains, air moves, and the handle springs back.
    door: t => .35 * Math.sin(TAU * (260 + 90 * t + 14 * Math.sin(TAU * 11 * t)) * t) * Math.max(0, Math.sin(TAU * (23 + 9 * t) * t)) ** 6 * Math.sin(Math.PI * Math.min(1, t / 1.1)) + .5 * dull(.03) * Math.sin(Math.PI * t / time) ** 2 + .5 * hit(t, 1.15, 130, .05),
    timer: t => hit(t, 0, 1400, .006) + .7 * hit(t, .028, 700, .012),
    key: t => hit(t, 0, 2600, .004) + .6 * hit(t, .012, 480, .012),
    box: t => grains.reduce((s, [g, tone, k]) => s + (t < g || t > g + .03 ? 0 : k * .5 * hit(t, g, tone, .005)), 0) + .1 * dull(.2) * Math.exp(-t / .12),
  }
  const data = new Float32Array(n), blend = EFFECTS[name].loop && name !== 'hum' ? Math.round(rate * .3) : 0
  const raw = Float32Array.from({ length: n + blend }, (_, i) => at[name](i / rate))
  // A loop of noise fades into its own start, so there is no seam.
  for (let i = 0; i < n; i++) data[i] = i < blend ? raw[i] * Math.sqrt(i / blend) + raw[n + i] * Math.sqrt(1 - i / blend) : raw[i]
  const most = data.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6)
  return data.map(v => v / most)
}

/** The other sounds. `hall` is the stairwell, which answers with an echo. A recording in `audio.json` takes the place of the made sound. */
export function createEffects(c: AudioContext, hall: AudioNode) {
  const all = new Map<Effect, AudioBuffer[]>(), loops = new Map<Effect, { src: AudioBufferSourceNode; out: AudioNode }>()
  const waiting = new Map<Effect, AudioNode>()
  // One at a time, so the press that starts it all doesn't stutter. The lock first: it is heard at once.
  void (async () => {
    for (const name of names) {
      const data = all.has(name) ? null : make(name, c.sampleRate)
      if (data) {
        const b = new AudioBuffer({ length: data.length, sampleRate: c.sampleRate }); b.copyToChannel(data, 0); all.set(name, [b])
        const out = waiting.get(name); if (out) loop(name, out)
      }
      await new Promise(r => setTimeout(r))
    }
  })()
  const tail = new AudioBuffer({ length: Math.round(ECHO.time * c.sampleRate), sampleRate: c.sampleRate }), d = tail.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / c.sampleRate / ECHO.time * 5)
  const stone = new ConvolverNode(c, { buffer: tail }), wet = new GainNode(c, { gain: ECHO.volume })
  stone.connect(wet).connect(hall)

  function source(name: Effect, out: AudioNode, loop: boolean, wait = 0) {
    const own = all.get(name); if (!own?.length) return null
    const src = new AudioBufferSourceNode(c, { buffer: own[Math.floor(Math.random() * own.length)], loop, playbackRate: loop ? 1 : 1 + (Math.random() - .5) * .08 })
    const g = new GainNode(c, { gain: EFFECTS[name].volume })
    src.connect(g).connect(out); if (EFFECTS[name].echo) g.connect(stone)
    src.start(c.currentTime + wait); src.onended = () => g.disconnect()
    return src
  }
  function loop(name: Effect, out: AudioNode) { const src = source(name, out, true); if (src) loops.set(name, { src, out }); else waiting.set(name, out) }
  for (const [name, list] of Object.entries(files as Record<string, string[]>)) {
    void Promise.all(list.map(async f => c.decodeAudioData(await (await fetch(`/audio/${f}`)).arrayBuffer()))).then(b => {
      const own = name as Effect, was = loops.get(own)
      all.set(own, b)
      if (was) { was.src.stop(); loop(own, was.out) }
    }, () => { /* the made sound stays */ })
  }
  return { loop, /** `wait` in seconds from now. */ play: (name: Effect, out: AudioNode, wait = 0) => source(name, out, false, wait), /** A recording of static, if there is one. */ static: () => all.get('static')?.[0] ?? null }
}
