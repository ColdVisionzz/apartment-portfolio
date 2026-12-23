import { AmbientLight, Box3, DirectionalLight, MathUtils, Mesh, Vector3, type MeshLambertMaterial, type Object3D, type Scene } from 'three'
import { lines, names } from '../content/content'
import type { Assets } from '../engine/assets'
import { flat, meshes } from '../engine/pick'
import { DOOR, FACE, OVERCAST, ROOM, type Framing, type Light, type Pose, type SceneStyle } from '../render/style'
import type { Hotspot, ViewId } from '../types'
import type { Live } from '../world/outside'
import { buildRoom } from '../world/room'
import type { Screen } from '../world/screen'
import type { Sky } from '../world/sky'
import { buildStairwell } from '../world/stairwell'
import type { Tv } from '../world/tv'

/** What a click does. `hold` lifts it, `close` moves the camera, `go` opens another view, `enter` is the front door, `lamp` the stairwell timer,
 *  `say` answers with a dry line, `note` opens the note form, `channel` changes the TV. */
export type Spot = Hotspot & { /** Meshes to draw the line round, when not all of them. */ outline?: string[]; /** Only there while something is close. */ near?: true } & (
  { does: 'link' | 'hold' | 'lamp' | 'enter' | 'note' } | { does: 'say'; line: string } | { does: 'channel'; by: 1 | -1 } | { does: 'go'; to: ViewId } | { does: 'close'; camera: Framing; /** Hotspots still there up close. */ keeps: string[] })
/** Room views share one scene. */
export type StageView = { id: ViewId; scene: Scene; lights: (l: Light) => void; light: Light; fade: number; camera: Framing; spots: Spot[]; /** Light after the timer has run out. */ off?: Light; /** What moves by itself. */ moving?: Live[]; tv?: Tv; /** Takes the light off all diplomas but `id`, at most `step` nearer to it. False once there. */ single?: (id: string | null, step: number) => boolean }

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

type RoomView = Exclude<ViewId, 'door'>
const name = (id: string) => (names as Record<string, string>)[id] ?? id
const go = (to: RoomView, meshes: string[], outline?: string[]): Spot => ({ id: to, name: name(to), meshes, outline, does: 'go', to })
const hold = (id: string): Spot => ({ id, name: name(id), meshes: [`prop:${id}`], does: 'hold' })
const say = (id: string, mesh = id): Spot => ({ id, name: name(id), meshes: [mesh], does: 'say', line: String((lines as Record<string, unknown>)[id] ?? '') })
const count = (n: number, id: string) => Array.from({ length: n }, (_, i) => `${id}_${i + 1}`)
const SPOTS: Record<RoomView, Spot[]> = {
  hub: [
    go('bookshelf', ['prop:bookcase', ...count(4, 'prop:book')]), go('diplomas', ['prop:frames']), go('window', ['prop:window', 'pane']), go('cereal', ['prop:cereal']), go('pc', ['prop:pc']),
    go('figurines', [...count(4, 'prop:figurine'), 'prop:shelf']), go('tv', ['prop:tv', 'prop:tv_stand'], ['prop:tv']),
    say('chair', 'prop:chair'), say('radiator', 'prop:radiator'), say('calendar', 'prop:calendar'),
  ],
  cereal: [hold('cereal'), say('mug', 'prop:mug')],
  pc: [], bookshelf: [...count(4, 'book').map(hold), say('books'), say('vhs')], figurines: count(4, 'figurine').map(hold),
  tv: [...([['button_up', 1], ['button_down', -1]] as const).map(([id, by]): Spot => ({ id, name: name(id), meshes: [id], does: 'channel', by })), say('calendar', 'prop:calendar')],
  diplomas: [], window: [say('curtains'), say('radiator', 'prop:radiator'), say('chair', 'prop:chair')],
}
export const isView = (id: string): id is ViewId => id === 'door' || Object.hasOwn(SPOTS, id)

type Fit = { fill: number; fov: number; down: number; shift: number; lean: number }
/** A camera straight in front of something w x h metres big. */
function facing(centre: Vector3, normal: Vector3, w: number, h: number, fit: { landscape: Fit; portrait: Fit }): Framing {
  const deg = 180 / Math.PI, yaw = Math.atan2(normal.x, normal.z), tilt = Math.asin(normal.y)
  const one = (f: Fit, aspect: number): Pose => {
    const far = Math.max(h / f.fill, w / Math.min(.96, f.fill * 1.05) / aspect) / 2 / Math.tan(f.fov / 2 / deg), pitch = -tilt - f.down / deg
    const away = new Vector3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    return { pos: centre.clone().addScaledVector(away, far).toArray(), yaw: yaw * deg, pitch: pitch * deg, fov: f.fov, shift: f.shift, lean: f.lean }
  }
  return { landscape: one(fit.landscape, 1.6), portrait: one(fit.portrait, 412 / 915) }
}
function facingGlass(o: Object3D): Framing {
  const { at, right, down } = flat(o as Mesh), n = down.clone().cross(right).normalize()
  return facing(at, n, right.length(), down.length(), FACE.pc)
}
function facingFrame(o: Object3D): Framing {
  const size = new Box3().setFromObject(o).getSize(new Vector3()), centre = new Box3().setFromObject(o).getCenter(new Vector3())
  return facing(centre, new Vector3(1, 0, 0), size.z, size.y, FACE.frame)
}

/** Fades away all diplomas but one, so no other print lies behind it or the buttons. Each gets its own copy of its materials, the first time, when their pictures are in. */
function dimmer(all: Object3D[], scene: Scene) {
  const own = all.map(o => ({ id: o.name, o, shadow: scene.getObjectByName(`under:${o.name}`), level: 1, mats: [] as MeshLambertMaterial[] }))
  return (id: string | null, step: number) => {
    let moved = false
    for (const f of own) {
      const want = !id || f.id === id ? 1 : 0
      if (f.level === want) continue
      if (!f.mats.length) f.o.traverse(o => { if (o instanceof Mesh) { const m = o.material = o.material.clone(); f.mats.push(m) } })
      f.level += MathUtils.clamp(want - f.level, -step, step); moved = true
      f.o.visible = f.level > 0; if (f.shadow) f.shadow.visible = f.level === 1; f.mats.forEach(m => { m.transparent = f.level < 1; m.opacity = f.level })
    }
    return moved
  }
}

/** Builds the stairwell and the room when first asked for. `sky` changes the light and what is outside, at any time. */
export function createViews(a: Assets, host: HTMLElement, first: Sky, opts: { calm: boolean; still: boolean; screen: Screen }) {
  let door: Promise<StageView> | undefined, room: Promise<Record<RoomView, StageView>> | undefined, now = first
  const follow: (() => void)[] = []
  const stairwell = async (): Promise<StageView> => {
    const scene = await buildStairwell(a), light = at(DOOR, now, false)
    const v: StageView = {
      id: 'door', scene, lights: lit(scene, light), light, off: DOOR.off, fade: DOOR.fade, camera: DOOR.camera,
      spots: [
        { id: 'cv', name: names.cv, meshes: ['cv'], href: '/cv', does: 'link' },
        { id: 'slot', name: names.slot, meshes: ['slot', 'flap_slot', 'sticker'], outline: ['slot', 'flap_slot'], does: 'close', camera: DOOR.close, keeps: ['cv', 'note'] },
        { id: 'note', name: name('note'), meshes: ['flap_slot', 'slot'], does: 'note', near: true },
        { id: 'handle', name: names.handle, meshes: ['handle'], does: 'enter' },
        { id: 'light', name: names.light, meshes: ['prop:light_button'], does: 'lamp' },
      ],
    }
    follow.push(() => { v.light = at(DOOR, now, false); v.lights(v.light) })
    return v
  }
  const apartment = async () => {
    const { scene, tv, outside, moving } = await buildRoom(a, host, opts), light = at(ROOM, now, true), lights = lit(scene, light)
    outside.set(now); scene.updateMatrixWorld()
    const cameras: Record<RoomView, Framing> = { ...ROOM.cameras, pc: facingGlass(scene.getObjectByName('screen_pc')!) }
    const frames = count(7, 'frame').map((id): Spot => ({ id, name: name(id), meshes: [id], does: 'close', camera: facingFrame(scene.getObjectByName(id)!), keeps: [] }))
    const single = dimmer(frames.map(f => scene.getObjectByName(f.id)!), scene)
    const views = Object.entries({ ...SPOTS, diplomas: frames }).map(([id, spots]): [string, StageView] => [id, {
      id: id as RoomView, scene, lights, light, fade: ROOM.fade, camera: cameras[id as RoomView], moving, tv, single,
      spots: spots.filter(s => meshes(scene, s).length && (s.does !== 'say' || s.line)), // a model may not have the part yet
    }])
    follow.push(() => { const l = at(ROOM, now, true); for (const [, v] of views) v.light = l; lights(l); outside.set(now) })
    return Object.fromEntries(views) as Record<RoomView, StageView>
  }
  return {
    view: async (id: ViewId): Promise<StageView> => (id === 'door' ? door ??= stairwell() : (await (room ??= apartment()))[id]),
    sky(s: Sky) { now = s; follow.forEach(f => f()) },
  }
}
