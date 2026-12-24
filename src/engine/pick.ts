import { Box3, Matrix3, Raycaster, Vector2, Vector3, type Mesh, type Object3D, type PerspectiveCamera, type Scene } from 'three'
import type { ScreenBox } from '../types'

type Thing = { id: string; meshes: string[] }

const FINGER = 22 // CSS px around a fingertip that still count
const FAVOUR: Record<string, number> = { cv: 10 } // small things that lie on bigger ones get this many px extra
const ray = new Raycaster(), at = new Vector2(), box = new Box3(), corner = new Vector3()

export const meshes = (scene: Scene, spot: Thing, names = spot.meshes) => names.map(n => scene.getObjectByName(n)).filter((o): o is Object3D => !!o)

/** Names of the thing at (x, y) and of what it is part of, the smallest first. For tests. */
export function under(scene: Scene, camera: PerspectiveCamera, x: number, y: number, w: number, h: number) {
  ray.setFromCamera(at.set(x / w * 2 - 1, 1 - y / h * 2), camera)
  let o: Object3D | null = ray.intersectObjects(scene.children, true)[0]?.object ?? null
  if (!o) return null
  const all: string[] = []
  for (; o && o !== scene; o = o.parent) all.push(o.name)
  return all
}
/** Where a thing's own corners lie on the screen, in CSS px, tighter than `screenBox`. For tests. */
export function bounds(o: Object3D, camera: PerspectiveCamera, w: number, h: number): ScreenBox {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  o.traverse(m => {
    const p = (m as Mesh).geometry?.attributes.position
    for (let i = 0; i < (p?.count ?? 0); i++) { (m as Mesh).getVertexPosition(i, corner).applyMatrix4(m.matrixWorld).project(camera); const x = (corner.x + 1) / 2 * w, y = (1 - corner.y) / 2 * h; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  })
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }
}

/** Hotspot whose visible silhouette is at (x, y), in CSS px from the canvas corner. Nearer things hide it. */
export function pick<T extends Thing>(scene: Scene, camera: PerspectiveCamera, spots: T[], x: number, y: number, w: number, h: number, touch: boolean): T | null {
  const owner = new Map<Object3D, T>()
  for (const s of spots) for (const o of meshes(scene, s)) owner.set(o, s)
  // A ray through the whole room is slow, so none is sent where there is no box of anything.
  const boxes = spots.map(s => screenBox(scene, camera, s, w, h)).filter(b => !!b)
  const hit = (px: number, py: number): T | null => {
    if (!boxes.some(b => px >= b.x && px <= b.x + b.width && py >= b.y && py <= b.y + b.height)) return null
    ray.setFromCamera(at.set(px / w * 2 - 1, 1 - py / h * 2), camera) // includes the lens shift
    let o: Object3D | null = ray.intersectObjects(scene.children, true)[0]?.object ?? null
    while (o && !owner.has(o)) o = o.parent
    return o ? owner.get(o)! : null
  }
  const exact = hit(x, y)
  // A bigger fingertip only matters beside things, or near something small that is favoured.
  const small = spots.some(s => FAVOUR[s.id])
  if (!touch || (exact && !small)) return exact
  let best = exact, score = exact ? -(FAVOUR[exact.id] ?? 0) : Infinity
  for (const r of [7, 14, FINGER]) for (let i = 0; i < 12 && (small || !best || score === r); i++) {
    const s = hit(x + Math.cos(i / 6 * Math.PI) * r, y + Math.sin(i / 6 * Math.PI) * r), k = s ? r - (FAVOUR[s.id] ?? 0) : Infinity
    if (k < score) { best = s; score = k }
  }
  return best
}

/** Box around a hotspot in CSS px, from its real corners. */
export function screenBox(scene: Scene, camera: PerspectiveCamera, spot: Thing, w: number, h: number): ScreenBox | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const o of meshes(scene, spot)) {
    box.setFromObject(o)
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera)
      if (corner.z > 1) return null
      const x = (corner.x + 1) / 2 * w, y = (1 - corner.y) / 2 * h
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    }
  }
  return x1 < 0 || y1 < 0 || x0 > innerWidth || y0 > innerHeight ? null : { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }
}

/** The flat rectangle that lies best through a mesh with 0..1 UVs, v down, in the room. Bulging glass and round corners don't matter. */
export function flat(o: Mesh) {
  const p = o.geometry.attributes.position, uv = o.geometry.attributes.uv, sum = new Matrix3().set(0, 0, 0, 0, 0, 0, 0, 0, 0), by = [new Vector3(), new Vector3(), new Vector3()], q = new Vector3()
  for (let i = 0; i < p.count; i++) {
    const k = [1, uv.getX(i) - .5, uv.getY(i) - .5]
    q.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)
    k.forEach((a, r) => { by[r].addScaledVector(q, a); k.forEach((b, c) => { sum.elements[c * 3 + r] += a * b }) })
  }
  const m = sum.invert().elements, [at, right, down] = [0, 1, 2].map(r => new Vector3().addScaledVector(by[0], m[r]).addScaledVector(by[1], m[3 + r]).addScaledVector(by[2], m[6 + r]))
  return { at, right, down }
}

/** Its corners in CSS px, clockwise from top left. */
export function corners({ at, right, down }: ReturnType<typeof flat>, camera: PerspectiveCamera, w: number, h: number): [number, number][] | null {
  const all = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map(([u, v]) => at.clone().addScaledVector(right, u).addScaledVector(down, v).project(camera))
  return all.some(c => c.z > 1) ? null : all.map(c => [(c.x + 1) / 2 * w, (1 - c.y) / 2 * h])
}
