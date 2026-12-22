import { createStage } from './engine/stage'
import { mountHud } from './ui/hud'
import { createViews, isView, type Time } from './views'

const q = new URLSearchParams(location.search)
const time = (['day', 'dusk', 'night'] as const).find(t => t === q.get('time')) ?? 'day' satisfies Time

Object.assign(document.body.style, { margin: '0', overflow: 'hidden', background: '#14160f' })
const app = document.querySelector<HTMLElement>('#app')!
Object.assign(app.style, { position: 'fixed', inset: '0', overflow: 'hidden' })

const stage = window.__STAGE = createStage(app, mountHud, { still: q.has('still'), edges: q.has('edges') })
const { assets } = stage, view = createViews(assets, time)

/** The rest of the apartment, behind the closed door. */
async function loadRoom() {
  assets.count()
  const hub = await view('hub')
  await assets.ready()
  stage.ready(hub)
}
let room: Promise<void> | undefined

let turn = 0
async function go() {
  const mine = ++turn, hash = location.hash.slice(1), id = isView(hash) ? hash : 'door'
  window.__READY = false
  const next = await view(id)
  await assets.ready()
  if (mine !== turn) return
  await stage.show(next)
  room ??= loadRoom()
  await document.fonts.ready
  if (mine !== turn) return
  // Hooks for screenshots.
  const hold = q.get('hold'), hover = q.get('hover'), [x = 0, y = 0] = (q.get('turn') ?? '').split(',').map(Number)
  if (hold) await stage.hold(hold, x, y)
  if (hover) stage.highlight(hover)
  if (mine === turn) requestAnimationFrame(() => { window.__READY = true })
}
addEventListener('hashchange', go)
go()
