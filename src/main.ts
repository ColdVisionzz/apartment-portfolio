import { stockholm, type Activity } from '../server/days'
import { createStage } from './engine/stage'
import { mountHud } from './ui/hud'
import { createViews, isView } from './views'
import { heard, sky, TIMES, WEATHERS, type Answer } from './world/sky'

const q = new URLSearchParams(location.search), still = q.has('still')

Object.assign(document.body.style, { margin: '0', overflow: 'hidden', background: '#14160f' })
const app = document.querySelector<HTMLElement>('#app')!
Object.assign(app.style, { position: 'fixed', inset: '0', overflow: 'hidden' })

/** The front page in plain HTML, already in index.html (src/ui/front.ts). It goes when the room has started, and without WebGL it is the page. */
const plain = document.querySelector<HTMLElement>('#plain')!
function start() {
  try { const stage = createStage(app, mountHud, { still, edges: q.has('edges') }); plain.hidden = true; return stage }
  catch (e) { app.remove(); document.body.removeAttribute('style'); plain.style.animation = 'none'; throw e }
}
const stage = window.__STAGE = start(), { assets } = stage

// ---------- the light outside ----------
let answer: Answer | null = null, answered = 0
/** ?time= and ?weather= win. A still picture is a clear day unless they say otherwise. */
function outside() {
  const now = still ? { time: 'day', weather: 'clear' } as const : sky(answer, new Date())
  return { time: TIMES.find(t => t === q.get('time')) ?? now.time, weather: WEATHERS.find(w => w === q.get('weather')) ?? now.weather }
}
/** What goes with it at the window. */
const listen = () => { const s = outside(); stage.sound.outside(heard(s, answer, new Date(), still || s.time === q.get('time'))) }
listen()
const { view, sky: change } = createViews(assets, app, outside(), { calm: stage.calm, still, screen: stage.screen, leaf: stage.leaf })
async function ask() {
  try {
    const r = await fetch('/api/weather', { signal: AbortSignal.timeout(10_000) })
    if (r.ok) { answer = await r.json(); answered = Date.now() }
  } catch { /* the last answer while it is fresh, then a grey day by the clock */ }
  if (Date.now() - answered > 3 * 60 * 60_000) answer = null
  change(outside()); listen(); stage.relight()
}
if (!still) { void ask(); setInterval(ask, 15 * 60_000) }

// ---------- the calendar on the wall ----------
// Pictures (?still=1) show what the server says, like every visitor sees it. Only a server started with FAKE_UPSTREAM=1 has invented numbers.
let activity: Activity = { today: stockholm(Date.now()), days: [], state: 'none' }
/** An hour after the last time, five minutes after one without a full answer, or when Stockholm gets another date. Without an answer the calendar keeps its last numbers, on the right page. */
async function count() {
  try {
    const r = await fetch('/api/activity', { signal: AbortSignal.timeout(10_000) })
    if (!r.ok) throw new Error()
    activity = await r.json()
  } catch { activity = { ...activity, today: stockholm(Date.now()) } }
  await stage.activity(activity)
}
async function keepCounting() {
  let day = '', next = 0
  const look = () => { const now = stockholm(Date.now()); if (now === day && Date.now() < next) return; day = now; next = Date.now() + 5 * 60_000; return count().then(() => { if (activity.state === 'live' && activity.today === now) next = Date.now() + 60 * 60_000 }) }
  setInterval(look, 20_000)
  await look()
}

/** The rest of the apartment, behind the closed door. */
async function loadRoom() {
  assets.count(); void stage.activity(activity)
  const hub = await view('hub')
  await assets.ready()
  stage.ready(hub)
}
let room: Promise<void> | undefined, counted: Promise<void> | undefined

let turn = 0
async function go() {
  const mine = ++turn, hash = location.hash.slice(1), id = isView(hash) ? hash : 'door'
  window.__READY = false
  const next = await view(id)
  await assets.ready()
  if (mine !== turn) return
  if (id !== 'door') void stage.activity(activity) // an ordinary calendar until the numbers are in
  await stage.show(next)
  room ??= loadRoom(); counted ??= room.then(keepCounting)
  if (still && id !== 'door') await counted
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
