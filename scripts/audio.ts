// npm run audio: evens out every recording in assets-raw/audio and writes it to public/audio, and lists them in src/content/audio.json.
// A file is recognised by its name: hum.wav, sigh.m4a. Several of one kind get a number: sigh-1.wav, sigh-2.wav. Names: see EFFECTS in src/render/sound-style.ts.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { EFFECTS } from '../src/render/sound-style'

const from = 'assets-raw/audio', to = 'public/audio', list: Record<string, string[]> = {}
const files = existsSync(from) ? readdirSync(from).filter(f => /\.(wav|mp3|m4a|aac|ogg|flac|opus|aiff?)$/i.test(f)).sort() : []
rmSync(to, { recursive: true, force: true }); if (files.length) mkdirSync(to, { recursive: true })
for (const f of files) {
  const name = f.toLowerCase().replace(/\.\w+$/, '').replace(/[-_ ]?\d+$/, ''), effect = EFFECTS[name as keyof typeof EFFECTS]
  if (!effect) { console.warn(`${f}: no sound has that name. Names: ${Object.keys(EFFECTS).join(', ')}`); continue }
  const out = `${name}-${(list[name]?.length ?? 0) + 1}.m4a`
  // Mono, its silence at both ends cut away, and the loudest point at full: `volume` in sound-style.ts does the rest.
  const trim = 'silenceremove=start_periods=1:start_threshold=-50dB', cut = effect.loop ? '' : `${trim},areverse,${trim},areverse,`
  const peak = /max_volume: (-?[\d.]+) dB/.exec(spawnSync('ffmpeg', ['-hide_banner', '-i', `${from}/${f}`, '-ac', '1', '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)?.[1] ?? '0'
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', `${from}/${f}`, '-map', '0:a:0', '-map_metadata', '-1', '-ac', '1', '-ar', '48000', '-af', `${cut}volume=${-Number(peak) - 1}dB`, '-c:a', 'aac', '-b:a', '96k', `${to}/${out}`], { encoding: 'utf8' })
  if (r.status !== 0) { console.error(`${f}: ${r.stderr}`); process.exitCode = 1; continue }
  (list[name] ??= []).push(out); console.log(`${f} -> ${to}/${out}`)
}
writeFileSync('src/content/audio.json', JSON.stringify(list, null, 2) + '\n')
console.log(files.length ? `${Object.keys(list).length} sounds have a recording` : `nothing in ${from}; every sound is made in the browser`)
