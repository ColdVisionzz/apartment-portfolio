import { BufferAttribute, Mesh, SphereGeometry, type Material } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { panel } from './build'

/** Metres. As wide for its height as the picture, 1200 x 1180. */
const W = .433, H = W * 1180 / 1200
/** Where the pin sits from the paper's middle, metres, and its head. It is as red as the ring round "CV", at this place on the picture. */
const PIN = { x: .012, y: H / 2 - .02, r: .0095, uv: [830 / 1200, 873 / 1180] }

/** The advertisement for the CV, torn out of a newspaper: thin paper on one pin, so its lower corners stand out from the wall. The torn edge is in the picture's own transparency. The origin is the middle. */
export function ad(mat: Material) {
  const sheet = panel(W, H, mat, () => 1, true, .05).geometry, p = sheet.attributes.position, col = sheet.attributes.color as BufferAttribute
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k) / (W / 2), low = .5 - p.getY(k) / H
    p.setZ(k, low ** 2 * Math.abs(x) ** 3 * (x > 0 ? .018 : .026) + .004 * Math.sin(low * Math.PI))
    const s = 1 - .05 * low * (1 - Math.abs(x)); col.setXYZ(k, s, s, s)
  }
  const pin = new SphereGeometry(PIN.r, 8, 5).scale(1, 1, .8).translate(PIN.x, PIN.y, .006), n = pin.attributes.position.count, uv = pin.attributes.uv
  for (let k = 0; k < n; k++) uv.setXY(k, PIN.uv[0], PIN.uv[1])
  pin.setAttribute('color', new BufferAttribute(new Float32Array(n * 3).fill(1), 3))
  const all = mergeGeometries([sheet, pin]); all.computeVertexNormals()
  const m = new Mesh(all, mat); m.name = 'cv_ad'
  return m
}
