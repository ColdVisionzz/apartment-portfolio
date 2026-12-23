import { createStage } from './engine/stage'
import { mountHud } from './ui/hud'
import { createViews, isView } from './views'
import { sky, TIMES, WEATHERS, type Answer } from './world/sky'

const q = new URLSearchParams(location.search), still = q.has('still')

Object.assign(document.body.style, { margin: '0', overflow: 'hidden', background: '#14160f' })
const app = document.querySelector<HTMLElement>('#app')!
Object.assign(app.style, { position: 'fixed', inset: '0', overflow: 'hidden' })

/** No WebGL, no room: the plain version says it all. */
function start() {
  try { return createStage(app, mountHud, { still, edges: q.has('edges') }) } catch (e) { location.replace('/cv'); throw e }
}
const stage = window.__STAGE = start(), { assets } = stage

// ---------- the light outside ----------
let answer: Answer | null = null
/** ?time= and ?weather= win. A still picture is a clear day unless they say otherwise. */
function outside() {
  const now = still ? { time: 'day', weather: 'clear' } as const : sky(answer, new Date())
  return { time: TIMES.find(t => t === q.get('time')) ?? now.time, weather: WEATHERS.find(w => w === q.get('weather')) ?? now.weather }
}
const { view, sky: change } = createViews(assets, app, outside(), { calm: stage.calm, still, screen: stage.screen })
async function ask() {
  try {
    const r = await fetch('/api/weather', { signal: AbortSignal.timeout(10_000) })
    if (r.ok) answer = await r.json()
  } catch { /* the last answer, or a grey day by the clock */ }
  change(outside()); stage.relight()
}
if (!still) { void ask(); setInterval(ask, 15 * 60_000) }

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
  if (still) await stage.still()
  if (mine === turn) requestAnimationFrame(() => { window.__READY = true })
}
addEventListener('hashchange', go)
go()
