import { Box3, Frustum, MathUtils, Matrix4, PerspectiveCamera, Vector3, WebGLRenderer, type Mesh, type Object3D } from 'three'
import { lines } from '../content/content'
import { createPipeline } from '../render/pipeline'
import { GLIDE, HEIGHT, HELD, INTRO, LEAN, ROOM, type Framing, type Pose } from '../render/style'
import type { Hud, MountHud, Stage } from '../types'
import type { Spot, StageView } from '../views'
import { createScreen } from '../world/screen'
import { createAssets } from './assets'
import { createInspect } from './inspect'
import { corners, flat, meshes, pick, screenBox } from './pick'

const DRAG = 6 // px a press may wander and still be a click
const TURN = .45 // degrees per px while turning
const QUICK = 300 // ms after the last mouse move in which a press still means what was lit then
const LAMP = 60 // seconds the stairwell light stays on
const FLING = .12 // seconds a slide runs on after the finger lets go
const RATTLE = .5 // seconds the locked handle shakes
const BEEN = 'been-home'
const IDLE = 4, GLIMPSE = .9, PAUSE = .5 // seconds, on touch screens

const { lerp, clamp, degToRad: rad } = MathUtils
const mix = (a: Pose, b: Pose, t: number): Pose => ({
  pos: a.pos.map((v, i) => lerp(v, b.pos[i], t)) as Pose['pos'],
  yaw: lerp(a.yaw, b.yaw, t), pitch: lerp(a.pitch, b.pitch, t), fov: lerp(a.fov, b.fov, t), shift: lerp(a.shift, b.shift, t), lean: lerp(a.lean, b.lean, t),
})
/** 0 to 1 while t goes from a to b, eased. */
const ease = (t: number, a = 0, b = 1) => { const k = clamp((t - a) / (b - a), 0, 1); return k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2 }
/** Up and back down between a and b, soft at both ends. */
const bump = (t: number, a = 0, b = 1) => Math.sin(Math.PI * clamp((t - a) / (b - a), 0, 1)) ** 2
const sunk = (p: Pose, down: number, tilt: number): Pose => ({ ...p, pos: [p.pos[0], p.pos[1] - down, p.pos[2]], pitch: p.pitch - tilt })

export type Options = { still: boolean; /** Magenta behind the set, for the edge check. */ edges: boolean }

/** Camera, picking, outline and holding. Everything the pointer does. */
export function createStage(host: HTMLElement, mountHud: MountHud, opts: Options) {
  const calm = opts.still || matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: opts.still, powerPreference: 'low-power' })
  const canvas = renderer.domElement
  Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0', touchAction: 'none', userSelect: 'none' })
  canvas.setAttribute('aria-hidden', 'true')
  host.append(canvas)
  renderer.setClearColor(opts.edges ? '#ff00ff' : '#14160f')

  const pipe = createPipeline(renderer, opts.edges), camera = new PerspectiveCamera(50, 1, .05, 20)
  const assets = createAssets(renderer), inspect = createInspect(renderer, assets, calm), screen = createScreen(renderer.capabilities.getMaxAnisotropy(), calm)

  let view: StageView | null = null, close: Extract<Spot, { does: 'close' }> | null = null, held: Spot | null = null
  let lit: Spot | null = null, under: Spot | null = null
  let W = 1, H = 1, dpr = 1, yaw = 0, pitch = 0, wantYaw = 0, wantPitch = 0
  let reading = false // the computer fills the picture, or is about to, or did a moment ago
  let pose: Pose | null = null, from: Pose | null = null, glide = 1, arrived: (() => void) | null = null
  let slid = 0, wantSlid = 0 // metres to the right of where the view starts, in portrait
  const kept = new Map<StageView, number>() // where each view was left
  let home: StageView | null = null // `hub`, once the room behind the door is ready
  let intro: { from: Pose; start: number; /** Seconds. 0 stands still, for looking at one moment. */ time: number; t: number } | null = null, rattle = 0
  let mouse: { x: number; y: number } | null = null, glimpsed = false // where a resting mouse is; lit by itself, not by the visitor
  let dirty = true, dark = false, lampAt = 0, last = 0, lastTouch = 0, touched = matchMedia('(hover: none)').matches, busy = false

  const portrait = () => innerWidth < innerHeight
  const still = () => glide === 1 && !intro
  const framing = () => close?.camera ?? view!.camera
  const goal = (c = framing()): Pose => {
    if (!portrait()) return c.landscape
    if (!c.slide || !slid) return c.portrait
    const end = c.slide[slid < 0 ? 0 : 1], all = along(c, end.pos)
    return all ? mix(c.portrait, end, slid / all) : c.portrait
  }
  /** Metres from where the view starts to beside `p`, positive to the right. */
  const along = (c: Framing, p: number[]) => {
    const [l, r] = c.slide!.map(e => new Vector3(...e.pos))
    return new Vector3(...p).sub(new Vector3(...c.portrait.pos)).dot(r.sub(l).normalize())
  }
  /** Moves along the room or the wall. False where the view has nowhere to slide. */
  function slideTo(x: number) {
    const c = view && framing()
    if (!c?.slide || !portrait()) return false
    const [l, r] = c.slide.map(e => along(c, e.pos))
    wantSlid = clamp(x, l, r)
    if (calm && still()) { slid = wantSlid; pose = goal(); draw(); hud.moved() }
    return true
  }
  /** The same, for a drag of so many px. */
  const drag = (px: number) => !!view && slideTo(wantSlid - px / innerWidth * (framing().drag ?? 0))
  /** How much of a thing's width is in the picture, 0 to 1. */
  function seen(s: Spot) {
    const b = stage.box(s.id)
    return b ? (Math.min(innerWidth, b.x + b.width) - Math.max(0, b.x)) / b.width : 0
  }
  /** Slides until a thing is in the picture, where the view can. */
  function bring(s: Spot) {
    const c = framing()
    if (c.slide && seen(s) < 1) slideTo(along(c, new Box3().setFromObject(meshes(view!.scene, s)[0]).getCenter(new Vector3()).toArray()))
  }
  const spots = () => (!view ? [] : view.spots.filter(s => (close ? close.keeps.includes(s.id) : !s.near)))
  const spot = (id: string | null) => spots().find(s => s.id === id) ?? null

  function aim() {
    const p = pose!
    camera.aspect = W / H; camera.fov = p.fov
    camera.position.set(...p.pos)
    camera.rotation.set(rad(p.pitch + clamp(pitch, -p.lean, p.lean)), rad(p.yaw + clamp(yaw, -p.lean, p.lean)), 0, 'YXZ')
    if (p.shift) camera.setViewOffset(W, H, 0, p.shift * H, W, H); else camera.clearViewOffset()
    camera.updateProjectionMatrix(); camera.updateMatrixWorld()
  }

  function draw() {
    if (!view || !pose) return
    aim()
    if (intro) pipe.room(home!.scene, camera, lerp(view.fade, home!.fade, walked(intro.t)), 1, view.scene, ROOM.doorway)
    else pipe.room(view.scene, camera, view.fade, 1 - inspect.lifted * (1 - HELD.dim))
    if (reading) { const glass = view.scene.getObjectByName('screen_pc'); if (glass) pipe.sharp(view.scene, camera, glass, screen) }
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
    if (still()) pose = goal()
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

  /** On the way from a pose to where the view wants to be. */
  const glided = (a: Pose, t: number) => { const dip = bump(t ** 1.6); return sunk(mix(a, goal(), ease(t)), GLIDE.drop * dip, GLIDE.tilt * dip) }
  function settle() {
    glide = 1; reading = view!.id === 'pc'; pose = goal(); view!.single?.(close?.id ?? null, 1); draw()
    hud.view(view!.id, !!close || view!.id !== 'door')
    if (view!.id === 'diplomas') hud.close(close?.id ?? null)
    rest()
    arrived?.(); arrived = null
  }
  /** Glides from wherever the camera is now, also halfway through another glide. */
  function moveTo(next: StageView, up: typeof close) {
    light(null); under = null
    if (view!.id === 'diplomas' && close && !up) hud.close(null) // on its way; a step to a neighbour isn't
    const was = close
    kept.set(view!, wantSlid)
    reading = next.id === 'pc' || view!.id === 'pc'
    from = pose; view = next; close = up
    slid = wantSlid = kept.get(next) ?? 0
    // Next and Previous may have gone to a diploma out of the picture. Back on the wall it is in sight.
    if (was && !up && next.spots.includes(was)) { pose = goal(); bring(was); slid = wantSlid; pose = from }
    if (calm) settle(); else glide = 0
  }

  // ---------- the front door ----------
  /** Steps are steadier than a glide. */
  const walked = (t: number) => MathUtils.smoothstep(t, .17, .66)
  /** Angles of the open door and the pressed handle, in degrees. */
  function hinge(door: number, lever: number) {
    const d = view!.scene.getObjectByName('door'), h = view!.scene.getObjectByName('handle')
    if (d) d.rotation.y = rad(door)
    if (h) h.rotation.z = (h.userData.rest ??= h.rotation.z) + rad(lever)
    dirty = true
  }
  /** One moment of the way in, 0 to 1: lever, door, steps, a breath, `hub`. In room coordinates, where the stairwell lies beyond the doorway. */
  function introAt(t: number) {
    const i = intro!, walk = walked(t)
    i.t = t
    hinge(108 * ease(t, .07, .36), 38 * (ease(t, 0, .07) - ease(t, .16, .24)))
    pose = sunk(mix(mix(i.from, portrait() ? ROOM.step.portrait : ROOM.step.landscape, walk), goal(home!.camera), ease(t, .76, 1)), .009 * (1 - Math.cos(walk * Math.PI * 8)) + .03 * bump(t, .62, .84), 1.2 * bump(t, .62, .84))
  }
  function startIntro(time: number) {
    light(null); under = null; rattle = 0
    const p = goal()
    intro = { from: { ...p, pos: [p.pos[0], p.pos[1], p.pos[2] + ROOM.doorway] }, start: performance.now(), time, t: 0 }
    introAt(0); hud.intro(true)
  }
  function endIntro() {
    if (!intro) return
    intro = null; hinge(0, 0); hud.intro(false)
    try { localStorage.setItem(BEEN, '1') } catch { /* private window: the long way in every time */ }
  }
  function goIn() {
    if (!home) { if (!calm) rattle = performance.now(); return hud.say(lines.loading(Math.min(99, assets.percent()))) }
    let been = false
    try { been = !!localStorage.getItem(BEEN) } catch { /* as above */ }
    if (calm) arrive(); else startIntro(been ? INTRO.again : INTRO.first)
  }
  /** Home, at once. The hash follows, and finds the view already there. */
  function arrive() { void stage.show(home!); location.hash = '#hub' }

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

  const stage: Stage & { show(next: StageView): Promise<void> } = {
    hotspots: () => spots().map(({ id, name, meshes, href }) => ({ id, name, meshes, href })),
    box: id => { const s = spot(id); return s && view ? (aim(), screenBox(view.scene, camera, s, W, H)) : null },
    highlight(id) {
      endGlimpse()
      if (held || !still()) return
      const s = spot(id)
      if (s) bring(s) // focus on something out of the picture
      light(s)
    },
    activate(id) {
      const s = spot(id)
      if (!s || held || !still()) return
      if (s.does === 'link') location.href = s.href!
      else if (s.does === 'hold') void lift(s)
      else if (s.does === 'close') moveTo(view!, s)
      else if (s.does === 'go') location.hash = `#${s.to}`
      else if (s.does === 'enter') goIn()
      else if (s.does === 'say') hud.say(s.line)
      else if (s.does === 'note') hud.note()
      else if (s.does === 'channel') view!.tv!.press(s.by)
      else lamp(!dark)
    },
    turn(dx, dy) { if (held) { inspect.stop(); inspect.rotate(dx, dy); dirty = true } },
    resetTurn() { inspect.reset(); dirty = true },
    putBack() {
      if (!held || busy) return
      busy = true; dirty = true
      void inspect.putBack().then(() => { if (held) { letGo(); draw() } })
    },
    back() { if (close) moveTo(view!, null); else if (view && view.id !== 'door') location.hash = view.id === 'hub' ? '#door' : '#hub' },
    step(by) {
      const all = view?.spots.filter(s => s.does === 'close') ?? [], i = all.findIndex(s => s === close)
      if (i >= 0 && view!.id === 'diplomas') moveTo(view!, all[(i + by + all.length) % all.length])
    },
    corners(name) {
      const o = view?.scene.getObjectByName(name) as Mesh | undefined
      if (!o?.isMesh) return null
      aim()
      return corners(o.userData.flat ??= flat(o), camera, W, H)
    },
    picture(p) { screen.show(p); dirty = true },
    skip() { if (intro) arrive() },
    /** Goes to a view: a glide within the room, a cut between room and stairwell. Resolves when it has settled, or another has taken over. */
    show(next) {
      if (next === view && !intro) return Promise.resolve()
      endIntro()
      if (held) { inspect.drop(); letGo() }
      if (view?.id === 'diplomas' && close) hud.close(null)
      const cut = next.scene !== view?.scene
      arrived?.()
      return new Promise(done => {
        arrived = done
        if (!cut) return moveTo(next, null)
        view = next; close = null; from = null; lit = under = null; glide = 1
        canvas.style.cursor = ''; hud.highlight(null)
        slid = wantSlid = 0; kept.clear()
        if (next.id === 'door') { hinge(0, 0); lamp(false) }
        resize(); settle()
      })
    },
  }
  const hud: Hud = mountHud(host, stage)

  /** Stairwell light. The lamp behind the button only shows when it is dark. */
  function lamp(off: boolean) {
    dark = off; lampAt = performance.now(); dirty = true
    view!.lights(off ? view!.off! : view!.light)
    const m = assets.material('lamp')
    m.emissive.set('#ff9a45'); m.emissiveIntensity = dark ? 2.2 : 0
  }

  // ---------- pointer ----------
  // Presses live on the canvas, so the HUD's own buttons above it never turn or put back anything.
  type Press = { /** What was under it when it went down. */ on: Spot | null; x: number; y: number; x0: number; y0: number; far: boolean; vx: number; vy: number; t: number }
  const down = new Map<number, Press>()
  let pinch = 0, tapAt = 0, aimed: { on: Spot | null; x: number; y: number; t: number } | null = null
  const at = (x: number, y: number, touch: boolean) => (view && !held && still() ? (aim(), pick(view.scene, camera, spots(), x, y, W, H, touch)) : null)
  const find = (e: PointerEvent) => at(e.clientX, e.clientY, e.pointerType !== 'mouse')
  const over = (s: Spot | null) => { if (s !== under || (s && lit !== s)) { under = s; light(s) } }
  /** The view moved under a resting mouse. Only a change counts, so keyboard focus keeps its light. */
  function rest() { if (mouse && !down.size && still()) { const s = at(mouse.x, mouse.y, false); if (s !== under) over(s) } }
  const spread = () => { const [a, b] = [...down.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }

  canvas.addEventListener('pointerdown', e => {
    if (e.button) return
    if (intro) return stage.skip() // and this press does nothing else
    endGlimpse()
    touched = e.pointerType !== 'mouse'; lastTouch = performance.now()
    canvas.setPointerCapture(e.pointerId)
    // The view starts to lean the moment the mouse moves, so a quick click means what the mouse was moved to.
    const quick = !touched && aimed && aimed.x === e.clientX && aimed.y === e.clientY && performance.now() - aimed.t < QUICK ? aimed.on : null
    down.set(e.pointerId, { on: held ? null : quick ?? find(e), x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, far: false, vx: 0, vy: 0, t: e.timeStamp })
    if (!held) { if (touched) over(down.get(e.pointerId)!.on); return }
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
      return
    }
    // A sideways drag moves along the room, or leans where it can't. It lights things on the way.
    const slides = !!p?.far && drag(dx)
    if (e.pointerType === 'mouse') {
      wantYaw = -(e.clientX / innerWidth * 2 - 1) * LEAN.mouse; wantPitch = -(e.clientY / innerHeight * 2 - 1) * LEAN.pitch
      if (!p?.far) { const on = find(e); aimed = { on, x: e.clientX, y: e.clientY, t: performance.now() }; over(on) }
    } else if (p) {
      if (p.far && !slides) wantYaw = clamp((e.clientX - p.x0) * LEAN.finger, -LEAN.mouse, LEAN.mouse)
      over(find(e))
    }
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
    // The view leans between press and release, so what counts is where the press began.
    const s = p?.on && !p.far && e.type === 'pointerup' && spots().includes(p.on) ? p.on : null
    if (p?.far && e.timeStamp - p.t < 60) drag(p.vx / TURN * FLING)
    if (e.pointerType !== 'mouse') { over(null); wantYaw = 0 }
    if (!s) return
    if (s.href && (e.ctrlKey || e.metaKey)) window.open(s.href, '_blank', 'noopener'); else stage.activate(s.id)
  }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('pointerleave', e => { mouse = null; if (e.pointerType === 'mouse' && !down.size && !held) over(null) })
  canvas.addEventListener('wheel', e => { if (held) { e.preventDefault(); inspect.zoomBy(Math.exp(-e.deltaY * .0012)); dirty = true } }, { passive: false })

  // ---------- time ----------
  /** The TV and the weather, while they are in the picture and nothing is in the hand. The room stands still behind a held thing. */
  const frustum = new Frustum(), lens = new Matrix4()
  function alive(now: number) {
    const v = intro ? home! : view
    if (!v || !pose) return
    aim(); frustum.setFromProjectionMatrix(lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const m of v.moving ?? home?.moving ?? []) if (m.tick(now, !!v.moving && !held && !document.hidden && frustum.intersectsBox(m.box))) dirty = true
  }

  function glimpse(now: number) {
    if (!touched || opts.still || held || !still() || !view || down.size) return
    const t = (now - lastTouch) / 1000 - IDLE
    if (t < 0 || (lit && under)) return
    const all = spots().filter(s => s.does !== 'say' && seen(s) > .3)
    if (!all.length) return
    const round = all.length * (GLIMPSE + PAUSE) + IDLE, at = (t % round) / (GLIMPSE + PAUSE), i = Math.floor(at)
    light(i < all.length && at - i < GLIMPSE / (GLIMPSE + PAUSE) ? all[i] : null, true)
  }

  function tick(now: number) {
    const dt = Math.min(.1, (now - last) / 1000); last = now
    if (intro?.time) {
      const t = (now - intro.start) / 1000 / intro.time
      if (t >= 1) arrive(); else introAt(Math.max(0, t))
    } else if (glide < 1 && from) {
      glide = Math.min(1, glide + dt / GLIDE.time)
      pose = glided(from, glide); dirty = true
      if (glide === 1) settle()
    }
    if (view?.single?.(close?.id ?? null, dt / GLIDE.time)) dirty = true
    if (rattle) {
      const t = (now - rattle) / 1000 / RATTLE, k = t < 1 ? Math.sin(t * Math.PI * 7) * (1 - t) : 0
      hinge(.5 * k, 16 * Math.abs(k))
      if (t >= 1) rattle = 0
    }
    if (!calm && !inspect.active && (Math.abs(wantYaw - yaw) + Math.abs(wantPitch - pitch) > .01 || Math.abs(wantSlid - slid) > .001)) {
      const k = 1 - Math.exp(-LEAN.ease * dt)
      yaw += (wantYaw - yaw) * k; pitch += (wantPitch - pitch) * k; slid += (wantSlid - slid) * (1 - Math.exp(-16 * dt))
      if (still()) pose = goal()
      draw(); hud.moved(); rest()
    }
    if (inspect.tick(dt)) dirty = true
    if (!opts.still && view?.off && still() && !dark && now - lampAt > LAMP * 1000) lamp(true)
    glimpse(now); alive(now)
    if (dirty) draw()
  }
  addEventListener('resize', resize)
  renderer.setAnimationLoop(tick)
  resize()

  return Object.assign(stage, {
    assets, calm, screen,
    /** The room is in, so the handle works. Drawn once out of sight, outline too, so neither the door nor the first hover stutters. */
    ready(hub: StageView) {
      home = hub
      if (view?.id !== 'door' || !still()) return
      const was = pose
      pose = goal(hub.camera); aim(); pipe.room(hub.scene, camera, 0, 1); pipe.outline(hub.scene, camera, meshes(hub.scene, hub.spots[0]), { x: 0, y: 0, width: 1, height: 1 }); pose = was; draw()
    },
    /** The light has changed. A stairwell in the dark stays dark. */
    relight() { if (dark && view?.off) view.lights(view.off); dirty = true },
    /** For pictures: resolves when the TV shows its still frame, if it is in the picture. */
    async still() { alive(performance.now()); const v = intro ? home! : view; if (v?.tv && frustum.intersectsBox(v.tv.box) && !held) await v.tv.settled(); draw() },
    /** For the URL hook: lift and wait for the sharp print. */
    async hold(id: string, x: number, y: number) { const s = spot(id); if (s?.does !== 'hold') return; await lift(s); inspect.rotate(x, 0); inspect.rotate(0, y); draw() },
    /** For pictures and the edge check: an exact lean in degrees, a slide in metres, or one moment of the intro or of the way here from `hub`, 0 to 1. */
    look({ yaw: y = 0, pitch: p = 0, slide = 0, intro: t = -1, glide: g = -1 }: { yaw?: number; pitch?: number; slide?: number; intro?: number; glide?: number }) {
      yaw = wantYaw = y; pitch = wantPitch = p
      slideTo(slide)
      if (t >= 0) { if (!intro) startIntro(0); introAt(t) }
      if (g >= 0) pose = glided(goal(home!.camera), g)
      draw()
    },
    /** For tests. */
    state: () => ({ view: view?.id ?? null, lit: lit?.id ?? null, held: held?.id ?? null, close: !!close, angle: inspect.angle, dark, moving: !still(), intro: !!intro, home: !!home, slid, pos: camera.position.toArray(), yaw: MathUtils.radToDeg(camera.rotation.y), fov: camera.fov, tv: (view?.tv ?? home?.tv)?.state() ?? null, at: close?.id ?? null }),
  })
}
declare global { interface Window { __READY?: boolean; __STATS?: { triangles: number; calls: number }; __STAGE?: ReturnType<typeof createStage> } }
