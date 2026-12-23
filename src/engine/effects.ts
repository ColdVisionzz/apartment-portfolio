import recorded from '../content/audio.json'
import { ECHO, EFFECTS, VARY } from '../render/sound-style'

export type Effect = keyof typeof EFFECTS
export const isEffect = (name: string): name is Effect => Object.hasOwn(EFFECTS, name)
const files: Partial<Record<Effect, string[]>> = recorded.files, loops: Record<string, number[]> = recorded.loops

// Files are fetched before the browser allows any sound, so the first press finds them there.
const bytes = new Map<string, Promise<ArrayBuffer | null>>()
const get = (file: string) => bytes.get(file) ?? bytes.set(file, fetch(`/audio/${file}`).then(r => (r.ok ? r.arrayBuffer() : null), () => null)).get(file)!
const named = (which: (e: { soon?: true; far?: true }) => unknown) => (Object.keys(files) as Effect[]).filter(n => which(EFFECTS[n]))
const near = (e: { far?: true }) => !e.far, far = (e: { far?: true }) => e.far
/** Fetches what is needed at the closed door, or everything: the small sounds first, then the music, then what is outside the window. */
export async function fetchSounds(all: boolean) {
  await Promise.all(named(e => all ? near(e) : e.soon).flatMap(n => files[n]!.map(get)))
  if (!all) return
  await get('music.mp3')
  await Promise.all(named(far).flatMap(n => files[n]!.map(get)))
}

/** The stairwell's air, made by arithmetic: dull noise that fades into its own start, so there is no seam. */
function stairwell(c: AudioContext) {
  const n = 4 * c.sampleRate, blend = Math.round(.3 * c.sampleRate), b = new AudioBuffer({ length: n, sampleRate: c.sampleRate }), data = b.getChannelData(0)
  let low = 0, lower = 0, most = 0
  const raw = Float32Array.from({ length: n + blend }, () => { low += (Math.random() * 2 - 1 - low) * .012; lower += (low - lower) * .012; return lower })
  for (let i = 0; i < n; i++) { data[i] = i < blend ? raw[i] * Math.sqrt(i / blend) + raw[n + i] * Math.sqrt(1 - i / blend) : raw[i]; most = Math.max(most, Math.abs(data[i])) }
  for (let i = 0; i < n; i++) data[i] /= most
  return b
}

/** The coding never gives a loop's two ends quite the same shape, which would tick. So the last moments before the end turn into those before the start. */
function join(b: AudioBuffer, name: string) {
  const [from, to] = (loops[name] ?? []).map(t => Math.round(t * b.sampleRate)), n = Math.round(.04 * b.sampleRate)
  if (!to || to > b.length) return
  for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 1; i <= n; i++) d[to - n + i - 1] += (d[from - n + i - 1] - d[to - n + i - 1]) * i / n }
}

/** The recordings, ready to play. `hall` is the stairwell, which answers with an echo. `came` is called each time a sound is ready. */
export function createEffects(c: AudioContext, hall: AudioNode, came: () => void) {
  const all = new Map<string, AudioBuffer[]>([['stairwell', [stairwell(c)]]]), asked = new Set<string>(), last = new Map<string, number>()
  const tail = new AudioBuffer({ length: Math.round(ECHO.time * c.sampleRate), sampleRate: c.sampleRate }), d = tail.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / c.sampleRate / ECHO.time * 5)
  const stone = new ConvolverNode(c, { buffer: tail }), wet = new GainNode(c, { gain: ECHO.volume })
  stone.connect(wet).connect(hall)

  async function decode(name: string, list: string[]) {
    if (asked.has(name)) return
    asked.add(name)
    const got = await Promise.all(list.map(async f => { const b = await get(f); return b && c.decodeAudioData(b).catch(() => null) }))
    const own = got.filter(b => b !== null)
    own.forEach(b => join(b, name))
    if (own.length) { all.set(name, own); came() }
  }
  /** One of its recordings, never the same twice running. */
  function pick(name: string) {
    const own = all.get(name); if (!own) return null
    const was = last.get(name), i = was === undefined || own.length < 2 ? Math.floor(Math.random() * own.length) : (was + 1 + Math.floor(Math.random() * (own.length - 1))) % own.length
    last.set(name, i)
    return own[i]
  }
  return {
    /** Unpacks what has been fetched, or is on its way: what the door needs, or everything. */
    unpack(everything: boolean) {
      for (const n of named(e => everything ? near(e) : e.soon)) void decode(n, files[n]!)
      if (everything) void Promise.all(named(near).flatMap(n => files[n]!.map(get))).then(() => decode('music', ['music.mp3'])).then(() => { for (const n of named(far)) void decode(n, files[n]!) })
    },
    has: (name: string) => all.has(name),
    pick,
    /** `wait` in seconds from now. Null while there is no such sound. */
    play(name: Effect, out: AudioNode, wait = 0) {
      const buffer = pick(name), { volume, loop = false, echo } = EFFECTS[name]
      if (!buffer) return null
      const src = this.source(name, buffer, loop), g = new GainNode(c, { gain: volume })
      src.connect(g).connect(out); if (echo) g.connect(stone)
      src.start(c.currentTime + wait); src.onended = () => g.disconnect()
      return src
    },
    /** A loop goes round between two marks inside its file, never over the ends, where the coding leaves a gap. */
    source(name: string, buffer: AudioBuffer, loop: boolean) {
      const [loopStart = 0, loopEnd = 0] = loops[name] ?? []
      return new AudioBufferSourceNode(c, { buffer, loop, loopStart, loopEnd, playbackRate: loop ? 1 : 1 + (Math.random() - .5) * VARY })
    },
    /** For tests: a loop as the browser unpacked it, and between which two seconds it goes round. */
    loop: (name: string) => { const [from, to] = loops[name] ?? [], buffer = all.get(name)?.[0]; return buffer && to ? { buffer, from, to } : null },
    /** For tests: how many recordings each sound has. */
    count: () => Object.fromEntries([...all].map(([n, b]) => [n, b.length])),
  }
}
