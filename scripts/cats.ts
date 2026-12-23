// npm run cats: prints the calendar's photographs in assets-src/print/cats the way a cheap printer would, small, in few inks and coarse dots, to public/textures/cats.
import sharp from 'sharp'
import { mkdirSync, readdirSync, statSync } from 'node:fs'

const from = 'assets-src/print/cats', out = 'public/textures/cats', W = 256, H = 130 // half the calendar's own units, so a dot is two of them
const INKS = 14, DOTS = 26 // how many colours each page gets, and how far apart neighbouring dots are pushed before they are chosen
const GRID = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] // an even 4 x 4 pattern, seen on every cheap print
mkdirSync(out, { recursive: true })
let all = 0
for (const file of readdirSync(from).filter(f => f.endsWith('.jpg'))) {
  const { channels } = await sharp(`${from}/${file}`).stats(), mean = channels.reduce((sum, c) => sum + c.mean, 0) / channels.length
  const small = await sharp(`${from}/${file}`).resize(W, H, { fit: 'cover', kernel: 'lanczos3' }).normalise({ lower: 1, upper: 99 }).modulate({ saturation: 1.3, brightness: Math.min(1.3, Math.max(1, 115 / mean)) }) // ink on this paper only gets darker
    .sharpen({ sigma: .8 }).removeAlpha().raw().toBuffer()
  // The inks come from the picture itself, and then every dot takes the nearest one.
  const { data: chosen } = await sharp(await sharp(small, { raw: { width: W, height: H, channels: 3 } }).png({ palette: true, colours: INKS, dither: 0, effort: 10 }).toBuffer()).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const inks = [...new Set(Array.from({ length: W * H }, (_, i) => chosen.readUIntBE(i * 3, 3)))].map(c => [c >> 16, c >> 8 & 255, c & 255])
  const print = Buffer.alloc(small.length)
  for (let i = 0; i < W * H; i++) {
    const push = (GRID[(Math.floor(i / W) % 4) * 4 + i % W % 4] / 15 - .5) * DOTS, far = (c: number[]) => c.reduce((sum, v, k) => sum + [.3, .5, .2][k] * (small[i * 3 + k] + push - v) ** 2, 0)
    print.set(inks.reduce((a, b) => (far(b) < far(a) ? b : a)), i * 3)
  }
  const to = `${out}/${file.replace('.jpg', '.png')}`
  await sharp(print, { raw: { width: W, height: H, channels: 3 } }).png({ palette: true, colours: 16, dither: 0, effort: 10, compressionLevel: 9 }).toFile(to)
  all += statSync(to).size
  console.log(to, `${(statSync(to).size / 1024).toFixed(1)} kB`)
}
console.log(`together ${(all / 1024).toFixed(0)} kB`)
