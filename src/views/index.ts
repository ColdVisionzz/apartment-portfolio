import { AmbientLight, Box3, DirectionalLight, MathUtils, Mesh, Vector3, type MeshLambertMaterial, type Object3D, type Scene } from 'three'
import { lines, names, purposes } from '../content/content'
import { SHELF } from '../content/jobs'
import type { Assets } from '../engine/assets'
import { flat, meshes } from '../engine/pick'
import { DOOR, FACE, GLOWS, LEAF, OVERCAST, ROOM, type Framing, type Light, type Pose, type Shape, type SceneStyle } from '../render/style'
import type { Hotspot, ViewId } from '../types'
import type { Leaf } from '../world/leaf'
import type { Live } from '../world/outside'
import { buildRoom } from '../world/room'
import type { Screen } from '../world/screen'
import type { Sky } from '../world/sky'
import { buildStairwell } from '../world/stairwell'
import type { Tv } from '../world/tv'

/** What a click does. `hold` lifts it, `close` moves the camera, `go` opens another view, `enter` is the front door, `lamp` the stairwell timer,
 *  `note` opens the note form, `channel` changes the TV, `page` turns the calendar's page. */
export type Spot = Hotspot & { colour: string; /** Meshes that take on the colour, when not all of them. */ tint?: string[]; /** Only there while something is close. */ near?: true } & (
  { does: 'link' | 'hold' | 'lamp' | 'enter' | 'note' | 'page' } | { does: 'channel'; by: 1 | -1 } | { does: 'go'; to: ViewId } | { does: 'close'; camera: Framing; /** Hotspots still there up close. */ keeps: string[] })
/** Never lights up and has no name, but answers a click with a dry line. */
export type Secret = { id: string; meshes: string[]; line: string }
export type StageView = { id: ViewId; scene: Scene; lights: (l: Light) => void; light: Light; fade: number; camera: Framing; spots: Spot[]; secrets: Secret[]; /** Light after the timer has run out. */ off?: Light; /** What moves by itself. */ moving?: Live[]; tv?: Tv; /** Gives everything in the scene that can light up its own materials. Before the first picture, because new materials change the order things are drawn in. */ own: () => void; /** Takes the light off all diplomas but `id`, at most `step` nearer to it. False once there. */ single?: (id: string | null, step: number) => boolean }

/** The light for a sky. Clouds take some of the daylight. */
const at = (s: SceneStyle, { time, weather }: Sky, inside: boolean): Light => {
  const l = s.light[time]
  return inside && weather !== 'clear' ? { ...l, key: [l.key[0], l.key[1] * OVERCAST] } : l
}

/** Puts lights in a scene and returns the switch. Each scene has its own, because the intro shows both at once. */
function lit(scene: Scene, first: Light) {
  const ambient = new AmbientLight(), key = new DirectionalLight(), strip = new DirectionalLight()
  strip.position.set(-.2, 2, .9); scene.add(ambient, key, strip)
  const set = (l: Light) => {
    ambient.color.set(l.ambient[0]); ambient.intensity = l.ambient[1] * Math.PI
    key.color.set(l.key[0]); key.intensity = l.key[1] * Math.PI; key.position.set(...l.keyFrom)
    strip.color.set(l.strip[0]); strip.intensity = l.strip[1] * Math.PI
  }
  set(first)
  return set
}

type HallView = 'door' | 'noticeboard'
type RoomView = Exclude<ViewId, HallView>
const call = (id: string) => ({ id, name: (names as Record<string, string>)[id] ?? id, purpose: (purposes as Record<string, string>)[id], colour: GLOWS[id] })
const go = (to: ViewId, meshes: string[], tint?: string[]): Spot => ({ ...call(to), meshes, tint, does: 'go', to })
const hold = (id: string): Spot => ({ ...call(id), meshes: [`prop:${id}`], does: 'hold' })
const count = (n: number, id: string) => Array.from({ length: n }, (_, i) => `${id}_${i + 1}`)
const SPOTS: Record<RoomView, Spot[]> = {
  hub: [
    go('bookshelf', ['prop:bookcase', ...count(4, 'prop:book')]), go('diplomas', ['prop:frames']), go('window', ['window', 'pane']), go('calendar', ['prop:calendar']), go('cereal', ['prop:cereal']), go('pc', ['prop:pc']),
    go('figurines', [...count(4, 'prop:figurine'), 'prop:shelf']), go('tv', ['prop:tv', 'prop:tv_stand'], ['prop:tv']),
  ],
  cereal: [hold('cereal')],
  pc: [], bookshelf: SHELF.map(n => hold(`book_${n}`)), figurines: count(4, 'figurine').map(hold),
  tv: [...([['button_up', 1], ['button_down', -1]] as const).map(([id, by]): Spot => ({ ...call(id), meshes: [id], does: 'channel', by }))],
  diplomas: [], window: [], calendar: [{ ...call('page'), meshes: ['prop:calendar'], does: 'page' }],
}
/** Everything in the room with something dry to say, in every view. */
const SECRETS = Object.entries({ chair: 'prop:chair', radiator: 'prop:radiator', mug: 'prop:mug', vhs: 'vhs', curtains: 'curtains', strip: 'strip', floor: 'floor' })
  .map(([id, mesh]): Secret => ({ id, meshes: [mesh], line: String((lines as Record<string, unknown>)[id] ?? '') })).filter(s => s.line)
export const isView = (id: string): id is ViewId => id === 'door' || id === 'noticeboard' || Object.hasOwn(SPOTS, id)

type Fit = { fill: number; wide?: number; fov: number; down: number; shift: number; lean: number }
/** A camera straight in front of something w x h metres big. */
function facing(centre: Vector3, normal: Vector3, w: number, h: number, fits: Record<Shape, Fit>): Framing {
  const deg = 180 / Math.PI, yaw = Math.atan2(normal.x, normal.z), tilt = Math.asin(normal.y)
  const fit = (shape: Shape, aspect: number): Pose => {
    const f = fits[shape], far = Math.max(h / f.fill, w / (f.wide ?? Math.min(.96, f.fill * 1.05)) / aspect) / 2 / Math.tan(f.fov / 2 / deg), pitch = -tilt - f.down / deg
    const away = new Vector3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    return { pos: centre.clone().addScaledVector(away, far).toArray(), yaw: yaw * deg, pitch: pitch * deg, fov: f.fov, shift: f.shift, lean: f.lean }
  }
  return { landscape: fit('landscape', 1.6), portrait: fit('portrait', 412 / 915), fit }
}
function facingGlass(o: Object3D): Framing {
  const { at, right, down } = flat(o as Mesh), n = down.clone().cross(right).normalize()
  return facing(at, n, right.length(), down.length(), FACE.pc)
}
function facingFrame(o: Object3D): Framing {
  const size = new Box3().setFromObject(o).getSize(new Vector3()), centre = new Box3().setFromObject(o).getCenter(new Vector3())
  return facing(centre, new Vector3(1, 0, 0), size.z, size.y, size.y < .2 ? { ...FACE.frame, landscape: FACE.small } : FACE.frame)
}
function facingBoard(o: Object3D): Framing {
  const box = new Box3().setFromObject(o), size = box.getSize(new Vector3())
  return facing(box.getCenter(new Vector3()), new Vector3(0, 0, 1), size.x, size.y, FACE.board)
}

/** The front of the sheet is what counts, not its curled corner. */
function facingCalendar(o: Object3D): Framing { return facing(o.position.clone(), new Vector3(0, 0, 1), LEAF.w, LEAF.h, FACE.calendar) }

/** Straight in front of the whole set, whichever way it stands. */
function facingTv(o: Object3D, glass: Object3D): Framing {
  const own = o.matrixWorld.clone().invert(), box = new Box3()
  o.traverse(m => { if (m instanceof Mesh) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox!.clone().applyMatrix4(own.clone().multiply(m.matrixWorld))) } })
  const { right } = flat(glass as Mesh), n = right.setY(0).cross(new Vector3(0, 1, 0)).normalize(), size = box.getSize(new Vector3()), centre = box.getCenter(new Vector3())
  return facing(centre.setZ(box.max.z).applyMatrix4(o.matrixWorld), n, size.x, size.y, FACE.tv)
}

/** Fades away all diplomas but one, so no other print lies behind it or the buttons. Each gets its own copy of its materials, the first time, when their pictures are in. */
function dimmer(a: Assets, all: Object3D[], scene: Scene) {
  const own = all.map(o => ({ id: o.name, o, shadow: scene.getObjectByName(`under:${o.name}`), level: 1, mats: [] as MeshLambertMaterial[] })), nine = scene.getObjectByName('under:frames')!
  return (id: string | null, step: number) => {
    let moved = false
    for (const f of own) {
      const want = !id || f.id === id ? 1 : 0
      if (f.level === want) continue
      if (!f.mats.length) { a.own(f.o); f.o.traverse(o => { if (o instanceof Mesh) f.mats.push(...[o.material].flat()) }) }
      f.level += MathUtils.clamp(want - f.level, -step, step); moved = true
      f.o.visible = f.level > 0; f.mats.forEach(m => { m.transparent = f.level < 1; m.opacity = f.level })
    }
    if (moved) { nine.visible = own.every(f => f.level === 1); for (const f of own) if (f.shadow) f.shadow.visible = !nine.visible && f.level === 1 }
    return moved
  }
}

/** Builds the stairwell and the room when first asked for. `sky` changes the light and what is outside, at any time. */
export function createViews(a: Assets, host: HTMLElement, first: Sky, opts: { calm: boolean; still: boolean; screen: Screen; leaf: Leaf }) {
  let hall: Promise<Record<HallView, StageView>> | undefined, room: Promise<Record<RoomView, StageView>> | undefined, now = first
  const follow: (() => void)[] = [], own = (scene: Scene, spots: Spot[]) => spots.forEach(s => [...meshes(scene, s), ...meshes(scene, s, s.tint)].forEach(a.own))
  const stairwell = async (): Promise<Record<HallView, StageView>> => {
    const scene = await buildStairwell(a), light = at(DOOR, now, false)
    const door: StageView = {
      id: 'door', scene, lights: lit(scene, light), light, off: DOOR.off, fade: DOOR.fade, camera: DOOR.camera, own: () => own(scene, door.spots),
      spots: [
        { ...call('cv'), meshes: ['cv'], href: '/cv', does: 'link' },
        { ...call('slot'), meshes: ['slot', 'flap_slot', 'sticker'], tint: ['slot', 'flap_slot'], does: 'close', camera: DOOR.close, keeps: ['cv', 'note'] },
        { ...call('note'), meshes: ['flap_slot', 'slot'], does: 'note', near: true },
        { ...call('handle'), meshes: ['handle'], tint: ['handle', 'handle_plate'], does: 'enter' },
        { ...call('light'), meshes: ['prop:light_button'], does: 'lamp' },
        go('noticeboard', ['prop:noticeboard']),
      ], secrets: [],
    }
    scene.updateMatrixWorld()
    const noticeboard: StageView = { ...door, id: 'noticeboard', spots: [], camera: facingBoard(scene.getObjectByName('prop:noticeboard')!) }
    follow.push(() => { door.light = noticeboard.light = at(DOOR, now, false); door.lights(door.light) })
    return { door, noticeboard }
  }
  const apartment = async () => {
    const { scene, tv, outside, moving } = await buildRoom(a, host, opts), light = at(ROOM, now, true), lights = lit(scene, light)
    outside.set(now); scene.updateMatrixWorld()
    const cameras: Record<RoomView, Framing> = { ...ROOM.cameras, pc: facingGlass(scene.getObjectByName('screen_pc')!), tv: facingTv(scene.getObjectByName('prop:tv')!, scene.getObjectByName('screen_tv')!), calendar: facingCalendar(scene.getObjectByName('prop:calendar')!) }
    const frames = count(9, 'frame').map((id): Spot => ({ ...call(id), meshes: [id], does: 'close', camera: facingFrame(scene.getObjectByName(id)!), keeps: [] }))
    const single = dimmer(a, frames.map(f => scene.getObjectByName(f.id)!), scene)
    const all = () => own(scene, [...Object.values(SPOTS).flat(), ...frames])
    const views = Object.entries({ ...SPOTS, diplomas: frames }).map(([id, spots]): [string, StageView] => [id, {
      id: id as RoomView, scene, lights, light, fade: ROOM.fade, camera: cameras[id as RoomView], moving, tv, single, own: all,
      spots: spots.filter(s => meshes(scene, s).length), secrets: SECRETS, // a model may not have the part yet
    }])
    follow.push(() => { const l = at(ROOM, now, true); for (const [, v] of views) v.light = l; lights(l); outside.set(now) })
    return Object.fromEntries(views) as Record<RoomView, StageView>
  }
  return {
    view: async (id: ViewId): Promise<StageView> => (id === 'door' || id === 'noticeboard' ? (await (hall ??= stairwell()))[id] : (await (room ??= apartment()))[id]),
    sky(s: Sky) { now = s; follow.forEach(f => f()) },
  }
}
