// npm run clips: converts every film in assets-raw/movies to public/clips/<name>.mp4 and lists them in src/content/clips.json.
// 480 px, 30 fps, H.264, full length at original speed, no sound and no metadata, at most 5 MB each.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs'

const from = 'assets-raw/movies', to = 'public/clips', LIMIT = 5e6
mkdirSync(to, { recursive: true })
const clips = readdirSync(from).filter(f => /\.(mov|mp4)$/i.test(f)).sort((a, b) => a.localeCompare(b, 'en')).map(f => {
  const title = f.replace(/\.\w+$/, '').replace(/ \(compressed\)$/, '')
  const file = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.mp4`, out = `${to}/${file}`
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${from}/${f}`, '-map', '0:v:0', '-an', '-map_metadata', '-1', '-vf', 'scale=480:480:flags=area,fps=30,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '27', '-maxrate', '1000k', '-bufsize', '2000k', '-movflags', '+faststart', out])
  const size = statSync(out).size
  if (size > LIMIT) throw new Error(`${file} is ${size} bytes`)
  console.log(file, Math.round(size / 1024), 'KB')
  return { file, title }
})
writeFileSync('src/content/clips.json', JSON.stringify(clips, null, 2) + '\n')
