import { Box3, Raycaster, Vector2, Vector3, type Object3D, type PerspectiveCamera, type Scene } from 'three'
import type { ScreenBox } from '../types'
import type { Spot } from '../views'

const FINGER = 22 // CSS px around a fingertip that still count
const FAVOUR: Record<string, number> = { cv: 10 } // small things that lie on bigger ones get this many px extra
const ray = new Raycaster(), at = new Vector2(), box = new Box3(), corner = new Vector3()

export const meshes = (scene: Scene, spot: Spot, names = spot.meshes) => names.map(n => scene.getObjectByName(n)).filter((o): o is Object3D => !!o)

/** Hotspot whose visible silhouette is at (x, y), in CSS px from the canvas corner. Nearer things hide it. */
export function pick(scene: Scene, camera: PerspectiveCamera, spots: Spot[], x: number, y: number, w: number, h: number, touch: boolean): Spot | null {
  const owner = new Map<Object3D, Spot>()
  for (const s of spots) for (const o of meshes(scene, s)) owner.set(o, s)
  const hit = (px: number, py: number): Spot | null => {
    ray.setFromCamera(at.set(px / w * 2 - 1, 1 - py / h * 2), camera) // includes the lens shift
    let o: Object3D | null = ray.intersectObjects(scene.children, true)[0]?.object ?? null
    while (o && !owner.has(o)) o = o.parent
    return o ? owner.get(o)! : null
  }
  const exact = hit(x, y)
  if (!touch) return exact
  let best = exact, score = exact ? -(FAVOUR[exact.id] ?? 0) : Infinity
  for (const r of [7, 14, FINGER]) for (let i = 0; i < 12; i++) {
    const s = hit(x + Math.cos(i / 6 * Math.PI) * r, y + Math.sin(i / 6 * Math.PI) * r), k = s ? r - (FAVOUR[s.id] ?? 0) : Infinity
    if (k < score) { best = s; score = k }
  }
  return best
}

/** Box around a hotspot in CSS px, from its real corners. */
export function screenBox(scene: Scene, camera: PerspectiveCamera, spot: Spot, w: number, h: number): ScreenBox | null {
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
