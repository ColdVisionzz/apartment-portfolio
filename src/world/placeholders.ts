import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, type BufferGeometry, type Object3D } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Assets } from '../engine/assets'
import { block } from './build'

type Part = [w: number, h: number, d: number, x: number, y: number, z: number, material: string, shade?: number]
/** Boxes, joined to one mesh per material. */
const parts = (a: Assets, list: Part[]) => {
  const by = new Map<string, BufferGeometry[]>()
  for (const [w, h, d, x, y, z, m, shade] of list) by.set(m, [...by.get(m) ?? [], block(w, h, d, a.material(m), '', shade).geometry.translate(x, y, z)])
  return new Group().add(...[...by].map(([m, all]) => new Mesh(mergeGeometries(all), a.material(m))))
}

/** TEMPORARY grey boxes, one per model that isn't made yet. A `public/models/<name>.glb` takes its place by itself; then delete its entry.
 *  Fronts face +z. The comment says where the model's origin is. scripts/shots.ts reads the names, to know which files may be missing. */
export const STAND_INS = {
  /** On the desk, under the middle of the monitor, and turned with it. The tower stands on the floor, right of the desk. */
  pc: a => {
    const g = parts(a, [
      [.36, .045, .12, 0, .315, .1, 'plastic'], [.36, .07, .12, 0, .05, .1, 'plastic'], // face, a frame around a recessed screen
      [.045, .195, .12, -.1575, .12, .1, 'plastic'], [.045, .195, .12, .1575, .12, .1, 'plastic'],
      [.27, .195, .01, 0, .12, .125, 'screen'], [.3, .25, .2, 0, .075, -.06, 'plastic', .8], [.2, .05, .2, 0, 0, .02, 'plastic', .65],
      [.38, .025, .14, .16, 0, .31, 'plastic', .9],
    ])
    const tower = parts(a, [[.17, .42, .45, 0, 0, 0, 'plastic', .85]]), turn = 20 * Math.PI / 180, x = .44, z = .06
    tower.position.set(x * Math.cos(turn) + z * Math.sin(turn), -.73, z * Math.cos(turn) - x * Math.sin(turn)); tower.rotation.y = turn
    return g.add(tower)
  },
  /** Under the middle of the cabinet, on top of the stand. */
  tv: a => parts(a, [
    [.68, .05, .2, 0, .51, .15, 'chair'], [.68, .1, .2, 0, 0, .15, 'chair'], [.09, .41, .2, -.295, .1, .15, 'chair'], [.09, .41, .2, .295, .1, .15, 'chair'],
    [.5, .41, .01, 0, .1, .22, 'screen'], [.58, .46, .18, 0, .04, -.04, 'chair', .8], [.36, .32, .12, 0, .08, -.19, 'chair', .65],
  ]),
  /** Middle, on the floor. */
  tv_stand: a => parts(a, [[.6, .02, .42, 0, .43, 0, 'chair', .8], [.6, .04, .42, 0, 0, 0, 'chair', .7], [.02, .39, .42, -.29, .04, 0, 'chair', .7], [.02, .39, .42, .29, .04, 0, 'chair', .7], [.56, .39, .02, 0, .04, -.19, 'chair', .4]]),
  /** Middle, on the floor. Job books are the four thick ones that stick out. */
  bookcase: a => {
    const list: Part[] = [[.02, 1.9, .28, -.39, 0, 0, 'laminate'], [.02, 1.9, .28, .39, 0, 0, 'laminate'], [.76, 1.9, .01, 0, 0, -.13, 'laminate', .6]]
    for (let i = 0; i < 6; i++) list.push([.76, .02, .27, 0, .05 + i * .365, 0, 'laminate', .9])
    for (let row = 0; row < 5; row++) for (let i = 0, x = -.36; i < 14 - row % 3 * 2; i++) {
      const job = row === 2 && i % 3 === 1 && i < 12, w = job ? .035 : .026 + (i * 7 + row * 5) % 4 * .006
      list.push([w, job ? .22 : .2 + (i * 5 + row * 3) % 5 * .018, .16, x + w / 2, .07 + row * .365, job ? .05 : .025, job ? 'mat' : ['chair', 'plastic', 'chipboard', 'mat_border'][(i * 3 + row) % 4], job ? 1 : .75])
      x += w + .003
    }
    return parts(a, list)
  },
  /** Middle of the group, on the wall. */
  frames: a => parts(a, ([[-.56, .2, .3, .4], [-.17, .22, .4, .3], [.27, .2, .35, .45], [.6, .24, .21, .3], [-.5, -.24, .4, .3], [-.05, -.22, .3, .42], [.42, -.26, .4, .3]] as const).flatMap(([x, y, w, h], i): Part[] => [
    [w, h, .02, x, y - h / 2, .012, ['edging', 'chair', 'laminate'][i % 3]], [w - .04, h - .04, .004, x, y - h / 2 + .02, .022, 'frame'],
  ])),
  /** Middle of the opening, on the wall. */
  window: (a, day) => {
    const g = parts(a, [
      [1.4, .06, .06, 0, .59, .03, 'chair'], [1.4, .06, .06, 0, -.65, .03, 'chair'], [.06, 1.3, .06, -.67, -.65, .03, 'chair'], [.06, 1.3, .06, .67, -.65, .03, 'chair'], [.05, 1.2, .05, .12, -.6, .03, 'chair'],
      [1.44, .025, .16, 0, -.675, .08, 'frame'], [.2, 1.4, .05, -.62, -.66, .1, 'lino'], [.16, 1.34, .05, .62, -.6, .1, 'lino'],
    ])
    const pane = new Mesh(new PlaneGeometry(1.3, 1.2), new MeshBasicMaterial({ color: day ? '#e6e6e3' : '#20262b' })); pane.position.z = .012
    return g.add(pane)
  },
  /** Middle, on the floor. */
  radiator: a => parts(a, [[1.3, .5, .05, 0, .1, 0, 'plastic', .8], ...Array.from({ length: 13 }, (_, i): Part => [.07, .56, .1, -.6 + i * .1, .08, 0, 'plastic'])]),
  /** Middle of the board's top, on the wall. */
  shelf: a => parts(a, [[.7, .02, .16, 0, -.02, .08, 'laminate'], [.02, .12, .02, -.24, -.14, .01, 'steel'], [.02, .02, .14, -.24, -.04, .07, 'steel'], [.02, .12, .02, .24, -.14, .01, 'steel'], [.02, .02, .14, .24, -.04, .07, 'steel']]),
  /** The same point as `shelf`. Letterbox, bouncer, padlock, traffic light. */
  figurines: a => parts(a, [
    ...[-.255, -.085, .085, .255].map((x): Part => [.075, .012, .075, x, 0, .08, 'mat']),
    [.03, .07, .03, -.255, .012, .08, 'mat'], [.07, .05, .04, -.255, .08, .08, 'edging'], [.085, .07, .045, -.085, .03, .08, 'chair'], [.03, .035, .03, -.085, .1, .08, 'plastic'], [.03, .02, .03, -.085, .012, .08, 'chair'],
    [.06, .055, .035, .085, .012, .08, 'steel'], [.01, .05, .01, .065, .067, .08, 'steel'], [.01, .05, .01, .105, .067, .08, 'steel'], [.05, .01, .01, .085, .112, .08, 'steel'], [.012, .05, .012, .255, .012, .08, 'steel'], [.035, .085, .03, .255, .06, .08, 'chair'],
  ]),
} satisfies Record<string, (a: Assets, day: boolean) => Object3D>
