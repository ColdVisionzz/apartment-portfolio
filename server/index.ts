import { existsSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { fileURLToPath } from 'node:url'
import { serve } from '@hono/node-server'
import { realApp } from './env.ts'

const dist = process.env.DIST ?? fileURLToPath(new URL('../dist', import.meta.url))
if (!existsSync(dist)) { console.error('There is no dist folder. Run "npm run build" first.'); process.exit(1) }

const app = realApp({}, dist) // reads .env, so PORT comes after it
const server = serve({ fetch: app.fetch, port: Number(process.env.PORT || 4173), hostname: '0.0.0.0', serverOptions: { requestTimeout: 15_000 } }, ({ port }) => {
  console.log(`On this computer: http://localhost:${port}`)
  for (const [name, all] of Object.entries(networkInterfaces())) {
    if (/^(docker|br-|veth)/.test(name)) continue
    for (const a of all ?? []) if (a.family === 'IPv4' && !a.internal) console.log(`On the same network: http://${a.address}:${port}`)
  }
})
server.on('error', (e: NodeJS.ErrnoException) => { console.error(`The server could not start: ${e.code}`); process.exit(1) })
