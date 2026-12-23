import { Box3, BufferAttribute, Group, Mesh, Scene, Vector3, type Material, type MeshLambertMaterial, type Object3D } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { SHELF } from '../content/jobs'
import type { Assets } from '../engine/assets'
import { LEAF, ROOM as s, TOYS, type Placed } from '../render/style'
import { blob, block, decal, dust, edge, join, panel, pool } from './build'
import { createOutside, type Live, type Outside } from './outside'
import type { Leaf } from './leaf'
import type { Screen } from './screen'
import { createTv, type Tv } from './tv'

/** Deep enough to reach the front door, so that `hub` can stand back far enough to see the TV. */
const SIZE = { w: 4.6, d: s.doorway + .02, h: 2.5 }
const STEP = 3.2 / 22 // floor grid. The approved cereal picture was made with it
const DESK = { x: 1.4, w: 1.4, d: .65, h: .73 }

export type Room = { scene: Scene; tv: Tv; outside: Outside; moving: Live[] }

/** The apartment room. Back wall at z = 0, x from -2.3 to 2.3, open towards +z, up to the front door. */
export async function buildRoom(a: Assets, host: HTMLElement, opts: { calm: boolean; still: boolean; screen: Screen; leaf: Leaf }): Promise<Room> {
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
  const side = (mat: string, far: (x: number) => number, unit = false) => panel(d, h, a.material(mat), (x, y) => edge(y, .5, ao) * edge(h - y, .4, ao) * edge(far(x), .45, ao * .8), unit)
  const right = side('wallpaper', x => x); right.position.set(w / 2 - .001, h / 2, d / 2 - .02); right.rotation.y = -Math.PI / 2
  const left = side('wallpaper', x => d - x); left.position.set(-w / 2 + .001, h / 2, d / 2 - .02); left.rotation.y = Math.PI / 2
  const floor = panel(w + .02, d, a.material('lino'), (x, y) => edge(x, .4, ao) * edge(w - x, .4, ao) * edge(y, .4, ao), false, STEP + 1e-9, .15); floor.name = 'floor'; floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, d / 2 - .02)
  const ceil = panel(w + .02, d, a.material('ceiling'), (x, y) => edge(x, .4, ao) * edge(w - x, .4, ao) * edge(d - y, .4, ao)); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, h - .002, d / 2 - .02)
  scene.add(join(new Group().add(wall, right, left)), wear, floor, ceil)
  // Stains cover each surface from edge to edge, left to right as the visitor sees it. For the floor the top edge is the back wall.
  { const m = decal(side('wear-left', x => d - x, true)); m.position.copy(left.position).setX(-w / 2 + .004); m.rotation.copy(left.rotation); scene.add(m) }
  { const m = decal(side('wear-right', x => x, true)); m.position.copy(right.position).setX(w / 2 - .004); m.rotation.copy(right.rotation); scene.add(m) }
  { const m = decal(panel(w, d, a.material('wear-floor'), () => 1, true, 9)); m.position.set(0, .001, d / 2 - .02); m.rotation.x = -Math.PI / 2; scene.add(m) }
  scene.add(new Mesh(mergeGeometries([[w, 0, .006, 0], [d, -w / 2 + .006, d / 2 - .02, 90], [d, w / 2 - .006, d / 2 - .02, 90]].map(([len, x, z, turn]) =>
    block(len, .06, .012, a.material('plastic')).geometry.rotateY(turn * Math.PI / 180).translate(x, 0, z))), a.material('plastic')))

  const place = (o: Object3D, p: Placed, y: number) => {
    o.position.set(p.x, y, p.z); o.rotation.y = p.turn * Math.PI / 180; scene.add(o)
  }
  const still: Mesh[] = [] // shadows of what is never picked up, joined into one below
  const shade = (p: Placed, bw: number, bd: number, y = DESK.h) => {
    const m = blob(bw, bd, s.shadow); m.position.set(p.x + .015, y + .002, p.z - .01); m.rotation.z = p.turn * Math.PI / 180; still.push(m)
    return m
  }

  const model = (name: string) => a.model(name, () => new Group())
  const [desk, box, mug, chair, pc, tv, stand, bookcase, frames, window, radiator, shelf, calendar, fittings, bookModel, bed, ...figurines] = await Promise.all([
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
    ...(['pc', 'tv', 'tv_stand', 'bookcase', 'frames', 'window', 'radiator', 'shelf', 'calendar', 'fittings', 'job_book', 'bed', 'figurine_1', 'figurine_2', 'figurine_3', 'figurine_4'] as const).map(model),
  ])
  desk.position.set(DESK.x, 0, DESK.d / 2 + .01); scene.add(desk)
  const deskWear = decal(panel(DESK.w, DESK.d, a.material('wear-desk'), () => 1, true, .7))
  deskWear.rotation.x = -Math.PI / 2; deskWear.position.set(DESK.x, DESK.h + .001, DESK.d / 2 + .01); scene.add(deskWear)

  // The box throws a dull shadow away from the window, over the desk.
  const { box: b, mug: m, chair: c, monitor: mo } = s.dressing
  const far = blob(.34, .16, s.shadow * .8); far.position.set(b.x + .11, DESK.h + .0015, b.z - .03); far.userData.under = 'cereal'; scene.add(far)
  join(box); join(pc, ['screen'])
  place(box, b, DESK.h); shade(b, .27, .15).userData.under = 'cereal'; scene.add(still.pop()!)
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
  place(chair, c, 0); shade(c, .7, .7, 0)
  for (const x of [-.2, .2]) for (const z of [-.25, .22]) shade({ x: c.x + x, z: c.z + z, turn: 0 }, .13, .13, 0)
  place(pc, mo, DESK.h); shade(mo, .44, .46)

  const { tv: t, bookcase: k, window: w0, shelf: sh, frames: f, calendar: cal } = s.dressing
  place(stand, t, 0); shade(t, .8, .62, 0); place(tv, t, .45)
  place(bookcase, k, 0); shade(k, .98, .5, 0)
  place(window, w0, 1.35); window.scale.x = .95 // a little narrow, so its edge stays out of the `cereal` picture
  const r = { x: -.64, z: .09, turn: 0 }; place(radiator, r, 0); shade(r, 1.5, .3, 0)
  place(shelf, sh, 1.45); place(frames, f, 1.55)
  // Hung a little closer side by side and further apart up and down than they were modelled, so two columns fill a phone.
  Object.entries(s.hang).forEach(([id, [x, y]]) => { const o = frames.getObjectByName(id); if (o) { o.position.x += x; o.position.y += y } })
  frames.updateWorldMatrix(true, true)
  const alone: Mesh[] = []
  for (let i = 1; i <= 9; i++) {
    const o = frames.getObjectByName(`frame_${i}`); if (!o) continue
    const size = new Box3().setFromObject(o), at = size.getCenter(new Vector3()), m = blob(size.max.z - size.min.z + .12, size.max.y - size.min.y + .12, s.shadow)
    m.position.set(-w / 2 + .0025, at.y - .02, at.z + .008); m.rotation.set(0, Math.PI / 2, 0); m.name = `under:${o.name}`; alone.push(m)
  }
  // All nine as one, and each by itself for when only one frame is there.
  const nine = pool(alone.map(m => { const c = m.clone(); c.geometry = m.geometry.clone(); return c })); nine.name = 'under:frames'; scene.add(nine)
  for (const m of alone) { m.visible = false; scene.add(m) }
  frames.traverse(o => { if (o instanceof Mesh && (o.material as Material).name === 'print_diplomas') (o.material as MeshLambertMaterial).color.setScalar(s.paper) })
  figurines.forEach(f => f.traverse(o => { if (o instanceof Mesh && ['gloss', 'print_logo'].includes((o.material as Material).name)) (o.material as MeshLambertMaterial).color.setScalar(s.toys) }))
  place(calendar, cal, 1.81); calendar.scale.setScalar(LEAF.scale); scene.add(fittings)
  // The nail borrowed its colour from the print of an older sheet. Now from the hole it goes through.
  calendar.traverse(o => { const uv = o instanceof Mesh && o.geometry.attributes.uv; if (uv) for (let i = 0; i < uv.count; i++) if (Math.abs(uv.getX(i) - .652) < .012 && Math.abs(uv.getY(i) - .364) < .004) uv.setXY(i, 264.5 / 512, 21.3 / 768) })
  const behind = blob(LEAF.w + .15, LEAF.h + .12, s.shadow); behind.name = 'under:calendar'; behind.position.set(cal.x + .02, 1.8, .0025); // any lower and it shows in the `cereal` picture
  behind.rotation.x = 0; scene.add(behind)
  opts.leaf.hang(calendar, a.material('print_calendar'), scene)
  place(bed, s.dressing.bed, 0); shade({ x: s.dressing.bed.x, z: s.dressing.bed.z + 1, turn: 0 }, 1.3, 2.5, 0)

  // The same book four times, each with its own print, spine out.
  for (let i = 1; i <= 4; i++) {
    const g = bookModel.clone(); g.name = `prop:book_${i}`
    g.traverse(o => { if (o instanceof Mesh) o.material = a.material(`book_${i}`, !!o.geometry.attributes.color) })
    const slot = bookcase.getObjectByName(`slot_${SHELF.indexOf(i) + 1}`) // the gap left for it, with how it leans
    if (slot) { slot.updateWorldMatrix(true, false); slot.matrixWorld.decompose(g.position, g.quaternion, g.scale); scene.add(g) } else place(g, { x: k.x - .4 + (SHELF.indexOf(i) + 1) * .15, z: k.z, turn: 90 }, 1.27)
  }
  const onWall = (m: Mesh, z: number, y: number) => { m.position.set(w / 2 - .0025, y, z); m.rotation.set(0, -Math.PI / 2, 0) }, feet: [number, number, number][] = []
  const onShelf: Object3D[] = [shelf]
  figurines.forEach((o, i) => {
    const stands = o.getObjectByName('rest')?.position.y ?? -.07, z = sh.z - .243 + [0, .158, .311, .462][i] // along the whole board, so they stay apart from across the room, and still near enough for two to fill a phone
    place(o, { x: sh.x - .08, z, turn: [-90, -90, -90, -98][i] }, 1.45 - stands) // the last one, at the end, turns to the visitor
    // On the board and, softer and a little lower, on the wall behind.
    const m = blob(.12, .12, s.shadow * .9), on = blob(.2, .21, 0); m.position.set(sh.x - .08, 1.4515, z); onWall(on, z + .012, 1.51)
    const both = pool([m, on]); both.userData.under = `figurine_${i + 1}`; Object.assign(both.material, { polygonOffset: false }); scene.add(both); onShelf.push(o, both) // or the shadow lies over the foot of the toy
    feet.push([z - sh.z, 0, .041])
  })
  const film = dust(.7, .155, feet); film.position.set(sh.x - .08, 1.451, sh.z); film.rotation.z = -Math.PI / 2; Object.assign(film.material, { polygonOffset: false }); scene.add(film)
  // Under the board and beside its brackets.
  const board = blob(.8, .25, s.shadow * .9), under = [board]; onWall(board, sh.z + .01, 1.41)
  for (const x of [-.235, .252]) { const m = blob(.075, .19, 0); onWall(m, sh.z + x + .012, 1.36); under.push(m) }
  Object.assign(board.material, { polygonOffset: false }); const dark = pool(under); scene.add(dark) // or it creeps over the brackets
  // All of it larger, from the point where the board meets the wall.
  const nail = new Vector3(TOYS.x, 1.45, sh.z)
  for (const o of [...onShelf, film, dark]) { o.position.sub(nail).multiplyScalar(TOYS.size).add(nail).setY(TOYS.y + (o.position.y - 1.45)); o.scale.multiplyScalar(TOYS.size) }

  scene.add(pool(still))

  const outside = createOutside(1.3 * window.scale.x, 1.2, opts.calm); outside.mesh.position.set(w0.x, 1.35, .012); scene.add(outside.mesh); await outside.ready
  outside.box.setFromObject(outside.mesh)
  // Both glasses are called `screen` in their models. A model that didn't load gets a bare one, so the rest still works.
  const glassOf = (o: Object3D, name: string, w: number, h: number, y: number) => {
    const m = o.getObjectByName('screen') as Mesh | undefined ?? panel(w, h, a.material('screen'), () => 1, true, 9)
    if (!m.parent) { m.position.y = y; o.add(m) }
    m.name = name
    return m
  }
  const monitor = glassOf(pc, 'screen_pc', .26, .2, .22); monitor.material = opts.screen.material
  const glass = glassOf(tv, 'screen_tv', .52, .39, .31); scene.updateMatrixWorld()
  const cursor = opts.screen.live(monitor, new Box3())
  const set = createTv(host, glass, opts), turn = t.turn * Math.PI / 180
  set.glow.position.set(t.x + Math.sin(turn) * .42, .003, t.z + Math.cos(turn) * .42); set.glow.rotation.z = turn; scene.add(set.glow)
  return { scene, tv: set, outside, moving: [set, outside, cursor] }
}
