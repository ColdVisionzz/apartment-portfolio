// npm run clips: converts every film in assets-raw/movies to public/clips/<name>.mp4 and lists them in src/content/clips.json.
// 480 px, 30 fps, H.264, full length at original speed, mono AAC evened out to one loudness, no metadata, at most 5 MB each.
import { spawnSync } from 'node:child_process'
import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs'

const from = 'assets-raw/movies', to = 'public/clips', LIMIT = 5e6
const LOUD = 'loudnorm=I=-20:TP=-2:LRA=11' // how loud, in LUFS; the site turns it down from there
const QUIET = -60 // LUFS below which a sound track counts as none
/** Runs a program and gives back what it printed, or throws. */
const run = (cmd: string, ...args: string[]) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`${cmd}: ${r.stderr ?? r.error}`)
  return r.stdout + r.stderr
}
const probe = (file: string, stream: string) => run('ffprobe', '-v', 'error', '-select_streams', stream, '-show_entries', 'stream=duration', '-of', 'csv=p=0', file).trim()
/** What loudnorm hears in a file, or null if there is nothing to hear. */
function listen(file: string) {
  if (!probe(file, 'a:0')) return null
  const said = run('ffmpeg', '-hide_banner', '-nostats', '-i', file, '-map', '0:a:0', '-af', `aformat=channel_layouts=mono,${LOUD}:print_format=json`, '-f', 'null', '-')
  const m = JSON.parse(said.slice(said.lastIndexOf('{'), said.lastIndexOf('}') + 1)) as Record<string, string>
  return Number(m.input_i) > QUIET ? m : null // '-inf' when digitally silent
}

mkdirSync(to, { recursive: true })
const clips = readdirSync(from).filter(f => /\.(mov|mp4)$/i.test(f)).sort((a, b) => a.localeCompare(b, 'en')).map(f => {
  const title = f.replace(/\.\w+$/, '').replace(/ \(compressed\)$/, '')
  const file = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.mp4`, out = `${to}/${file}`
  const src = `${from}/${f}`, m = listen(src), length = probe(src, 'v:0')
  // Second pass: the measured values let loudnorm turn the whole clip up or down by one amount where it can.
  const sound = m ? ['-map', '0:a:0', '-c:a', 'aac', '-b:a', '64k', '-ac', '1', '-af',
    `aformat=channel_layouts=mono,${LOUD}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,aresample=48000`] : ['-an']
  let crf = 27, size = Infinity
  for (; size > LIMIT; crf++) {
    if (crf > 36) throw new Error(`${file} is still ${size} bytes`)
    run('nice', 'ffmpeg', '-v', 'error', '-y', '-i', src, '-map', '0:v:0', ...sound, '-t', length, '-map_metadata', '-1', '-vf', 'scale=480:480:flags=area,fps=30,format=yuv420p',
      '-c:v', 'libx264', '-threads', '6', '-preset', 'veryslow', '-crf', String(crf), '-maxrate', '1000k', '-bufsize', '2000k', '-movflags', '+faststart', out)
    size = statSync(out).size
  }
  const after = m && listen(out)
  console.log([file, `${Math.round(size / 1000)} kB`, `crf ${crf - 1}`, m ? `${m.input_i} -> ${after?.input_i} LUFS, peak ${after?.input_tp}` : 'silent'].join(' | '))
  return { file, title, ...(!m && { silent: true }) }
})
writeFileSync('src/content/clips.json', JSON.stringify(clips, null, 2) + '\n')
