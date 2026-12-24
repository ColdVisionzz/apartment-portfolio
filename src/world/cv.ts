import { Float32BufferAttribute, Group, Mesh, PlaneGeometry, type Object3D } from 'three'
import type { Assets } from '../engine/assets'

const W = .21, H = .297, ROWS = 24, ACROSS = 6, THIRD = ROWS / 3, rad = Math.PI / 180
/** Degrees each third of the page leans back in the hand, from the top. */
const OPEN = [9, -8, 7]
/** The folded packet as it is modelled in `assets-src/blender/scripts/door.py`: its width, and how far it reaches into the slot and out of it. */
const PACKET = { w: .19, in: .035, out: .15, yaw: 7 * rad, roll: 2 * rad }

/** Where each row of points lies in the hand. The top edge is the highest. */
const open = (() => {
  let y = H / 2, z = 0
  return Array.from({ length: ROWS + 1 }, (_, i) => {
    if (i) { const a = OPEN[Math.floor((i - 1) / THIRD)] * rad; y -= Math.cos(a) * H / ROWS; z += Math.sin(a) * H / ROWS }
    return [y, z]
  })
})()
/** A point on the packet: `u` across it, 0 to 1, and `k` steps of `THIRD` out from its inner end. The same curve as `spine` in door.py, with y and z as in three. */
function packed(u: number, k: number) {
  const step = (PACKET.in + PACKET.out) / THIRD
  let out = -PACKET.in, y = .0118
  for (let i = 0; i < k; i++) {
    const l = out + step / 2, t = Math.max(0, l - .03) / (PACKET.out - .03), a = (9 + 3 * u + 3 * t - 14 * t ** 3 * u ** 1.5 - 34 * t ** 4 * u ** 8) * rad
    out += Math.cos(a) * step; y -= Math.sin(a) * step
  }
  const x = (u - .5) * PACKET.w
  return [x * Math.cos(PACKET.roll) - out * Math.sin(PACKET.yaw) + .009, y + x * Math.sin(PACKET.roll), out - x * Math.sin(PACKET.yaw) * Math.min(1, Math.max(0, out) / .05)]
}
/** The printed page that comes out of the slot when the folded paper is picked up. It is never in the stairwell itself, only in the hand. It starts as the packet, point for point, and unfolds on the way. */
export function cvPage(a: Assets, packet: Object3D) {
  const side = (front: boolean) => {
    const g = new PlaneGeometry(W, H, ACROSS, ROWS), n = g.attributes.position.count, uv = g.attributes.uv
    const lay = (at: (u: number, row: number) => number[]) => {
      const p = new Float32Array(n * 3)
      for (let k = 0; k < n; k++) { const u = (k % (ACROSS + 1)) / ACROSS; p.set(at(front ? u : 1 - u, Math.floor(k / (ACROSS + 1))), k * 3) }
      return new Float32BufferAttribute(p, 3)
    }
    for (let k = 0; k < n; k++) uv.setY(k, 1 - uv.getY(k))
    g.setAttribute('position', lay((u, row) => [(u - .5) * W, open[row][0], open[row][1] + .02 * (u - .5) ** 2]))
    g.computeVertexNormals()
    // The top third lies on top, face up, its top towards the door. The others are folded in under it.
    g.morphAttributes.position = [lay((u, row) => { const third = Math.min(2, Math.floor(row / THIRD)), k = row - third * THIRD, [x, y, z] = packed(u, third === 1 ? THIRD - k : k); return [x, y + .0004 - .0005 * row / THIRD, z] })]
    return new Mesh(g, a.material(front ? 'print_cv_page' : 'print_cv_back', false))
  }
  const page = new Group().add(side(true), side(false))
  page.matrixWorld.copy(packet.matrixWorld)
  return page
}
