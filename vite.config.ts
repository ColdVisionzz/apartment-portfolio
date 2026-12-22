import { defineConfig, type Plugin } from 'vite'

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

export default defineConfig({ plugins: [cvPage()] })
