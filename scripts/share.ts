// npm run share: photographs the door for shared links and the plain front page, public/door.jpg. Run "npm run build" first, and again after.
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import { preview } from 'vite'
import { DOOR } from '../src/ui/cv'

const server = await preview({ preview: { port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: DOOR.width, height: DOOR.height } })
await page.goto(`http://localhost:${(server.httpServer.address() as { port: number }).port}/?still=1`)
await page.waitForFunction(() => window.__READY === true, undefined, { timeout: 60_000 })
await page.addStyleTag({ content: '.hud{visibility:hidden}' })
const { size } = await sharp(await page.screenshot()).jpeg({ quality: 82, mozjpeg: true }).toFile(`public${DOOR.src}`)
await browser.close(); await server.close()
console.log(`public${DOOR.src}: ${Math.round(size / 1000)} kB`)
process.exit(size < 300_000 ? 0 : 1)
