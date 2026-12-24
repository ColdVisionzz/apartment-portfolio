import { Box3, Frustum, MathUtils, Matrix4, PerspectiveCamera, Vector3, WebGLRenderer, type Mesh, type Object3D } from 'three'
import { lines } from '../content/content'
import { createPipeline } from '../render/pipeline'
import { GLIDE, HEIGHT, HELD, HINT, INTRO, LEAN, LOW, ROOM, STRENGTH, SWEEP, type Framing, type Pose, type Shape } from '../render/style'
import type { Hud, MountHud, Stage, ViewId } from '../types'
import type { Spot, StageView } from '../views'
import { createLeaf } from '../world/leaf'
import { createScreen } from '../world/screen'
import { createAssets } from './assets'
import { createInspect } from './inspect'
import { RATTLES } from '../render/sound-style'
import { bounds, corners, flat, meshes, pick, screenBox, under as names } from './pick'
import { createSound } from './sound'

const FINE: Partial<Record<ViewId, string[]>> = { calendar: ['prop:calendar'], noticeboard: ['prop:noticeboard', 'cv_ad'], door: ['cv_ad'] } // what is read there, drawn in the screen's own pixels
const DRAG = 6 // px a press may wander and still be a click
const TURN = .45 // degrees per px while turning
const TAP = 350 // ms a press on a held thing may last and still be a tap
const QUICK = 300 // ms after the last mouse move in which a press still means what was lit then
const LAMP = 60 // seconds the stairwell light stays on
const FLING = .2 // seconds a swipe is thought to run on, to tell which resting place it means
const SAG = .12 // resting places a finger can pull past the last one
const RATTLE = .5 // seconds the locked handle shakes
const BEEN = 'been-home'
/** What the things that never light up sound like when they are pressed. */
const USELESS: Record<string, string> = { curtains: 'rustle', chair: 'chair', radiator: 'radiator', mug: 'mug', vhs: 'vhs', floor: 'lino' }
const PULLED = 350 // ms the flyer takes off its pin before the CV opens
const SLID = .3 // seconds a book takes out of the row before it is in the hand
const LOOK = 90 // ms at least between two looks at what lies under a resting mouse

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

/** Camera, picking, highlights and holding. Everything the pointer does. */
export function createStage(host: HTMLElement, mountHud: MountHud, opts: Options) {
  const calm = opts.still || matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: opts.still, powerPreference: 'low-power' })
  const canvas = renderer.domElement
  Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0', touchAction: 'none', userSelect: 'none' })
  canvas.setAttribute('aria-hidden', 'true')
  host.append(canvas)
  renderer.debug.checkShaderErrors = opts.still // asking makes the browser wait for its shaders
  renderer.setClearColor(opts.edges ? '#ff00ff' : '#14160f')

  const pipe = createPipeline(renderer, opts.edges, calm), camera = new PerspectiveCamera(50, 1, .05, 20)
  const sound = createSound()
  const assets = createAssets(renderer), inspect = createInspect(renderer, assets, calm, () => !!held?.id.startsWith('figurine') && !portrait()), screen = createScreen(renderer.capabilities.getMaxAnisotropy(), calm), leaf = createLeaf(renderer, calm)

  let view: StageView | null = null, close: Extract<Spot, { does: 'close' }> | null = null, held: Spot | null = null
  let lit: Spot | null = null, under: Spot | null = null
  let W = 1, H = 1, dpr = 1, yaw = 0, pitch = 0, wantYaw = 0, wantPitch = 0
  let reading = false // the computer fills the picture, or is about to, or did a moment ago
  let fine: string[] | undefined // the same for the paper on a wall: the calendar, or the noticeboard
  let pose: Pose | null = null, from: Pose | null = null, glide = 1, arrived: (() => void) | null = null
  let slid = 0, wantSlid = 0, swaying = false, lookAt = 0 // which resting place, in portrait; parts of one on the way
  let sweep = 0, wished: string | null = null // when the look round the room began, and what the keyboard asked for meanwhile
  const kept = new Map<StageView, number>() // where each view was left
  let home: StageView | null = null // `hub`, once the room behind the door is ready
  let intro: { from: Pose; start: number; /** Seconds. 0 stands still, for looking at one moment. */ time: number; t: number } | null = null, rattle = 0
  let mouse: { x: number; y: number } | null = null // where a resting mouse is
  const glow = new Map<Spot, number>(), tinted = new Set<Object3D>() // what is lit, and how strongly; what has a colour on it now
  let hint: { spots: Spot[]; start: number } | null = null, input = performance.now(), aside = '', posed = false // things lit by themselves; the last input; where the mouse was; everything lit for a picture
  let dirty = true, dark = false, lampAt = 0, last = 0, busy = false

  const shape = (): Shape => (innerWidth < innerHeight ? 'portrait' : innerHeight <= LOW ? 'low' : 'landscape'), portrait = () => shape() === 'portrait'
  const still = () => glide === 1 && !intro && !sweep
  const framing = () => close?.camera ?? view!.camera
  /** The resting place a view starts at. */
  const start = (c: Framing) => Math.max(0, c.rests?.indexOf(c.portrait) ?? 0)
  const goal = (c = framing(), at = slid): Pose => {
    const how = shape()
    if (c.fit) return c.fit(how, innerWidth / innerHeight)
    if (how !== 'portrait') return c[how] ?? c.landscape
    if (!c.rests) return c.portrait
    const i = clamp(Math.floor(at), 0, c.rests.length - 2)
    return mix(c.rests[i], c.rests[i + 1], at - i)
  }
  /** Moves along the room or the wall. False where the view has nowhere to go. `sag` lets it go a little too far. */
  function slideTo(x: number, sag = 0) {
    const c = view && framing()
    if (!c?.rests || !portrait()) return false
    wantSlid = clamp(x, -sag, c.rests.length - 1 + sag)
    if (calm && still()) { slid = wantSlid; pose = goal(); draw(); hud.moved() }
    return true
  }
  /** The same, for a drag of so many px. */
  const drag = (px: number, sag = SAG) => !!view && slideTo(wantSlid - px / innerWidth * (framing().drag ?? 1), sag)
  /** How much of a thing's width is in the picture, 0 to 1. */
  function seen(s: Spot) {
    const b = stage.box(s.id)
    return b ? (Math.min(innerWidth, b.x + b.width) - Math.max(0, b.x)) / b.width : 0
  }
  /** Where the middle of its visible part is, for left to right. */
  const middle = (s: Spot) => { const b = stage.box(s.id)!; return Math.max(0, b.x) + Math.min(innerWidth, b.x + b.width) }
  /** Goes to the resting place that shows a thing best, the nearest first. */
  function bring(s: Spot) {
    const c = framing(), was = pose
    if (!c.rests || !portrait()) return
    let best = -1, most = 0
    for (const i of c.rests.map((_, i) => i).sort((a, b) => Math.abs(a - wantSlid) - Math.abs(b - wantSlid))) { pose = goal(c, i); const much = seen(s); if (much > most + .02) { best = i; most = much } }
    pose = was
    if (best >= 0) slideTo(best)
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

  /** Puts the colours on what glows and takes them off the rest. */
  function paint() {
    const now = new Map<Object3D, [Spot, number]>()
    if (!held) for (const [s, level] of glow) for (const o of meshes(view!.scene, s, s.tint)) now.set(o, [s, level])
    else if (view!.id === 'figurines') for (const s of spots()) if (s !== held) for (const o of meshes(view!.scene, s)) now.set(o, [s, inspect.lifted])
    for (const o of tinted) if (!now.has(o)) { assets.tint(o, '#000', 0); tinted.delete(o) }
    for (const [o, [s, level]] of now) { if (held) assets.tint(o, HELD.others, level, [2, 1]); else assets.tint(o, s.colour, level, STRENGTH[s.id]); tinted.add(o) }
  }
  function draw() {
    if (!view || !pose) return
    aim(); paint()
    const taken = held && meshes(view.scene, held)[0].userData.taken
    if (taken) { taken(inspect.way); shadows(view, held!.id, inspect.way < .2) }
    if (intro) pipe.room(home!.scene, camera, lerp(view.fade, home!.fade, walked(intro.t)), 1, view.scene, ROOM.doorway)
    else pipe.room(view.scene, camera, view.fade, 1 - inspect.lifted * (1 - HELD.dim))
    if (reading) { const glass = view.scene.getObjectByName('screen_pc'); if (glass) pipe.sharp(view.scene, camera, glass, screen) }
    if (fine && !intro) leaf.sharp(view.scene, camera, fine, 1 - inspect.lifted * (1 - HELD.dim))
    inspect.render(W / H)
    window.__STATS = { triangles: renderer.info.render.triangles, calls: renderer.info.render.calls }
    dirty = false
  }

  function resize() {
    dpr = Math.min(2, devicePixelRatio)
    const k = Math.max(1, Math.round(innerHeight * dpr / HEIGHT[shape()])) // device px per room pixel
    const w = Math.ceil(innerWidth * dpr / k), h = Math.ceil(innerHeight * dpr / k)
    renderer.setSize(w * k, h * k, false); pipe.resize(w, h, k)
    W = w * k / dpr; H = h * k / dpr
    canvas.style.width = `${W}px`; canvas.style.height = `${H}px`
    if (!view) return
    if (still()) pose = goal()
    draw(); hud.moved()
  }

  /** The calendar's page is only read and turned. */
  const glows = (s: Spot) => s.does !== 'page'
  /** Lights a hotspot, for the mouse, a finger or the keyboard. */
  function light(s: Spot | null) {
    if (s === lit) return
    if (lit && !hint) glow.delete(lit)
    if (s && glows(s)) glow.set(s, 1)
    lit = s; dirty = true
    canvas.style.cursor = s ? 'pointer' : ''
    hud.highlight(s)
  }
  const dim = () => { light(null); under = null; hint = null; glow.clear(); dirty = true }

  /** Shadows go with the thing that casts them. */
  const shadows = (v: StageView, id: string, on: boolean) => v.scene.traverse(o => { if (o.userData.under === id) o.visible = on })
  /** Holding is over, whichever way it ended. */
  function letGo() {
    if (!held) return
    shadows(view!, held.id, true); meshes(view!.scene, held)[0].userData.taken?.(0)
    held = null; busy = false; hud.held(null); rest()
  }

  /** On the way from a pose to where the view wants to be. */
  const glided = (a: Pose, t: number) => { const dip = bump(t ** 1.6); return sunk(mix(a, goal(), ease(t)), GLIDE.drop * dip, GLIDE.tilt * dip) }
  function settle() {
    glide = 1; input = performance.now(); reading = view!.id === 'pc'; fine = FINE[view!.id]; pose = goal(); draw()
    hud.view(view!.id, !!close || view!.id !== 'door')
    if (view!.id === 'diplomas') hud.close(close?.id ?? null)
    rest()
    arrived?.(); arrived = null
  }
  /** Glides from wherever the camera is now, also halfway through another glide. */
  function moveTo(next: StageView, up: typeof close) {
    dim()
    if (view!.id === 'diplomas' && close && !up) hud.close(null) // on its way; a step to a neighbour isn't
    const was = close
    kept.set(view!, wantSlid)
    reading = next.id === 'pc' || view!.id === 'pc'; fine = FINE[next.id] ?? FINE[view!.id]
    from = pose; view = next; close = up
    slid = wantSlid = kept.get(next) ?? start(next.camera)
    // Next and Previous may have gone to a diploma out of the picture. Back on the wall it is in sight.
    if (was && !up && next.spots.includes(was)) { pose = goal(); bring(was); slid = wantSlid; pose = from }
    if (calm) settle(); else glide = 0
  }

  // ---------- the front door ----------
  /** Steps are steadier than a glide. */
  const walked = (t: number) => MathUtils.smoothstep(t, .17, .66), /** When he has come this far. */ walkedAt = (w: number) => lerp(.17, .66, .5 - Math.sin(Math.asin(1 - 2 * w) / 3))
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
    pose = sunk(mix(mix(i.from, ROOM.step[portrait() ? 'portrait' : 'landscape'], walk), goal(home!.camera, 0), ease(t, .76, 1)), .009 * (1 - Math.cos(walk * Math.PI * 8)) + .03 * bump(t, .62, .84), 1.2 * bump(t, .62, .84))
  }
  function startIntro(time: number) {
    dim(); rattle = 0
    const p = goal()
    intro = { from: { ...p, pos: [p.pos[0], p.pos[1], p.pos[2] + ROOM.doorway] }, start: performance.now(), time, t: 0 }
    introAt(0); hud.intro(true)
    sound.play('lock')
    if (!time) return
    sound.play('door', .07 * time); sound.play('sigh', .62 * time) // without a recording of a sigh it is a pause
    // A foot comes down each time the view is at its lowest: on stone out there, on lino past the threshold. The last one after the breath.
    const z = ROOM.step[portrait() ? 'portrait' : 'landscape'].pos[2]
    for (const w of [1, 3, 5, 7].map(n => n / 8)) sound.play(lerp(intro.from.pos[2], z, w) > ROOM.doorway ? 'stone' : 'lino', walkedAt(w) * time)
    sound.play('lino', .95 * time)
  }
  function endIntro() {
    if (!intro) return
    if (intro.t < 1) sound.cancel()
    intro = null; hinge(0, 0); hud.intro(false)
    try { localStorage.setItem(BEEN, '1') } catch { /* private window: the long way in every time */ }
  }
  function goIn() {
    if (!home) { sound.play('lock'); if (!calm) rattle = performance.now(); return hud.say(lines.loading(Math.min(99, assets.percent()))) }
    let been = false
    try { been = !!localStorage.getItem(BEEN) } catch { /* as above */ }
    if (calm) { sound.play('lock'); arrive() } else startIntro(been ? INTRO.again : INTRO.first)
  }
  /** Home, at once. The hash follows, and finds the view already there. */
  function arrive() { void stage.show(home!); location.hash = '#hub' }
  /** A standing phone shows a slice of the room. So whoever walks in is shown all of it once: from the first resting place to the last, and back to the desk. */
  function lookRound() { if (portrait() && view!.camera.rests) { slid = wantSlid = 0; sweep = performance.now(); pose = goal(); dirty = true } }
  /** At its end, or where a finger or a key stops it. */
  function stand(at: number) {
    if (!sweep) return
    sweep = 0; wantSlid = at; input = performance.now()
    if (wished) stage.highlight(wished)
    wished = null; hud.moved()
  }

  let shaken = 0
  /** The box rattles when it is picked up, put back or turned far enough. */
  function shake(by: number) { if (held?.id !== 'cereal') return; shaken += Math.abs(by); if (!by || shaken > RATTLES) { shaken = 0; sound.play('box') } }
  /** What it is made of. */
  const stuff = (id: string) => (id === 'cereal' ? 'card' : id === 'cv' ? 'paper' : id.startsWith('book') ? 'book' : 'plastic')
  async function lift(s: Spot) {
    const [object] = meshes(view!.scene, s)
    dim(); held = s
    aim()
    if (!object.userData.taken) shadows(view!, s.id, false)
    const sharp = inspect.lift(object.userData.hand ?? object, camera, object)
    dirty = true; hud.held(s); shake(0)
    if (stuff(s.id) === 'book') { sound.play('slide'); sound.play('book', SLID) } else sound.play(stuff(s.id))
    await sharp
    draw()
  }

  const stage: Stage & { show(next: StageView): Promise<void> } = {
    sound,
    hotspots: () => spots().map(({ id, name, purpose, meshes, href }) => ({ id, name, purpose, meshes, href })),
    box: id => { const s = spot(id); return s && view ? (aim(), screenBox(view.scene, camera, s, W, H)) : null },
    highlight(id) {
      if (sweep) wished = id
      if (held || !still()) return
      const s = spot(id)
      if (s) bring(s) // focus on something out of the picture
      light(s)
    },
    activate(id) {
      const s = spot(id)
      if (!s || held || !still()) return
      if (s.does === 'link') { const go = () => { location.href = s.href! }; if (sound.play('paper')) setTimeout(go, PULLED); else go() }
      else if (s.does === 'hold') void lift(s)
      else if (s.does === 'close') { sound.play(view!.id === 'diplomas' ? 'frame' : 'flap'); moveTo(view!, s) }
      else if (s.does === 'go') location.hash = `#${s.to}`
      else if (s.does === 'enter') goIn()
      else if (s.does === 'note') { sound.play('paper'); hud.note() }
      else if (s.does === 'page') hud.turn()
      else if (s.does === 'channel') { sound.play('button'); view!.tv!.press(s.by) }
      else { lamp(!dark); sound.play('timer') }
    },
    turn(dx, dy) { if (held) { inspect.stop(); inspect.rotate(dx, dy); shake(Math.abs(dx) + Math.abs(dy)); dirty = true } },
    resetTurn() { inspect.reset(); dirty = true },
    putBack() {
      if (!held || busy) return
      busy = true; dirty = true; shake(0); hud.putting()
      void inspect.putBack().then(() => { if (held) { sound.play(held.id === 'cv' ? 'flap' : `${stuff(held.id)}_down`); letGo(); draw() } })
    },
    back() { if (close) moveTo(view!, null); else if (view && view.id !== 'door') location.hash = view.id === 'hub' || view.off ? '#door' : '#hub' },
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
    page(canvas, by) { leaf.show(canvas, by); dirty = true },
    skip() { if (intro) arrive() },
    /** Goes to a view: a glide within the room, a cut between room and stairwell. Resolves when it has settled, or another has taken over. */
    show(next) {
      next.own()
      if (next === view && !intro) return Promise.resolve()
      endIntro()
      if (held) { inspect.drop(); letGo() }
      if (view?.id === 'diplomas' && close) hud.close(null)
      const cut = next.scene !== view?.scene
      arrived?.()
      return new Promise(done => {
        arrived = done
        if (!cut) return moveTo(next, null)
        dim(); view = next; close = null; from = null; glide = 1; sweep = 0
        slid = wantSlid = start(next.camera); kept.clear()
        if (next.off) { pipe.cut(); hinge(0, 0); lamp(false) }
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
  type Press = { /** What was under it when it went down. */ on: Spot | null; x: number; y: number; x0: number; y0: number; far: boolean; vx: number; vy: number; t: number; /** When it went down. */ t0: number; /** Where the room stood then. */ slid: number }
  const down = new Map<number, Press>()
  let pinch = 0, tapAt = 0, aimed: { on: Spot | null; x: number; y: number; t: number } | null = null
  const at = (x: number, y: number, touch: boolean) => (view && !held && still() ? (aim(), pick(view.scene, camera, spots(), x, y, W, H, touch)) : null)
  const find = (e: PointerEvent) => at(e.clientX, e.clientY, e.pointerType !== 'mouse')
  const over = (s: Spot | null) => { if (s !== under || (s && lit !== s)) { under = s; light(s) } }
  /** The view moved under a resting mouse, or something that lay over it is gone. An object with keyboard focus keeps its light. */
  function rest() {
    if (!mouse || down.size || !still() || document.activeElement?.classList.contains('spot')) return
    const s = document.elementFromPoint(mouse.x, mouse.y) === canvas ? at(mouse.x, mouse.y, false) : null
    if (s !== under) over(s)
  }
  addEventListener('pointermove', e => { mouse = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null }, true)
  document.documentElement.addEventListener('pointerleave', () => { mouse = null })
  document.addEventListener('close', rest, true) // a dialog
  const spread = () => { const [a, b] = [...down.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }

  canvas.addEventListener('pointerdown', e => {
    if (e.button) return
    if (intro) return stage.skip() // and this press does nothing else
    const stopped = !!sweep // this press only ends the look round
    stand(slid)
    const touched = e.pointerType !== 'mouse'
    canvas.setPointerCapture(e.pointerId)
    // The view starts to lean the moment the mouse moves, so a quick click means what the mouse was moved to.
    const quick = !touched && aimed && aimed.x === e.clientX && aimed.y === e.clientY && performance.now() - aimed.t < QUICK ? aimed.on : null
    down.set(e.pointerId, { on: held || stopped ? null : quick ?? find(e), x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, far: stopped, vx: 0, vy: 0, t: e.timeStamp, t0: e.timeStamp, slid })
    if (!held) { if (touched) over(down.get(e.pointerId)!.on); return }
    inspect.stop()
    if (down.size === 2) { pinch = spread(); down.forEach(p => { p.far = true }) }
  })
  canvas.addEventListener('pointermove', e => {
    const p = down.get(e.pointerId), dx = p ? e.clientX - p.x : 0, dy = p ? e.clientY - p.y : 0
    if (p) {
      const dt = Math.max(1, e.timeStamp - p.t) / 1000
      p.far ||= Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > DRAG
      Object.assign(p, { x: e.clientX, y: e.clientY, t: e.timeStamp, vx: MathUtils.lerp(p.vx, dx * TURN / dt, .5), vy: MathUtils.lerp(p.vy, dy * TURN / dt, .5) })
    }
    if (held) {
      if (down.size === 2) { const now = spread(); inspect.zoomBy(now / (pinch || now)); pinch = now } else if (p?.far) { inspect.rotate(dx * TURN, dy * TURN); shake((Math.abs(dx) + Math.abs(dy)) * TURN) }
      if (p) dirty = true
      return
    }
    // A drag moves along the room, or leans where it can't. While it moves nothing is looked up, so it stays smooth.
    if (p?.far && drag(dx)) { over(null); return }
    if (e.pointerType === 'mouse') {
      wantYaw = -(e.clientX / innerWidth * 2 - 1) * LEAN.mouse; wantPitch = -(e.clientY / innerHeight * 2 - 1) * LEAN.pitch
      if (!p?.far) { const on = find(e); aimed = { on, x: e.clientX, y: e.clientY, t: performance.now() }; over(on) }
    } else if (p) {
      if (p.far) wantYaw = clamp((e.clientX - p.x0) * LEAN.finger, -LEAN.mouse, LEAN.mouse)
      over(find(e))
    }
  })
  /** The resting place a finger means when it lets go: the next one after a quick swipe or a quarter of the way there, else the nearest. */
  const rest0 = (p: Press, now: number) => {
    const run = p.far && now - p.t < 60 ? -p.vx / TURN * FLING / innerWidth * (framing().drag ?? 1) : 0, to = wantSlid + run
    return to - p.slid > .25 ? Math.floor(p.slid + .1) + 1 : p.slid - to > .25 ? Math.ceil(p.slid - .1) - 1 : Math.round(to)
  }
  /** A click on something that never lights up. */
  function secret(x: number, y: number) { aim(); const s = pick(view!.scene, camera, view!.secrets, x, y, W, H, false); if (s) { sound.play(USELESS[s.id] ?? ''); hud.say(s.line) } }
  const up = (e: PointerEvent) => {
    const p = down.get(e.pointerId)
    down.delete(e.pointerId); p && !down.size && !held && slideTo(rest0(p, e.timeStamp))
    if (held) {
      if (!p || down.size) return
      // Coast only if it was still moving when let go. Two quick taps turn it back to the front.
      if (!p.far && e.type === 'pointerup' && held.id.startsWith('figurine')) {
        const on = inspect.hit(p.x0, p.y0, W, H, e.pointerType !== 'mouse')
        if (!portrait() && !on) return stage.putBack() // a press on the empty room
        if (portrait()) { if (on && e.timeStamp - p.t0 < TAP) hud.tapped(); return }
      }
      if (p.far) { tapAt = 0; if (e.timeStamp - p.t < 60) inspect.coast(p.vx, p.vy) } else if (e.timeStamp - tapAt < 320) { tapAt = 0; stage.resetTurn() } else tapAt = e.timeStamp
      return
    }
    // The view leans between press and release, so what counts is where the press began.
    const s = p?.on && !p.far && e.type === 'pointerup' && spots().includes(p.on) ? p.on : null
    if (e.pointerType !== 'mouse') { over(null); wantYaw = 0 }
    if (!s) { if (p && !p.far && !p.on && e.type === 'pointerup' && still()) secret(p.x0, p.y0); return }
    if (s.href && (e.ctrlKey || e.metaKey)) window.open(s.href, '_blank', 'noopener'); else stage.activate(s.id)
  }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !down.size && !held) over(null) })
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

  /** After a while without input the things that matter light up one after another, and stay lit. Anything the visitor does fades them out together. */
  function hints(now: number, dt: number) {
    if (posed) return
    const idle = !opts.still && !!view && still() && !held && !down.size && !document.hidden && !document.querySelector('dialog[open]')
    if (!idle) { hint = null; input = Math.max(input, now) }
    else if (!hint && now - input >= HINT.after * 1000) { const all = spots().filter(s => seen(s) > .15).sort((a, b) => middle(a) - middle(b)); if (all.length > 1) hint = { spots: all, start: now }; else input = now }
    const due = new Set(hint?.spots.filter((_, i) => calm || now - hint!.start >= i * HINT.between * 1000))
    for (const s of new Set([...glow.keys(), ...due])) {
      const on = due.has(s) || s === lit, was = glow.get(s) ?? 0, level = s === lit ? 1 : clamp(calm ? Number(on) : was + (on ? dt / HINT.come : -dt / HINT.go), 0, 1)
      if (level === was) continue
      if (level) glow.set(s, level); else glow.delete(s)
      dirty = true
    }
  }
  for (const e of ['pointermove', 'pointerdown', 'pointerup', 'wheel', 'keydown'] as const) addEventListener(e, ev => {
    // Browsers also send a move when only the page under the mouse has changed.
    if (e === 'pointermove') { const { clientX, clientY } = ev as PointerEvent, at = `${clientX} ${clientY}`; if (at === aside) return; aside = at }
    if (e === 'keydown' && sweep) stand(start(framing()))
    input = performance.now(); hint = null
  }, { capture: true, passive: true })

  function tick(now: number) {
    const dt = Math.min(.1, (now - last) / 1000); last = now
    if (intro?.time) {
      const t = (now - intro.start) / 1000 / intro.time
      if (t >= 1) { arrive(); lookRound(); sound.play('shut') } else introAt(Math.max(0, t))
    } else if (sweep) {
      const t = (now - sweep) / 1000, end = framing().rests!.length - 1, desk = start(framing())
      slid = wantSlid = lerp(end * MathUtils.smootherstep(t, 0, SWEEP.out), desk, MathUtils.smootherstep(t, SWEEP.out, SWEEP.out + SWEEP.home))
      pose = goal(); dirty = true
      if (t >= SWEEP.out + SWEEP.home) stand(desk)
    } else if (glide < 1 && from) {
      glide = Math.min(1, glide + dt / GLIDE.time)
      pose = glided(from, glide); dirty = true
      if (glide === 1) settle()
    }
    if (rattle) {
      const t = (now - rattle) / 1000 / RATTLE, k = t < 1 ? Math.sin(t * Math.PI * 7) * (1 - t) : 0
      hinge(.5 * k, 16 * Math.abs(k))
      if (t >= 1) rattle = 0
    }
    const sway = !calm && !inspect.active && (Math.abs(wantYaw - yaw) + Math.abs(wantPitch - pitch) > .01 || Math.abs(wantSlid - slid) > .0005)
    if (sway) {
      const k = 1 - Math.exp(-LEAN.ease * dt)
      yaw += (wantYaw - yaw) * k; pitch += (wantPitch - pitch) * k; slid += (wantSlid - slid) * (1 - Math.exp((down.size ? -30 : -9) * dt))
      if (still()) pose = goal()
      dirty = true
      if (view?.id === 'pc') hud.moved() // its page lies on the glass
    }
    // The rest of the page follows once the view stands still. What lies under a resting mouse is looked up now and then.
    if (sway ? !down.size && now - lookAt > LOOK : swaying) { lookAt = now; rest() }
    if (swaying && !sway && !down.size) hud.moved()
    swaying = sway || (swaying && !!down.size) // a slow finger lets the room catch up; the buttons still wait until it lifts
    if (inspect.tick(dt)) dirty = true
    if (leaf.tick(dt)) dirty = true
    if (view?.id === 'noticeboard' || held) { if (dark) lamp(false); lampAt = now } // the light comes on and stays on for someone who reads
    if (!opts.still && view?.off && still() && !dark && now - lampAt > LAMP * 1000) { lamp(true); sound.play('timer') }
    hints(now, dt); listen(); alive(now)
    if (dirty) draw()
  }
  // ---------- sound ----------
  // Any press or key starts it, but not one on its own switch, or there would be a blip before silence. A finger only counts for the browser when it lifts.
  for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, ev => { if (!(ev.target as Element).closest?.('.sound')) sound.press() }, true)
  addEventListener('keydown', e => { if (view?.id === 'pc' && !e.repeat) sound.play('key') })
  /** The music swells as the door opens, and nothing of the room is heard in the stairwell, which has no TV. The TV's sound follows the glide to it and from it. */
  let sat = 0, satFrom = 0, satIn: StageView | null = null, sill = 0, sillFrom = 0 // `sill` is the same for the window
  function listen() {
    ;(intro ? home : view)?.tv?.connect(sound)
    if (view !== satIn) { satIn = view; satFrom = sat; sillFrom = sill }
    sat = lerp(satFrom, Number(view?.id === 'tv'), glide)
    sill = lerp(sillFrom, Number(view?.id === 'window'), glide)
    if (glide === 1) { satFrom = sat; sillFrom = sill }
    sound.place([camera.position.x, camera.position.y, camera.position.z], MathUtils.radToDeg(camera.rotation.y), intro ? ease(intro.t, .07, .36) : Number(!!view?.tv), sat, sill)
    sound.duck(!!held || !!close)
  }
  addEventListener('resize', resize)
  renderer.setAnimationLoop(tick)
  resize()

  return Object.assign(stage, {
    assets, calm, screen, leaf, sound,
    activity: hud.activity,
    /** The room is in, so the handle works. Drawn once out of sight, so the door doesn't stutter. */
    ready(hub: StageView) {
      hub.own(); home = hub
      const at = (name: string) => { const o = hub.scene.getObjectByName(name); return o ? new Box3().setFromObject(o).getCenter(new Vector3()).toArray() : undefined }
      sound.ready({ hum: at('strip'), fan: at('prop:pc'), radiator: at('prop:radiator') })
      if (view?.id !== 'door' || !still()) return
      const was = pose
      pose = goal(hub.camera); aim(); pipe.room(hub.scene, camera, 0, 1); pose = was; draw()
    },
    /** The light has changed. A stairwell in the dark stays dark. */
    relight() { if (dark && view?.off) view.lights(view.off); dirty = true },
    /** For pictures: resolves when the TV shows its still frame, if it is in the picture. */
    async still() { alive(performance.now()); const v = intro ? home! : view; if (v?.tv && frustum.intersectsBox(v.tv.box) && !held) await v.tv.settled(); draw() },
    /** For the URL hook: lift and wait for the sharp print. */
    async hold(id: string, x: number, y: number) { const s = spot(id); if (s?.does !== 'hold') return; await lift(s); inspect.rotate(x, 0); inspect.rotate(0, y); draw() },
    /** For pictures and the edge check: an exact lean in degrees, a resting place, everything lit, or one moment of the intro or of the way here from `hub`, 0 to 1. */
    look({ yaw: y = 0, pitch: p = 0, slide = view ? start(framing()) : 0, intro: t = -1, glide: g = -1, all = false, fresh = false }: { yaw?: number; pitch?: number; slide?: number; intro?: number; glide?: number; all?: boolean; /** The pixel grid as after loading, so two pictures can be compared. */ fresh?: boolean }) {
      if (fresh) pipe.cut()
      yaw = wantYaw = y; pitch = wantPitch = p
      if (slideTo(slide)) { slid = wantSlid; pose = goal() }
      if (t >= 0) { if (!intro) startIntro(0); introAt(t) }
      glow.clear(); posed = all; if (all) for (const s of spots().filter(glows)) glow.set(s, 1); else if (lit && glows(lit)) glow.set(lit, 1)
      if (g >= 0) pose = glided(goal(home!.camera), g)
      draw()
    },
    /** For tests: what lies under a point, how a thing lies in the picture, and the colours of the highlights. */
    under: (x: number, y: number) => { aim(); return names(view!.scene, camera, x, y, W, H) },
    holding: () => inspect.box(W, H),
    there: (name: string) => !!view?.scene.getObjectByName(name)?.visible,
    carry(way: number) { inspect.at(way); draw() },
    outline: (name: string) => { const o = view?.scene.getObjectByName(name); aim(); return o ? bounds(o, camera, W, H) : null },
    colours: () => Object.fromEntries((view?.spots ?? []).map(s => [s.id, s.colour])),
    state: () => ({ view: view?.id ?? null, lit: lit?.id ?? null, glow: Object.fromEntries([...glow].map(([s, l]) => [s.id, l])), held: held?.id ?? null, close: !!close, angle: inspect.angle, dark, moving: !still(), intro: !!intro, home: !!home, slid, sweep: !!sweep, shift: pipe.shift(), pos: camera.position.toArray(), yaw: MathUtils.radToDeg(camera.rotation.y), fov: camera.fov, tv: (view?.tv ?? home?.tv)?.state() ?? null, at: close?.id ?? null }),
  })
}
declare global { interface Window { __READY?: boolean; __STATS?: { triangles: number; calls: number }; __STAGE?: ReturnType<typeof createStage> } }
