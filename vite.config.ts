import { resolve } from 'node:path'
import { getRequestListener } from '@hono/node-server'
import { defineConfig, type Connect, type Plugin } from 'vite'
import { realApp } from './server/env.ts'

// /cv and /blog/<post> are plain HTML rendered from src/content at build time, so they need no JavaScript.
function pages(): Plugin {
  const dir = resolve(process.env.BLOG_DIR ?? 'src/content/blog') // tests have a folder of their own
  const blog = (say: (line: string) => void) => import('./src/ui/blog.ts').then(b => b.readBlog(dir, say))
  return {
    name: 'pages',
    // The front page in plain HTML, for whoever comes without JavaScript or WebGL.
    async transformIndexHtml(html) {
      const front = (await import('./src/ui/front.ts')).renderFront((await blog(() => {})).posts)
      return html.replace('<!-- head: src/ui/front.ts -->', () => front.head).replace('<!-- plain: src/ui/front.ts -->', () => front.body)
    },
    // The computer gets the published posts, and nothing at all about drafts.
    async load(id) {
      if (!id.endsWith('/src/content/posts.ts')) return
      return `export const posts = ${JSON.stringify((await blog(line => this.warn(line))).posts)}`
    },
    configureServer(server) {
      server.watcher.add(dir).on('all', (_, file) => {
        if (!file.startsWith(dir)) return
        for (const m of server.moduleGraph.getModulesByFile(resolve('src/content/posts.ts')) ?? []) server.moduleGraph.invalidateModule(m)
        server.ws.send({ type: 'full-reload' })
      })
      server.middlewares.use(async (req, res, next) => {
        const path = (req.url ?? '').replace(/\?.*/s, ''), post = path.match(/^\/blog\/([^/]+)\/?$/)?.[1]
        if (!post && !/^\/cv\/?$/.test(path)) return next()
        try {
          const { pages, pictures } = post ? await blog(() => {}) : { pages: null, pictures: null }
          const picture = post && pictures?.get(post), html = post ? pages?.get(post) : (await server.ssrLoadModule('/src/ui/cv.ts')).renderCv()
          if (picture) return void res.end(picture)
          if (!html) { res.statusCode = 404; return void res.end('Nothing here.') }
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(html)
        } catch (e) { next(e) }
      })
    },
    // Preview would answer them, without the slash, with the root page.
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        req.url = req.url?.replace(/^\/(cv|blog\/[a-z0-9-]+)(?=\?|$)/, '$&/')
        next()
      })
    },
    async generateBundle() {
      const { renderCv } = await import('./src/ui/cv.ts'), { sitemap } = await import('./src/ui/front.ts'), { pages, pictures } = await blog(() => {})
      const put = (fileName: string, source: string | Uint8Array) => this.emitFile({ type: 'asset', fileName, source })
      put('cv/index.html', renderCv())
      put('sitemap.xml', sitemap([...pages.keys()]))
      for (const [name, html] of pages) put(`blog/${name}/index.html`, html)
      for (const [file, data] of pictures) put(`blog/${file}`, data)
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

export default defineConfig({ plugins: [pages(), api()] })
