import { BufferAttribute, Mesh, SphereGeometry, type Material } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { panel } from './build'

/** Metres, as on its print, `assets-src/print/flyer_cv.html`: the paper, and the strips to tear off below it. */
const W = .42, H = .41, STRIP = .088, N = 7, SHEET = .512
/** Two strips are gone. Of those only a torn edge is left, so many metres of it. */
const TORN: Record<number, [left: number, right: number]> = { 2: [.006, .014], 5: [.012, .004] }
const PIN = { x: .012, y: .016, r: .0105 }

/** The flyer a neighbour put up: one sheet on one pin, so it hangs crooked and its lower corners stand out from the wall. The origin is the pin. */
export function flyer(mat: Material) {
  const w = W / N
  const parts = [panel(W, H, mat, () => 1, true, .05).geometry.translate(0, -H / 2, 0), ...Array.from({ length: N }, (_, i) => {
    const torn = TORN[i], h = torn ? .02 : STRIP, g = panel(w - (torn ? 0 : .003), h, mat, () => 1, true, .03).geometry.translate(0, -h / 2, 0), p = g.attributes.position
    for (let k = 0; k < p.count; k++) {
      const down = -p.getY(k) / h, right = p.getX(k) / w + .5
      if (torn) p.setY(k, -down * (torn[0] + (torn[1] - torn[0]) * right)) // askew
      else { p.setX(k, p.getX(k) + down * .006 * ((i * 5) % 3 - 1)); p.setZ(k, down ** 2 * [.004, .016, 0, .009, .002, 0, .02][i]) }
    }
    return g.translate((i + .5) * w - W / 2, -H, 0)
  })]
  for (const g of parts) {
    const p = g.attributes.position, uv = g.attributes.uv, col = g.attributes.color as BufferAttribute
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), y = -p.getY(k), low = Math.min(1, y / H), side = Math.abs(x) / (W / 2)
      uv.setXY(k, x / W + .5, y / SHEET)
      const lift = low ** 2 * side ** 3 * (x > 0 ? .03 : .016), bow = .006 * Math.sin(low * Math.PI)
      p.setZ(k, p.getZ(k) + lift + bow); const s = 1 - .1 * low * (1 - side) - (y > H ? .04 : 0); col.setXYZ(k, s, s, s)
    }
    g.translate(-PIN.x, PIN.y, 0)
  }
  const pin = new SphereGeometry(PIN.r, 8, 5).scale(1, 1, .8).translate(0, 0, .006), n = pin.attributes.position.count, uv = pin.attributes.uv
  for (let k = 0; k < n; k++) uv.setXY(k, .5, .506 / SHEET)
  pin.setAttribute('color', new BufferAttribute(new Float32Array(n * 3).fill(1), 3))
  const all = mergeGeometries([...parts, pin]); all.computeVertexNormals()
  const m = new Mesh(all, mat); m.name = 'cv_flyer'
  return m
}
