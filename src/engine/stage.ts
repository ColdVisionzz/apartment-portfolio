import { AmbientLight, DirectionalLight, MathUtils, PerspectiveCamera, WebGLRenderer, type Object3D } from 'three'
import { createPipeline } from '../render/pipeline'
import { FOV, GLIDE, HEIGHT, HELD, LEAN, type Framing, type Light, type Pose } from '../render/style'
import type { Hud, MountHud, Stage } from '../types'
import type { Spot, StageView } from '../views'
import { createAssets } from './assets'
import { createInspect } from './inspect'
import { meshes, pick, screenBox } from './pick'

const DRAG = 6 // px a press may wander and still be a click
const TURN = .45 // degrees per px while turning
const LAMP = 60 // seconds the stairwell light stays on
const IDLE = 4, GLIMPSE = .9, PAUSE = .5 // seconds, on touch screens

const mix = (a: Pose, b: Pose, t: number): Pose => ({
  pos: a.pos.map((v, i) => MathUtils.lerp(v, b.pos[i], t)) as Pose['pos'],
  pitch: MathUtils.lerp(a.pitch, b.pitch, t), shift: MathUtils.lerp(a.shift, b.shift, t), lean: MathUtils.lerp(a.lean, b.lean, t),
})

export type Options = { still: boolean; lean: number | null; /** Magenta behind the set, for the edge check. */ edges: boolean }

/** Camera, picking, outline and holding. Everything the pointer does. */
export function createStage(host: HTMLElement, mountHud: MountHud, opts: Options) {
  const calm = opts.still || matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: opts.still, powerPreference: 'low-power' })
  const canvas = renderer.domElement
  Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0', touchAction: 'none', userSelect: 'none' })
  canvas.setAttribute('aria-hidden', 'true')
  host.append(canvas)
  renderer.setClearColor(opts.edges ? '#ff00ff' : '#14160f')

  const pipe = createPipeline(renderer, opts.edges), camera = new PerspectiveCamera(FOV, 1, .05, 20)
  const assets = createAssets(renderer.capabilities.getMaxAnisotropy()), inspect = createInspect(renderer, assets, calm)
  const lights = { ambient: new AmbientLight(), key: new DirectionalLight(), strip: new DirectionalLight() }
  lights.strip.position.set(-.2, 2, .9)

  let view: StageView | null = null, close: Extract<Spot, { does: 'close' }> | null = null, held: Spot | null = null
  let lit: Spot | null = null, under: Spot | null = null
  let W = 1, H = 1, dpr = 1, yaw = opts.lean ?? 0, pitch = 0, wantYaw = yaw, wantPitch = 0
  let pose: Pose | null = null, from: Pose | null = null, glide = 1, arrived: (() => void) | null = null
  let mouse: { x: number; y: number } | null = null, glimpsed = false // where a resting mouse is; lit by itself, not by the visitor
  let dirty = true, dark = false, lampAt = 0, last = 0, lastTouch = 0, touched = matchMedia('(hover: none)').matches, busy = false

  const portrait = () => innerWidth < innerHeight
  const goal = () => (close?.camera ?? view!.style.camera)[portrait() ? 'portrait' : 'landscape']
  const spots = () => (!view ? [] : close ? view.spots.filter(s => close!.keeps.includes(s.id)) : view.spots)
  const spot = (id: string | null) => spots().find(s => s.id === id) ?? null

  function setLight(l: Light) {
    lights.ambient.color.set(l.ambient[0]); lights.ambient.intensity = l.ambient[1] * Math.PI
    lights.key.color.set(l.key[0]); lights.key.intensity = l.key[1] * Math.PI; lights.key.position.set(...l.keyFrom)
    lights.strip.color.set(l.strip[0]); lights.strip.intensity = l.strip[1] * Math.PI
    dirty = true
  }

  function aim() {
    const p = pose!, half = p.lean
    camera.aspect = W / H
    camera.position.set(...p.pos)
    camera.rotation.set(MathUtils.degToRad(p.pitch + pitch), MathUtils.degToRad(MathUtils.clamp(yaw, -half, half)), 0, 'YXZ')
    if (p.shift) camera.setViewOffset(W, H, 0, p.shift * H, W, H); else camera.clearViewOffset()
    camera.updateProjectionMatrix(); camera.updateMatrixWorld()
  }

  function draw() {
    if (!view || !pose) return
    aim()
    pipe.room(view.scene, camera, view.style.fade, 1 - inspect.lifted * (1 - HELD.dim))
    if (lit && !held) {
      const b = screenBox(view.scene, camera, lit, W, H)
      if (b) pipe.outline(view.scene, camera, meshes(view.scene, lit, lit.outline), { x: b.x * dpr, y: (H - b.y - b.height) * dpr, width: b.width * dpr, height: b.height * dpr })
    }
    inspect.render(W / H)
    window.__STATS = { triangles: renderer.info.render.triangles, calls: renderer.info.render.calls }
    dirty = false
  }

  function resize() {
    dpr = Math.min(2, devicePixelRatio)
    const k = Math.max(1, Math.round(innerHeight * dpr / HEIGHT[portrait() ? 'portrait' : 'landscape'])) // device px per room pixel
    const w = Math.ceil(innerWidth * dpr / k), h = Math.ceil(innerHeight * dpr / k)
    renderer.setSize(w * k, h * k, false); pipe.resize(w, h, k, dpr)
    W = w * k / dpr; H = h * k / dpr
    canvas.style.width = `${W}px`; canvas.style.height = `${H}px`
    if (!view) return
    if (glide === 1) pose = goal()
    draw(); hud.moved()
  }

  /** Lights a hotspot. `quiet` keeps it from the HUD, for the glimpses on phones. */
  function light(s: Spot | null, quiet = false) {
    if (s === lit) return
    lit = s; glimpsed = quiet && !!s; dirty = true
    canvas.style.cursor = s ? 'pointer' : ''
    if (!quiet) hud.highlight(s)
  }

  const endGlimpse = () => { if (glimpsed) light(null, true) }
  /** Shadows go with the thing that casts them. */
  const shadows = (v: StageView, id: string, on: boolean) => v.scene.traverse(o => { if (o.userData.under === id) o.visible = on })
  /** Holding is over, whichever way it ended. */
  function letGo() {
    if (!held) return
    shadows(view!, held.id, true)
    held = null; busy = false; hud.held(null)
  }

  function moveTo(next: typeof close) {
    light(null); under = null
    from = pose; close = next
    const settle = () => { glide = 1; pose = goal(); draw(); hud.view(view!.id, !!close || view!.id !== 'door'); rest() }
    if (calm) return settle()
    glide = 0; arrived = settle
  }

  async function lift(s: Spot) {
    const [object] = meshes(view!.scene, s)
    light(null); under = null; held = s
    aim()
    shadows(view!, s.id, false)
    const sharp = inspect.lift(object, camera)
    dirty = true; hud.held(s)
    await sharp
    draw()
  }

  const stage: Stage = {
    hotspots: () => spots().map(({ id, name, meshes, href }) => ({ id, name, meshes, href })),
    box: id => { const s = spot(id); return s && view ? (aim(), screenBox(view.scene, camera, s, W, H)) : null },
    highlight: id => { endGlimpse(); if (!held && glide === 1) light(spot(id)) },
    activate(id) {
      const s = spot(id)
      if (!s || held || glide < 1) return
      if (s.does === 'link') location.href = s.href!
      else if (s.does === 'hold') void lift(s)
      else if (s.does === 'close') moveTo(s)
      else if (s.does === 'say') hud.say(s.line)
      else { dark = !dark; lampAt = performance.now(); setLight(dark ? view!.off! : view!.light); lampGlow() }
    },
    turn(dx, dy) { if (held) { inspect.stop(); inspect.rotate(dx, dy); dirty = true } },
    resetTurn() { inspect.reset(); dirty = true },
    putBack() {
      if (!held || busy) return
      busy = true; dirty = true
      void inspect.putBack().then(() => { if (held) { letGo(); draw() } })
    },
    back() { if (close) moveTo(null); else if (view?.id !== 'door') location.hash = '#door' },
  }
  const hud: Hud = mountHud(host, stage)

  /** The lamp behind the button only shows when the stairwell is dark. */
  function lampGlow() {
    const m = assets.material('lamp')
    m.emissive.set('#ff9a45'); m.emissiveIntensity = dark ? 2.2 : 0
  }

  // ---------- pointer ----------
  // Presses live on the canvas, so the HUD's own buttons above it never turn or put back anything.
  type Press = { x: number; y: number; x0: number; y0: number; far: boolean; vx: number; vy: number; t: number }
  const down = new Map<number, Press>()
  let pinch = 0, tapAt = 0
  const at = (x: number, y: number, touch: boolean) => (view && !held && glide === 1 ? (aim(), pick(view.scene, camera, spots(), x, y, W, H, touch)) : null)
  const find = (e: PointerEvent) => at(e.clientX, e.clientY, e.pointerType !== 'mouse')
  const over = (s: Spot | null) => { if (s !== under || (s && lit !== s)) { under = s; light(s) } }
  /** The view moved under a resting mouse. Only a change counts, so keyboard focus keeps its light. */
  function rest() { if (mouse && !down.size) { const s = at(mouse.x, mouse.y, false); if (s !== under) over(s) } }
  const spread = () => { const [a, b] = [...down.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }

  canvas.addEventListener('pointerdown', e => {
    if (e.button) return
    endGlimpse()
    touched = e.pointerType !== 'mouse'; lastTouch = performance.now()
    canvas.setPointerCapture(e.pointerId)
    down.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, far: false, vx: 0, vy: 0, t: e.timeStamp })
    if (!held) { if (touched) over(find(e)); return }
    inspect.stop()
    if (down.size === 2) { pinch = spread(); down.forEach(p => { p.far = true }) }
  })
  canvas.addEventListener('pointermove', e => {
    lastTouch = performance.now()
    mouse = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null
    const p = down.get(e.pointerId), dx = p ? e.clientX - p.x : 0, dy = p ? e.clientY - p.y : 0
    if (p) {
      const dt = Math.max(1, e.timeStamp - p.t) / 1000
      p.far ||= Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > DRAG
      Object.assign(p, { x: e.clientX, y: e.clientY, t: e.timeStamp, vx: MathUtils.lerp(p.vx, dx * TURN / dt, .5), vy: MathUtils.lerp(p.vy, dy * TURN / dt, .5) })
    }
    if (held) {
      if (down.size === 2) { const now = spread(); inspect.zoomBy(now / (pinch || now)); pinch = now } else if (p?.far) inspect.rotate(dx * TURN, dy * TURN)
      if (p) dirty = true
    } else if (e.pointerType === 'mouse') {
      wantYaw = -(e.clientX / innerWidth * 2 - 1) * LEAN.mouse; wantPitch = -(e.clientY / innerHeight * 2 - 1) * LEAN.pitch
      if (!p?.far) over(find(e))
    } else if (p) over(find(e))
  })
  const up = (e: PointerEvent) => {
    const p = down.get(e.pointerId)
    down.delete(e.pointerId); lastTouch = performance.now()
    if (held) {
      if (!p || down.size) return
      // Coast only if it was still moving when let go. Two quick taps turn it back to the front.
      if (p.far) { tapAt = 0; if (e.timeStamp - p.t < 60) inspect.coast(p.vx, p.vy) } else if (e.timeStamp - tapAt < 320) { tapAt = 0; stage.resetTurn() } else tapAt = e.timeStamp
      return
    }
    const s = p && !p.far && e.type === 'pointerup' ? find(e) : null
    if (e.pointerType !== 'mouse') over(null)
    if (!s) return
    if (s.href && (e.ctrlKey || e.metaKey)) window.open(s.href, '_blank', 'noopener'); else stage.activate(s.id)
  }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('pointerleave', e => { mouse = null; if (e.pointerType === 'mouse' && !down.size && !held) over(null) })
  canvas.addEventListener('wheel', e => { if (held) { e.preventDefault(); inspect.zoomBy(Math.exp(-e.deltaY * .0012)); dirty = true } }, { passive: false })

  // ---------- time ----------
  function glimpse(now: number) {
    if (!touched || opts.still || held || glide < 1 || !view || down.size) return
    const t = (now - lastTouch) / 1000 - IDLE, all = spots()
    if (t < 0 || (lit && under)) return
    const round = all.length * (GLIMPSE + PAUSE) + IDLE, at = (t % round) / (GLIMPSE + PAUSE), i = Math.floor(at)
    light(i < all.length && at - i < GLIMPSE / (GLIMPSE + PAUSE) ? all[i] : null, true)
  }

  function tick(now: number) {
    const dt = Math.min(.1, (now - last) / 1000); last = now
    if (glide < 1 && from) {
      glide = Math.min(1, glide + dt / GLIDE)
      const t = glide < .5 ? 4 * glide ** 3 : 1 - (-2 * glide + 2) ** 3 / 2
      pose = mix(from, goal(), t); dirty = true
      if (glide === 1) { arrived?.(); arrived = null }
    }
    if (!calm && opts.lean === null && !inspect.active && Math.abs(wantYaw - yaw) + Math.abs(wantPitch - pitch) > .01) {
      const k = 1 - Math.exp(-LEAN.ease * dt)
      yaw += (wantYaw - yaw) * k; pitch += (wantPitch - pitch) * k
      draw(); hud.moved(); rest()
    }
    if (inspect.tick(dt)) dirty = true
    if (!opts.still && view?.off && !dark && now - lampAt > LAMP * 1000) { dark = true; setLight(view.off); lampGlow() }
    glimpse(now)
    if (dirty) draw()
  }
  addEventListener('resize', resize)
  renderer.setAnimationLoop(tick)
  resize()

  return Object.assign(stage, {
    assets,
    show(next: StageView) {
      if (held) { inspect.drop(); letGo() }
      view = next; close = null; from = null; glide = 1; lit = under = null; dark = false; lampAt = performance.now()
      next.scene.add(lights.ambient, lights.key, lights.strip)
      setLight(next.light); if (next.off) lampGlow()
      resize(); hud.view(next.id, next.id !== 'door')
    },
    /** For the URL hook: lift and wait for the sharp print. */
    async hold(id: string, x: number, y: number) { const s = spot(id); if (s?.does !== 'hold') return; await lift(s); inspect.rotate(x, 0); inspect.rotate(0, y); draw() },
    /** For tests. */
    state: () => ({ lit: lit?.id ?? null, held: held?.id ?? null, close: !!close, angle: inspect.angle, dark }),
  })
}
declare global { interface Window { __READY?: boolean; __STATS?: { triangles: number; calls: number }; __STAGE?: ReturnType<typeof createStage> } }
