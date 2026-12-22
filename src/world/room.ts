import { BufferAttribute, Group, Mesh, Scene, type Material, type Object3D } from 'three'
import type { Assets } from '../engine/assets'
import { ROOM as s, type Placed } from '../render/style'
import { blob, block, decal, edge, panel } from './build'

const SIZE = { w: 4.6, d: 3.2, h: 2.5 }
const DESK = { x: 1.4, w: 1.4, d: .65, h: .73 }

/** The apartment room. Back wall at z = 0, x from -2.3 to 2.3, open towards +z. Desk corner only for now. */
export async function buildRoom(a: Assets): Promise<Scene> {
  const scene = new Scene(), { w, d, h } = SIZE, ao = s.ao
  const deskL = DESK.x - DESK.w / 2, deskR = DESK.x + DESK.w / 2
  // The wall under the desk top sits in its shade.
  const behindDesk = (x: number, y: number) => {
    const px = x - w / 2, up = h - y
    if (px < deskL - .1 || px > deskR + .1) return 1
    return up < DESK.h ? 1 - ao * .55 : edge(up - DESK.h, .16, ao * .55)
  }
  const wallShade = (len: number) => (x: number, y: number) =>
    edge(y, .5, ao) * edge(h - y, .4, ao) * edge(x, .45, ao * .8) * edge(len - x, .45, ao * .8)

  const back = (x: number, y: number) => wallShade(w)(x, y) * behindDesk(x, y)
  const wall = panel(w, h, a.material('wallpaper'), back, false, .1); wall.position.set(0, h / 2, 0)
  const wear = decal(panel(w, h, a.material('wear-room'), back, true, .1)); wear.position.set(0, h / 2, .003)
  // Side walls, floor and ceiling run 2 cm past the back wall, so no crack shows in the corners.
  const right = panel(d, h, a.material('wallpaper'), wallShade(d)); right.position.set(w / 2 - .001, h / 2, d / 2 - .02); right.rotation.y = -Math.PI / 2
  const left = panel(d, h, a.material('wallpaper'), wallShade(d)); left.position.set(-w / 2 + .001, h / 2, d / 2 - .02); left.rotation.y = Math.PI / 2
  const floor = panel(w + .02, d, a.material('lino'), (x, y) => edge(x, .4, ao) * edge(w - x, .4, ao) * edge(y, .4, ao)); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, d / 2 - .02)
  const ceil = panel(w + .02, d, a.material('ceiling'), (x, y) => edge(x, .4, ao) * edge(w - x, .4, ao) * edge(d - y, .4, ao)); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, h - .002, d / 2 - .02)
  const skirt = block(w, .06, .012, a.material('plastic')); skirt.position.z = .006
  scene.add(wall, wear, right, left, floor, ceil, skirt)

  const place = (o: Object3D, p: Placed, y: number) => {
    o.position.set(p.x, y, p.z); o.rotation.y = p.turn * Math.PI / 180; scene.add(o)
  }
  const shade = (p: Placed, bw: number, bd: number, y = DESK.h) => {
    const m = blob(bw, bd, s.shadow); m.position.set(p.x + .015, y + .002, p.z - .01); m.rotation.z = p.turn * Math.PI / 180; scene.add(m)
    return m
  }

  const [desk, box, mug, chair] = await Promise.all([
    a.model('desk', () => {
      const g = new Group(), top = block(DESK.w, .025, DESK.d, a.material('laminate')), rim = block(DESK.w, .025, .003, a.material('edging'))
      top.position.y = DESK.h - .025; rim.position.set(0, DESK.h - .025, DESK.d / 2 + .0015); g.add(top, rim)
      for (const x of [-.65, .65]) for (const z of [-.28, .28]) { const l = block(.03, DESK.h - .025, .03, a.material('steel')); l.position.set(x, 0, z); g.add(l) }
      return g
    }),
    a.model('cereal', () => block(.19, .3, .065, a.material('laminate'), 'front')),
    a.model('mug', () => block(.08, .095, .08, a.material('mug'), 'mug')),
    a.model('chair', () => {
      const g = new Group(), seat = block(.44, .02, .42, a.material('chair')), rest = block(.42, .38, .02, a.material('chair'))
      seat.position.y = .44; rest.position.set(0, .46, -.2); g.add(seat, rest)
      return g
    }),
  ])
  desk.position.set(DESK.x, 0, DESK.d / 2 + .01); scene.add(desk)
  const deskWear = decal(panel(DESK.w, DESK.d, a.material('wear-desk'), () => 1, true, .7))
  deskWear.rotation.x = -Math.PI / 2; deskWear.position.set(DESK.x, DESK.h + .001, DESK.d / 2 + .01); scene.add(deskWear)

  // The box throws a dull shadow away from the window, over the desk.
  const { box: b, mug: m, chair: c, monitor: mo } = s.dressing
  const far = blob(.34, .16, s.shadow * .8); far.position.set(b.x + .11, DESK.h + .0015, b.z - .03); far.userData.under = 'cereal'; scene.add(far)
  place(box, b, DESK.h); shade(b, .27, .15).userData.under = 'cereal'
  place(mug, m, DESK.h); shade(m, .14, .14)
  // Hands have rubbed the top of the shell pale.
  chair.traverse(o => {
    if (!(o instanceof Mesh) || (o.material as Material).name !== 'chair') return
    const p = o.geometry.attributes.position, old = o.geometry.attributes.color
    if (!old) return
    const col = new BufferAttribute(new Float32Array(p.count * 3), 3) // floats, because worn is brighter than 1
    for (let i = 0; i < p.count; i++) { const k = 1 + 2 * Math.min(1, Math.max(0, (p.getY(i) - .755) / .03)); col.setXYZ(i, old.getX(i) * k, old.getY(i) * k, old.getZ(i) * k) }
    o.geometry.setAttribute('color', col)
  })
  place(chair, c, 0); shade(c, .6, .6, 0)
  // TEMPORARY monitor, until the prop-maker's `pc` exists.
  const monitor = new Group(), beige = a.material('plastic')
  const bar = (w: number, h: number, dd: number, x: number, y: number, z: number, m = beige, dark = 1) => { const b = block(w, h, dd, m, '', dark); b.position.set(x, y, z); monitor.add(b) }
  bar(.36, .045, .12, 0, .315, .1); bar(.36, .07, .12, 0, .05, .1) // face, a frame around a recessed screen
  bar(.045, .195, .12, -.1575, .12, .1); bar(.045, .195, .12, .1575, .12, .1)
  bar(.27, .195, .01, 0, .12, .125, a.material('screen')); bar(.3, .25, .2, 0, .075, -.06, beige, .8); bar(.2, .05, .2, 0, 0, .02, beige, .65)
  place(monitor, mo, DESK.h); shade(mo, .44, .46)
  return scene
}
