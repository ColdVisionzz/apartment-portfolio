import { Float32BufferAttribute, Group, Matrix4, Mesh, PlaneGeometry, Vector3, type Object3D } from 'three'
import type { Assets } from '../engine/assets'

const W = .21, H = .297, ROWS = 24, ACROSS = 6, rad = Math.PI / 180
/** Degrees each third of the page leans back, from the top: as it lies in the hand, and folded to go through the slot, with its top third in front. */
const OPEN = [9, -8, 7], SHUT = [0, 177, 3]

/** Where each row of points lies when the three thirds lean like that. The top edge stays where it is. */
function rows(lean: number[]) {
  let y = H / 2, z = 0
  return Array.from({ length: ROWS + 1 }, (_, i) => {
    if (i) { const a = lean[Math.floor((i - 1) / (ROWS / 3))] * rad; y -= Math.cos(a) * H / ROWS; z += Math.sin(a) * H / ROWS }
    return [y, z]
  })
}
/** The printed page that comes out of the slot when the folded paper is picked up. It is never in the stairwell itself, only in the hand, and unfolds on the way there. */
export function cvPage(a: Assets, packet: Object3D) {
  const side = (front: boolean) => {
    const g = new PlaneGeometry(W, H, ACROSS, ROWS), n = g.attributes.position.count, uv = g.attributes.uv
    const lay = (lean: number[], bow: number) => {
      const r = rows(lean), p = new Float32Array(n * 3)
      for (let k = 0; k < n; k++) {
        const x = (k % (ACROSS + 1)) / ACROSS - .5, [y, z] = r[Math.floor(k / (ACROSS + 1))]
        p.set([(front ? x : -x) * W, y, z + bow * x * x], k * 3)
      }
      return new Float32BufferAttribute(p, 3)
    }
    for (let k = 0; k < n; k++) uv.setY(k, 1 - uv.getY(k))
    g.setAttribute('position', lay(OPEN, .02)); g.morphAttributes.position = [lay(SHUT, 0)]; g.computeVertexNormals()
    return new Mesh(g, a.material(front ? 'print_cv_page' : 'print_cv_back', false))
  }
  const page = new Group().add(side(true), side(false))
  // Its folded top third starts where the packet lies: face up, its top towards the door.
  const local = new Matrix4().makeRotationX(-78 * rad), at = new Vector3(0, H / 3, 0).applyMatrix4(local), centre = new Vector3()
  const box = (packet as Mesh).geometry; box.computeBoundingBox(); box.boundingBox!.getCenter(centre)
  local.setPosition(centre.applyMatrix4(packet.matrixWorld).sub(at))
  page.matrixWorld.copy(local)
  return page
}
