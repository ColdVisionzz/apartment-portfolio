import { createStage } from './engine/stage'
import { mountHud } from './ui/hud'
import { VIEWS, type Built, type StageView, type Time } from './views'

const q = new URLSearchParams(location.search)
const time = (['day', 'dusk', 'night'] as const).find(t => t === q.get('time')) ?? 'day' satisfies Time

Object.assign(document.body.style, { margin: '0', overflow: 'hidden', background: '#14160f' })
const app = document.querySelector<HTMLElement>('#app')!
Object.assign(app.style, { position: 'fixed', inset: '0', overflow: 'hidden' })

const stage = window.__STAGE = createStage(app, mountHud, { still: q.has('still'), lean: q.has('lean') ? Number(q.get('lean')) : null, edges: q.has('edges') })
const built: Partial<Record<Built, Promise<StageView>>> = {}

let turn = 0
async function go() {
  const mine = ++turn, id: Built = location.hash === '#cereal' ? 'cereal' : 'door'
  window.__READY = false
  const view = await (built[id] ??= VIEWS[id](stage.assets, time))
  await stage.assets.ready()
  if (mine !== turn) return
  stage.show(view)
  await document.fonts.ready
  // Hooks for screenshots.
  const hold = q.get('hold'), [x = 0, y = 0] = (q.get('turn') ?? '').split(',').map(Number)
  if (hold) await stage.hold(hold, x, y)
  stage.highlight(q.get('hover'))
  if (mine === turn) requestAnimationFrame(() => { window.__READY = true })
}
addEventListener('hashchange', go)
go()
