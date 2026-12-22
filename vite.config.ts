import { getRequestListener } from '@hono/node-server'
import { defineConfig, type Connect, type Plugin } from 'vite'
import { realApp } from './server/env.ts'

// /cv is plain HTML rendered from src/content at build time, so it needs no JavaScript.
function cvPage(): Plugin {
  return {
    name: 'cv-page',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!/^\/cv\/?(\?.*)?$/.test(req.url ?? '')) return next()
        try {
          const { renderCv } = await server.ssrLoadModule('/src/ui/cv.ts')
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(renderCv())
        } catch (e) { next(e) }
      })
    },
    // Preview would answer /cv, without the slash, with the root page.
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (/^\/cv(\?|$)/.test(req.url ?? '')) req.url = '/cv/'
        next()
      })
    },
    async generateBundle() {
      const { renderCv } = await import('./src/ui/cv.ts')
      this.emitFile({ type: 'asset', fileName: 'cv/index.html', source: renderCv() })
    },
  }
}

// The server's /api inside Vite. Everyone else gets it from server/index.ts.
function api(): Plugin {
  const mount = (middlewares: Connect.Server, env: Parameters<typeof realApp>[0]) => {
    const answer = getRequestListener(realApp(env).fetch, { overrideGlobalObjects: false })
    middlewares.use((req, res, next) => { if (req.url?.startsWith('/api/')) answer(req, res); else next() })
  }
  return {
    name: 'api',
    configureServer: server => mount(server.middlewares, { NODE_ENV: 'development' }),
    // Only scripts/shots.ts uses Vite's preview, and screenshots must not depend on today's weather.
    configurePreviewServer: server => mount(server.middlewares, { FAKE_UPSTREAM: '1' }),
  }
}

export default defineConfig({ plugins: [cvPage(), api()] })
