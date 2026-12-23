// npm run audio: writes every recording to public/audio and lists them in src/content/audio.json.
// - The music, from assets-raw/music. Left as it is when that folder isn't there.
// - The effects in CUTS, from bigsoundbank.com. Every page used says "CC0 (public domain)"; see ASSETS.md. Originals are kept in ~/.cache and fetched when missing.
// - A file of our own in assets-raw/audio wins over all of them. It is recognised by its name: hum.wav, sigh.m4a. Several of one kind get a number: sigh-1.wav, sigh-2.wav.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { EFFECTS } from '../src/render/sound-style'

type Name = keyof typeof EFFECTS
/** One piece of an original: its number on bigsoundbank.com, where it begins and how long it is, in seconds. `at` and `gain` place it over the pieces before it. */
type Cut = { n: string; from: number; long: number; at?: number; gain?: number }
/** `rise` and `fall` are the fades. `low` and `high` cut away what lies below and above, Hz. `loop`: samples until it repeats, `blend`: seconds its end takes to turn into its start. `tame`: an ffmpeg filter that holds back single loud drops. */
type Kind = { cuts: (Cut | Cut[])[]; rise?: number; fall?: number; low?: number; high?: number; loop?: number; blend?: number; tame?: string; rate?: string }
const cut = (n: string, from: number, long: number, more: Partial<Cut> = {}): Cut => ({ n, from, long, ...more })

const CUTS: Partial<Record<Name, Kind>> = {
  // The front door
  lock: { cuts: [cut('1703', .06, .36), cut('1702', .07, .36)], rise: .006, high: 7000 },
  door: { cuts: [cut('1703', 1.3, 1.5)], rise: .12, fall: .4, high: 7000 },
  shut: { cuts: [cut('1704', 1.5, .75)], rise: .012, fall: .3, high: 6000 },
  stone: { cuts: [cut('0606', .33, .26), cut('0606', .67, .28), cut('0606', 1.49, .24), cut('0606', 2.26, .27)], rise: .006 },
  timer: { cuts: [cut('0540', .16, .14), cut('0540', 3.05, .14), cut('0540', 6.23, .14)], high: 9000 },
  flap: { cuts: [cut('1527', .42, .5), cut('1528', 1.8, .45)], rise: .01, fall: .2, high: 6000 },
  paper: { cuts: [cut('2797', .16, .7), cut('2802', 6.32, .5), cut('0785', 13.5, .46)], rise: .03, fall: .15 },
  // The room
  lino: { cuts: [cut('0179', 1.48, .36), cut('0179', 4.29, .3), cut('0179', 7.21, .33)], rise: .01, high: 5000 },
  hum: { cuts: [cut('2118', .5, 0)], loop: 127730, high: 6000 },
  fan: { cuts: [cut('0125', .5, 0)], loop: 79728, high: 5000 },
  radiator: { cuts: [cut('3093', .4, .18), cut('3093', 3.51, .12), cut('3093', 11.94, .12)] },
  // Things in the hand. The box is stiff paper over a dull knock, because no recording of cardboard was found.
  card: { cuts: [[cut('2802', 6.4, .32), cut('1412', .26, .1, { gain: .25 })], [cut('0785', 13.52, .34), cut('1410', .41, .1, { gain: .12 })]], rise: .012, fall: .12 },
  card_down: { cuts: [[cut('1410', .41, .14), cut('2802', 6.5, .16, { at: .02, gain: .5 })], [cut('1412', .26, .14), cut('0785', 13.6, .16, { at: .02, gain: 1.5 })]], rise: .004, high: 5000 },
  slide: { cuts: [cut('1268', .12, .42), cut('1268', 3.83, .42)], rise: .05, fall: .15, low: 200, high: 6000 },
  book: { cuts: [cut('1411', .27, .22), cut('2212', .95, .45)], rise: .02, fall: .1 },
  book_down: { cuts: [cut('1410', .41, .18), cut('1412', .26, .18)], high: 5000 },
  plastic: { cuts: [cut('0630', .56, .3), cut('0630', 4.65, .27)], rise: .02, fall: .12 },
  plastic_down: { cuts: [cut('0630', .15, .12), cut('0630', 2.75, .12), cut('0630', 17.52, .1)] },
  box: { cuts: [cut('2072', 1, .5), cut('2072', 1.7, .5), cut('2072', 2.4, .5)], rise: .04, fall: .2, high: 9000 },
  page: { cuts: [cut('0164', .05, .42), cut('0493', 11.02, .75), cut('2212', .06, .8)], rise: .03, fall: .2 },
  calendar: { cuts: [cut('0363', .45, .65), cut('0362', .4, .8)], rise: .04, fall: .2, low: 200 },
  frame: { cuts: [cut('1204', 16.28, .2), cut('1204', 32.74, .3)], rise: .006, high: 5000 },
  // The computer and the TV
  click: { cuts: [cut('1735', .11, .14), cut('0029', 1.53, .19)], high: 9000 },
  key: { cuts: [cut('1733', .64, .2), cut('1733', 2.02, .2), cut('1733', 7.69, .19)], high: 8000 },
  disk: { cuts: [cut('1396', 4.67, .5), cut('1396', 7.11, .42)], rise: .05, fall: .12, low: 150 },
  button: { cuts: [cut('0321', .22, .09), cut('0321', .77, .07), cut('0321', 2.33, .07)], high: 7000 },
  static: { cuts: [cut('2134', 0, .4)], rise: .02, fall: .1 },
  // Useless things
  rustle: { cuts: [cut('1104', .23, .62), cut('1104', 1.38, .58)], rise: .08, fall: .2, low: 200, high: 7000 },
  chair: { cuts: [cut('0666', 2.86, .36), cut('0666', 14.78, .4)], rise: .03, fall: .15, high: 5000 },
  mug: { cuts: [cut('0627', .23, .2)], rise: .004, high: 5000 },
  vhs: { cuts: [cut('2690', .2, .2), cut('2690', .57, .18)], rise: .006, high: 7000 },
  // Outside the window. The glass is done live, so these only lose what it would take anyway.
  rain: { cuts: [cut('1290', 5, 0)], loop: 20 * 44100, blend: 1, tame: 'acompressor=threshold=-34dB:ratio=8:attack=.1:release=30:detection=peak', high: 6000, rate: '48k' },
  downpour: { cuts: [cut('0124', 6.5, 0)], loop: 19 * 44100, blend: 1, high: 6000, rate: '48k' },
  wind: { cuts: [cut('1714', 44, 0)], loop: 27 * 44100, blend: 1.5, low: 100, high: 5000, rate: '40k' },
  city: { cuts: [cut('0621', 14, 0)], loop: 24 * 44100, blend: 1.5, low: 120, high: 4000, rate: '40k' },
  bird: { cuts: [cut('3477', 0, 3.05), cut('3478', 0, 3.6), cut('3493', 0, 3.85), cut('3482', 0, 4.55), cut('3483', 0, 3)], rise: .05, fall: .3, low: 1000, high: 8000, rate: '48k' },
  car: { cuts: [cut('2996', 1.5, 11.5)], rise: 2.5, fall: 3.5, low: 80, high: 5000, rate: '40k' },
}

const RATE = 44100, OWN = 'assets-raw/audio', TO = 'public/audio', LIST = 'src/content/audio.json', STORE = `${homedir()}/.cache/3dportfolio-audio-sources/bigsoundbank`
const LEVEL = -20, PEAK = -7 // dB: the loudest twentieth of a second of every effect, and the most its highest point may have, so a sharp click is turned down and nobody jumps. `volume` in sound-style.ts does the rest
const TAIL = .2 // seconds a loop goes on after its end, so it joins whatever a browser's decoder leaves out or adds in front
const BLEND = .04
/** The music plays through twice and fades out. One time round is this many samples, and at 6.21 s both times are as good as the same (.99 of 1), so that is where it goes back. */
const MUSIC = { from: .43, seam: 6.21, loop: 2373977, gain: 10 ** (-5 / 20), rate: '224k' }

type Sound = Float32Array<ArrayBuffer>
const files: Record<string, string[]> = {}, loops: Record<string, [number, number]> = {}
const run = (args: string[], input?: Uint8Array) => {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 30 })
  if (r.status !== 0) throw new Error(`ffmpeg ${args.join(' ')}\n${r.stderr}`)
  return r.stdout
}
const read = (file: string, channels = 1, filters: string[] = []): Sound => {
  const b = run(['-i', file, '-map', '0:a:0', '-ac', String(channels), '-ar', String(RATE), ...(filters.length ? ['-af', filters.join(',')] : []), '-f', 'f32le', '-'])
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)
}
const write = (data: Sound, file: string, channels: number, rate: string) => {
  run(['-f', 'f32le', '-ar', String(RATE), '-ac', String(channels), '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', rate, `${TO}/${file}`], new Uint8Array(data.buffer))
  console.log(`${file.padEnd(18)} ${(data.length / channels / RATE).toFixed(2)} s  ${(statSync(`${TO}/${file}`).size / 1024).toFixed(1)} KB`)
}
/** Goes from `from` once round to `seam + period` and a bit further, in samples. Just before the end it blends into what comes before `seam`, so going back there can't be heard.
 *  The blend keeps its loudness whether the two are alike or not. */
function round(x: Sound, channels: number, from: number, seam: number, period: number, blend = BLEND) {
  const f = Math.round(blend * RATE), out = x.slice(from * channels, (seam + period + Math.round(TAIL * RATE)) * channels)
  const old = x.subarray((seam + period - f) * channels, (seam + period) * channels), next = x.subarray((seam - f) * channels, seam * channels)
  let ab = 0, aa = 0, bb = 0
  old.forEach((v, i) => { ab += v * next[i]; aa += v * v; bb += next[i] ** 2 })
  const alike = ab / Math.sqrt(aa * bb), end = (seam + period - from) * channels
  old.forEach((v, i) => { const t = Math.floor(i / channels) / f; out[end - old.length + i] = (v * (1 - t) + next[i] * t) / Math.sqrt((1 - t) ** 2 + t * t + 2 * t * (1 - t) * alike) })
  out.set(x.subarray(seam * channels, (seam + Math.round(TAIL * RATE)) * channels), end)
  return { out, loop: [(seam - from) / RATE + TAIL / 2, (seam + period - from) / RATE + TAIL / 2] as [number, number], alike }
}
/** Fades both ends and brings it to the common level. */
function level(x: Sound, rise = .003, fall = .04) {
  const up = Math.round(rise * RATE), down = Math.round(Math.min(fall, x.length / RATE / 2) * RATE), w = Math.min(x.length, Math.round(.05 * RATE))
  for (let i = 0; i < up; i++) x[i] *= Math.sin(Math.PI / 2 * i / up) ** 2
  for (let i = 0; i < down; i++) x[x.length - 1 - i] *= Math.sin(Math.PI / 2 * i / down) ** 2
  let sum = 0, most = 0, peak = 0
  for (let i = 0; i < x.length; i++) { sum += x[i] ** 2 - (i >= w ? x[i - w] ** 2 : 0); most = Math.max(most, sum / w); peak = Math.max(peak, Math.abs(x[i])) }
  const gain = Math.min(10 ** (LEVEL / 20) / Math.sqrt(most), 10 ** (PEAK / 20) / peak)
  return x.map(v => v * gain)
}
async function original(n: string) {
  const file = `${STORE}/${n}.wav`
  if (!existsSync(file)) {
    const r = await fetch(`https://bigsoundbank.com/UPLOAD/bwf-en/${n}.wav`)
    if (!r.ok) throw new Error(`${n}: ${r.status}`)
    mkdirSync(STORE, { recursive: true }); writeFileSync(file, new Uint8Array(await r.arrayBuffer()))
  }
  return file
}
async function make(name: Name, { cuts, rise, fall, low = 60, high = 12000, loop, blend, tame, rate = '64k' }: Kind) {
  const filters = [`highpass=f=${low}`, `lowpass=f=${high}`, ...(tame ? [tame] : [])]
  for (const [i, c] of cuts.entries()) {
    const parts = await Promise.all([c].flat().map(async p => ({ ...p, x: read(await original(p.n), 1, filters) }))), file = `${name}-${i + 1}.mp3`, at = (s: number) => Math.round(s * RATE)
    if (loop) {
      const { out, loop: ends } = round(parts[0].x, 1, at(parts[0].from), at(parts[0].from) + at(.1), loop, blend)
      loops[name] = ends; write(level(out, 0, 0), file, 1, rate)
    } else {
      const out = new Float32Array(Math.max(...parts.map(p => at(p.at ?? 0) + at(p.long))))
      for (const p of parts) p.x.subarray(at(p.from), at(p.from) + at(p.long)).forEach((v, i, { length }) => { out[at(p.at ?? 0) + i] += v * (p.gain ?? 1) * Math.min(1, i / 60, (length - i) / 400) })
      write(level(out, rise, fall), file, 1, rate)
    }
    (files[name] ??= []).push(file)
  }
}

mkdirSync(TO, { recursive: true })
const before = existsSync(LIST) ? JSON.parse(readFileSync(LIST, 'utf8')) : {}, own = existsSync(OWN) ? readdirSync(OWN).filter(f => /\.(wav|mp3|m4a|aac|ogg|flac|opus|aiff?)$/i.test(f)).sort() : []
for (const f of readdirSync(TO)) if (f !== 'music.mp3') rmSync(`${TO}/${f}`)

const track = existsSync('assets-raw/music') && readdirSync('assets-raw/music').find(f => f.endsWith('.mp3'))
if (track) {
  const s = (t: number) => Math.round(t * RATE), { out, loop, alike } = round(read(`assets-raw/music/${track}`, 2), 2, s(MUSIC.from), s(MUSIC.seam), MUSIC.loop)
  loops.music = loop; write(out.map(v => v * MUSIC.gain), 'music.mp3', 2, MUSIC.rate); console.log(`the music's two ends are ${alike.toFixed(3)} alike`)
} else if (before.loops?.music) loops.music = before.loops.music

for (const f of own) {
  const name = f.toLowerCase().replace(/\.\w+$/, '').replace(/[-_ ]?\d+$/, '')
  if (!Object.hasOwn(EFFECTS, name)) { console.warn(`${f}: no sound has that name. Names: ${Object.keys(EFFECTS).join(', ')}`); continue }
  const file = `${name}-${(files[name]?.length ?? 0) + 1}.mp3`, trim = 'silenceremove=start_periods=1:start_threshold=-50dB'
  write(level(read(`${OWN}/${f}`, 1, [trim, 'areverse', trim, 'areverse'])), file, 1, '96k'); (files[name] ??= []).push(file)
}
for (const [name, kind] of Object.entries(CUTS)) if (!files[name]) await make(name as Name, kind)
writeFileSync(LIST, JSON.stringify({ files, loops }, null, 2) + '\n')
const size = Object.values(files).flat().reduce((s, f) => s + statSync(`${TO}/${f}`).size, 0)
console.log(`${Object.keys(files).length} sounds, ${Object.values(files).flat().length} files, ${(size / 1024).toFixed(0)} KB without the music. Without a recording: ${Object.keys(EFFECTS).filter(n => !files[n]).join(', ')}`)
