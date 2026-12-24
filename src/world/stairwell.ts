import { Group, Mesh, MeshBasicMaterial, NotEqualStencilFunc, PlaneGeometry, ReplaceStencilOp, Scene, type Material, type Object3D } from 'three'
import type { Assets } from '../engine/assets'
import { DOOR as s, OUT } from '../render/style'
import { cvPage } from './cv'
import { flyer } from './flyer'
import { blob, block, decal, edge, panel } from './build'

const W = 14, H = 2.6, D = 5
/** Light button, metres from the middle of the door and the floor. The stain around it is in scripts/textures.ts. */
const BUTTON = { x: .585, y: 1.1 }
/** Middle of the noticeboard. It is .62 x .80 m, so its right edge is 6 cm from the door frame: a standing phone has no room for more. */
const BOARD = { x: -.88, y: 1.5 }
/** The pin of the neighbour's flyer, on the lower edge of the board's frame. `turn` is how crooked it hangs, in radians, `size` how much larger it is than drawn, for a phone. */
const FLYER = { x: -.895, y: 1.106, z: .0185, turn: .1, size: 1.13 }

/** Stairwell outside the flat. The wall is z = 0 and the door opening is centred on x = 0. */
export async function buildStairwell(a: Assets): Promise<Scene> {
  const scene = new Scene(), ao = s.ao
  // Narrow lines where surfaces meet, and nothing else: no vignette.
  const shade = (_: number, y: number) => edge(y, .25, ao) * edge(H - y, .16, ao)
  const wall = panel(W, H, a.material('stairwell-wall'), shade, false, .1, 2); wall.position.set(0, H / 2, 0)
  const wear = decal(panel(5.2, H, a.material('wear-stairwell'), shade, true, .1, 2)); wear.position.set(0, H / 2, .003)
  // The opening behind the frame, cut with a stencil, so the wall itself stays as it was. The room shows through when the door swings in.
  const cut = { stencilWrite: true, stencilRef: 1 }
  for (const m of [wall, wear]) Object.assign(m.material, cut, { stencilFunc: NotEqualStencilFunc })
  const hole = decal(new Mesh(new PlaneGeometry(.96, 2.1), new MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, ...cut, stencilZPass: ReplaceStencilOp })))
  hole.position.y = 1.05; hole.renderOrder = -1
  // Tucked into the wall, so no crack shows.
  const floor = panel(W, D, a.material('stairwell-floor'), (_, y) => edge(y, .2, ao), false, .1, 2); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, D / 2 - .02)
  const ceil = panel(W, D, a.material('ceiling'), () => .8, false, 1); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H - .002, D / 2 - .02)
  scene.add(wall, wear, hole, floor, ceil)

  const [door, mat, light, board] = await Promise.all([
    a.model('door', () => { const slab = panel(.9, 2.05, a.material('door_front'), () => 1, true); slab.name = 'door'; slab.position.set(0, 1.025, .03); return new Group().add(slab) }),
    a.model('doormat', () => block(.6, .015, .4, a.material('mat'), 'doormat')),
    a.model('light_button', () => block(.08, .08, .012, a.material('plastic'), 'plate')),
    a.model('noticeboard', () => block(.62, .8, .016, a.material('noticeboard'), 'board')),
  ])
  // The plate and the lock are one piece with the ring of the peephole in the model, and light up with the handle. The ring sits higher up and doesn't.
  for (const o of [...door.getObjectByName('door')?.children ?? []]) {
    if (!(o instanceof Mesh) || (o.material as Material).name !== 'steel' || o.name === 'handle') continue
    const all = [...o.geometry.index!.array], y = o.geometry.attributes.position, low = (i: number) => y.getY(all[i - i % 3]) < 1.3, plate = o.clone()
    plate.name = 'handle_plate'; plate.geometry = o.geometry.clone().setIndex(all.filter((_, i) => low(i))); o.geometry.setIndex(all.filter((_, i) => !low(i)))
    o.parent!.add(plate)
  }
  door.position.z = .016 // the frame stands just proud of the wall
  const worn = decal(panel(1.024, 2.114, a.material('wear-frame'), () => 1, true, 3)); worn.position.set(0, 1.057, .046)
  mat.position.set(.02, 0, .36); mat.rotation.y = -.05
  light.position.set(BUTTON.x, BUTTON.y, 0)
  board.position.set(BOARD.x, BOARD.y, 0); board.rotation.z = -.006
  const note = flyer(a.material('print_flyer_cv')); note.position.set(FLYER.x, FLYER.y, FLYER.z); note.scale.setScalar(FLYER.size); note.rotation.set(.02, 0, FLYER.turn) // its foot rests nearer the wall
  scene.add(door, worn, mat, light, board, note)

  const flatShadow = (w: number, h: number, k: number, x: number, y: number, z: number, of = '') => { const b = blob(w, h, s.shadow * k); b.rotation.x = 0; b.position.set(x, y, z); b.userData.under = of; scene.add(b); if (z > .01) scene.getObjectByName('door')?.attach(b) } // what lies on the door swings with it
  flatShadow(.24, .11, 1.25, .012, .632, .0245, 'cv') // the CV on the plate and the slab under it
  flatShadow(.13, .1, .9, .085, .632, .0246, 'cv') // its raised corner, off to one side
  flatShadow(.095, .095, .7, BUTTON.x + .004, BUTTON.y - .006, .005)
  flatShadow(.72, .9, .8, BOARD.x + .006, BOARD.y - .014, .005)
  flatShadow(.55, .58, 1.15, FLYER.x + .04, FLYER.y - .28, .0052)
  flatShadow(.2, .035, .55, .33, .985, .0175) // under the lever
  const under = blob(.7, .5, s.shadow * 1.5); under.position.set(.02, .002, .36); under.rotation.z = -.05
  const sill = blob(1.05, .16, s.shadow * .8); sill.position.set(0, .0015, .05)
  scene.add(under, sill)
  const packet = scene.getObjectByName('cv'), flap = scene.getObjectByName('flap_slot')
  if (packet && flap) {
    scene.updateMatrixWorld()
    const open = flap.rotation.x
    packet.userData.hand = cvPage(a, packet)
    const mouth: Object3D[] = packet.userData.mouth = [] // hides what is still inside
    door.traverse(o => { if (o instanceof Mesh && o !== packet && o.userData.under === undefined && !packet.children.includes(o)) mouth.push(o) })
    packet.userData.taken = (way: number) => { flap.rotation.x = open * (1 - Math.min(1, Math.max(0, (way - OUT) / .15))) } // once the paper is out, nothing holds the flap up
  }
  return scene
}
