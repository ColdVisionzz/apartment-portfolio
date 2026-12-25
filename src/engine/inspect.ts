import { AmbientLight, Box3, Color, DirectionalLight, Group, MathUtils, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Quaternion, Raycaster, Scene, Vector2, Vector3, type BufferAttribute, type Light, type Material, type Object3D } from 'three'
import { HELD, LOW, OUT, SLIDE } from '../render/style'
import type { Assets } from './assets'
import { bounds } from './pick'

const { lerp } = MathUtils, smooth = (t: number) => t * t * (3 - 2 * t)
const FINGER = 22, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), rad = Math.PI / 180

/** Holding an object. Drawn in the room's own pixels, on top of the dimmed room. Shared by everything that can be held.
 *  `beside`: its text stands to the right of it, so it has the left half to itself. */
export function createInspect(assets: Assets, calm: boolean, beside: () => boolean) {
  const scene = new Scene(), camera = new PerspectiveCamera(HELD.fov, 1, .02, 20)
  /** The hand's light, in the order of the room's: from everywhere, from one side, and the lamp in the ceiling, which doesn't reach. */
  const HAND = ([[HELD.ambient, 0, 0, 1], [HELD.key, -.5, .8, 1.5], [0, 0, 1, 0]] as const).map(([power, ...from]) => ({ color: new Color('#fffaf0'), power: power * Math.PI, from: new Vector3(...from).normalize() }))
  const lights = [new AmbientLight(), new DirectionalLight(), new DirectionalLight()], tone = new Color()
  scene.add(...lights)

  let source: Object3D | null = null, disc: Object3D | undefined, folds: Mesh[] = [], pivot: Object3D | null = null
  let lift = 0, goal = 0, zoom = 1, reset = false, done: (() => void) | null = null
  const turn = new Quaternion(), speed = { x: 0, y: 0 }, size = new Vector3(), centre = new Vector3(), points: Vector3[] = [], p = new Vector3(), ray = new Raycaster()

  /** From where: the thing itself and the camera of the room. `size` is how much larger it stands there than it is held. */
  let from: { object: Object3D; main: PerspectiveCamera; lights: Light[] } | null = null
  const start = { pos: new Vector3(), q: new Quaternion(), size: new Vector3() }, m = new Matrix4(), way = new Vector3(), hand = new Vector3(), ONE = new Vector3(1, 1, 1)
  /** What hides it while it is still inside something, drawn without colour. */
  let mouth: [Object3D, Object3D][] = []
  const unseen = new MeshBasicMaterial({ colorWrite: false })
  /** How far it is on the way to the hand. The CV slides out of the slot first, and is already moving when the hand takes it. */
  const reached = () => smooth(folds.length ? Math.max(0, lift - OUT) / (1 - OUT) : lift)

  const rotate = (dx: number, dy: number) => {
    // About the screen's own axes, applied last: no poles, no stops.
    turn.premultiply(new Quaternion().setFromAxisAngle(Y, dx * rad)).premultiply(new Quaternion().setFromAxisAngle(X, dy * rad)).normalize()
  }
  const place = () => {
    if (!pivot || !from) return
    const { fill, rise } = innerWidth > innerHeight && innerHeight <= LOW ? HELD.low : HELD
    const t = reached(), half = Math.tan(HELD.fov / 2 * rad)
    const room = camera.aspect * (beside() ? .5 : 1), far = Math.max(size.y / fill, size.x / HELD.fillWidth / room) / 2 / half + size.z / 2
    let away = far / zoom
    // However it is turned and however close it comes, no corner of it reaches the text.
    if (beside()) for (const q of points) { p.copy(q).applyQuaternion(turn); away = Math.max(away, Math.abs(p.x) / (half * room * HELD.beside) + p.z) }
    // A page is tall for its lens: turned, a corner comes near and would leave the picture.
    if (folds.length) for (const q of points) { p.copy(q).applyQuaternion(turn); away = Math.max(away, (Math.abs(p.y) / (half * .93) + p.z) / zoom) }
    // Exactly where it is in the room, as the room's camera sees it.
    m.multiplyMatrices(from.main.matrixWorldInverse, from.object.matrixWorld).decompose(start.pos, start.q, start.size)
    start.size.divide(from.object.scale); start.pos.copy(centre).divide(from.object.scale).applyMatrix4(m)
    if (folds.length) { const s = lift / OUT; start.pos.addScaledVector(way.set(0, -.17, 1).transformDirection(m), SLIDE.far * (s < 1 ? s * s : 1 + (1 - Math.exp(6 - 6 * s)) / 3)) }
    for (const [o, copy] of mouth) { copy.visible = lift < OUT; copy.matrix.multiplyMatrices(from.main.matrixWorldInverse, o.matrixWorld) }
    pivot.scale.lerpVectors(start.size, ONE, t)
    pivot.position.lerpVectors(start.pos, hand.set(0, rise * 2 * half * away, -away), t)
    pivot.quaternion.slerpQuaternions(start.q, turn, t)
    for (const m of folds) m.morphTargetInfluences![0] = 1 - t
  }

  const drop = () => {
    if (pivot) scene.remove(pivot)
    for (const [, copy] of mouth) scene.remove(copy)
    mouth = []; from = null
    if (source) source.visible = true
    const own = source?.getObjectByName('disc'); if (own && disc) own.rotation.z = disc.rotation.z // it stopped where it was
    disc = undefined; pivot = source = null; lift = goal = 0
    done?.(); done = null
  }

  return {
    /** Back in its place at once. */
    drop,
    get active() { return !!pivot },
    /** 0 in its place, 1 in the hand. */
    get lifted() { return reached() },
    /** The same, in time instead of place. */
    get way() { return lift },
    /** For tests: stops it at one moment of the way. */
    at(way: number) { lift = goal = Math.max(way, 1e-6) },
    /** `stands` is what is seen where it came from, when that is something else: the CV is folded in its slot. */
    async lift(object: Object3D, main: PerspectiveCamera, stands = object) {
      source = stands
      const copy = object.clone(), box = new Box3()
      disc = copy.getObjectByName('disc')
      copy.position.set(0, 0, 0); copy.rotation.set(0, 0, 0)
      const ready: Promise<void>[] = []
      copy.traverse(o => { if (!(o instanceof Mesh)) return; const swap = (m: Material) => { const s = assets.held(m); ready.push(s.ready); return s.material }; o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material) })
      folds = []; copy.traverse(o => { if (o instanceof Mesh && o.morphTargetInfluences?.length) folds.push(o) })
      // Three counts a folded shape in with the open one, so an unfolding page is measured by its own points.
      if (folds.length) { box.makeEmpty(); for (const f of folds) box.union(new Box3().setFromBufferAttribute(f.geometry.attributes.position as BufferAttribute)) } else box.setFromObject(copy)
      box.getCenter(centre); box.getSize(size); copy.position.sub(centre)
      pivot = new Group().add(copy); scene.add(pivot)
      points.length = 0
      const seen = new Set<string>()
      copy.updateMatrixWorld()
      copy.traverse(o => { const at = o instanceof Mesh && o.geometry.attributes.position; if (at) for (let i = 0; i < at.count; i++) { const v = new Vector3().fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld), id = v.toArray().map(n => n.toFixed(3)).join(); if (!seen.has(id)) { seen.add(id); points.push(v) } } })

      let root = stands; while (root.parent) root = root.parent
      from = { object, main, lights: root.children.filter((o): o is Light => 'isLight' in o) }
      mouth = ((stands.userData.mouth ?? []) as Object3D[]).map(o => { const c = o.clone(false) as Mesh; c.material = unseen; c.matrixAutoUpdate = false; c.renderOrder = -1; scene.add(c); return [o, c] })
      turn.identity(); speed.x = speed.y = 0; zoom = 1; goal = 1; lift = calm ? 1 : 0; reset = false
      stands.visible = false
      await Promise.all(ready)
    },
    rotate,
    /** Lets go with this much speed, in degrees per second. */
    coast(vx: number, vy: number) { if (!calm) { speed.x = vx; speed.y = vy } },
    stop() { speed.x = speed.y = 0; reset = false },
    reset() { speed.x = speed.y = 0; if (calm) { turn.identity(); zoom = 1 } else reset = true },
    zoomBy(f: number) { zoom = Math.min(HELD.zoom[1], Math.max(HELD.zoom[0], zoom * f)) },
    putBack() { goal = 0; speed.x = speed.y = 0; if (calm) lift = 0; return new Promise<void>(r => { done = r }) },
    /** True while something still moves. */
    tick(dt: number) {
      if (!pivot) return false
      let busy = false
      const time = folds.length ? SLIDE.time : HELD.lift
      if (lift !== goal) { lift = goal > lift ? Math.min(1, lift + dt / time) : Math.max(0, lift - dt / time); busy = true }
      if (Math.hypot(speed.x, speed.y) > 2) { rotate(speed.x * dt, speed.y * dt); const k = Math.exp(-4.5 * dt); speed.x *= k; speed.y *= k; busy = true }
      if (disc && goal && !calm) { disc.rotation.z = (disc.rotation.z - HELD.spin * rad * dt) % (2 * Math.PI); busy = true }
      if (reset) { turn.slerp(new Quaternion(), 1 - Math.exp(-12 * dt)); zoom += (1 - zoom) * (1 - Math.exp(-12 * dt)); if (2 * Math.acos(Math.min(1, Math.abs(turn.w))) < .004) { turn.identity(); zoom = 1; reset = false } busy = true }
      if (goal === 0 && lift === 0) {
        drop(); busy = true
      }
      return busy
    },
    /** What to draw for this moment. */
    ready(aspect: number) {
      if (!pivot || !from) return null
      camera.aspect = aspect
      if (beside()) camera.setViewOffset(aspect, 1, aspect * .25, 0, aspect, 1); else camera.clearViewOffset() // to the middle of the left half
      camera.updateProjectionMatrix(); place()
      // It leaves the room through the room's own lens, with its shift, and ends in the hand's.
      const lens = camera.projectionMatrix.elements, room = from.main.projectionMatrix.elements, t = reached()
      const sees = (p: Vector3, e: number[]) => new Vector2(e[0] * p.x / -p.z - e[8], e[5] * p.y / -p.z - e[9]), a = sees(start.pos, room), b = sees(hand, lens)
      for (const i of [0, 5, 8, 9]) lens[i] = room[i] + (lens[i] - room[i]) * t
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
      // And straight across the screen. In a straight line through the room it would dip towards the floor on the way.
      const at = pivot.position
      at.x = (lerp(a.x, b.x, t) + lens[8]) * -at.z / lens[0]; at.y = (lerp(a.y, b.y, t) + lens[9]) * -at.z / lens[5]
      // The room's light where it stands, the hand's own light in the hand.
      const near = MathUtils.smoothstep(t, 0, .7), turned = new Quaternion().setFromRotationMatrix(from.main.matrixWorldInverse)
      for (const [i, l] of lights.entries()) {
        const there = from.lights[i], here = HAND[i]
        l.color.copy(there.color).multiplyScalar(there.intensity * (1 - near)).add(tone.copy(here.color).multiplyScalar(here.power * near)); l.intensity = 1
        if (i) l.position.copy(there.position).normalize().applyQuaternion(turned).lerp(here.from, near)
      }
      return { scene, camera, pixels: folds.length && t > .5 ? HELD.cv : HELD.pixels } // `folds`: the CV. It changes halfway, while it moves the most
    },
    /** Whether it lies at (x, y) in CSS px, or a fingertip beside it. */
    hit(x: number, y: number, w: number, h: number, touch: boolean) {
      if (!pivot) return false
      pivot.updateMatrixWorld(true)
      return [[0, 0], ...(touch ? Array.from({ length: 12 }, (_, i) => [Math.cos(i / 6 * Math.PI) * FINGER, Math.sin(i / 6 * Math.PI) * FINGER]) : [])].some(([dx, dy]) => {
        ray.setFromCamera(new Vector2((x + dx) / w * 2 - 1, 1 - (y + dy) / h * 2), camera)
        return ray.intersectObject(pivot!, true).length > 0
      })
    },
    /** For tests: how far the disc in it has turned, in degrees. */
    get spun() { return disc ? disc.rotation.z / rad : null },
    /** For tests: where it is on the screen. */
    box: (w: number, h: number) => { pivot?.updateMatrixWorld(true); return pivot && bounds(pivot, camera, w, h) },
    /** For tests: how far the object is turned from its front, in degrees. */
    get angle() { return 2 * Math.acos(Math.min(1, Math.abs(turn.w))) / rad },
  }
}
