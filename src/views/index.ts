import { AmbientLight, DirectionalLight, type Scene } from 'three'
import { names } from '../content/content'
import type { Assets } from '../engine/assets'
import { DOOR, ROOM, type Framing, type Light, type SceneStyle } from '../render/style'
import type { Hotspot, ViewId } from '../types'
import { buildRoom } from '../world/room'
import { buildStairwell } from '../world/stairwell'

export type Time = 'day' | 'dusk' | 'night'

/** What a click does. `hold` lifts it, `close` moves the camera, `go` opens another view, `enter` is the front door, `lamp` the stairwell timer. */
export type Spot = Hotspot & { /** Meshes to draw the line round, when not all of them. */ outline?: string[] } & ({ does: 'link' | 'hold' | 'lamp' | 'enter' } | { does: 'go'; to: ViewId } | { does: 'close'; camera: Framing; /** Hotspots still there up close. */ keeps: string[] })
/** Room views share one scene. */
export type StageView = { id: ViewId; scene: Scene; lights: (l: Light) => void; light: Light; fade: number; camera: Framing; spots: Spot[]; /** Light after the timer has run out. */ off?: Light }

// ponytail: dusk uses the night light until the window view brings real dusk.
const at = (s: SceneStyle, t: Time) => s.light[t === 'day' ? 'day' : 'night']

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
const go = (to: RoomView, meshes: string[], outline?: string[]): Spot => ({ id: to, name: names[to as Exclude<RoomView, 'hub'>], meshes, outline, does: 'go', to })
const SPOTS: Record<RoomView, Spot[]> = {
  hub: [
    go('bookshelf', ['prop:bookcase']), go('diplomas', ['prop:frames']), go('window', ['prop:window']), go('cereal', ['prop:cereal']), go('pc', ['prop:pc']),
    go('figurines', ['prop:figurines', 'prop:shelf']), go('tv', ['prop:tv', 'prop:tv_stand'], ['prop:tv']),
  ],
  cereal: [{ id: 'cereal', name: names.cereal, meshes: ['prop:cereal'], does: 'hold' }],
  pc: [], bookshelf: [], figurines: [], tv: [], diplomas: [], window: [],
}
export const isView = (id: string): id is ViewId => id === 'door' || Object.hasOwn(SPOTS, id)

/** Builds the stairwell and the room when first asked for. */
export function createViews(a: Assets, time: Time) {
  let door: Promise<StageView> | undefined, room: Promise<Record<RoomView, StageView>> | undefined
  const stairwell = async (): Promise<StageView> => {
    const scene = await buildStairwell(a), light = at(DOOR, time)
    return {
      id: 'door', scene, lights: lit(scene, light), light, off: DOOR.off, fade: DOOR.fade, camera: DOOR.camera,
      spots: [
        { id: 'cv', name: names.cv, meshes: ['cv'], href: '/cv', does: 'link' },
        { id: 'slot', name: names.slot, meshes: ['slot', 'flap_slot', 'sticker'], outline: ['slot', 'flap_slot'], does: 'close', camera: DOOR.close, keeps: ['cv'] },
        { id: 'handle', name: names.handle, meshes: ['handle'], does: 'enter' },
        { id: 'light', name: names.light, meshes: ['prop:light_button'], does: 'lamp' },
      ],
    }
  }
  const flat = async () => {
    const scene = await buildRoom(a, time === 'day'), light = at(ROOM, time), lights = lit(scene, light)
    return Object.fromEntries(Object.entries(SPOTS).map(([id, spots]) => [id, { id, scene, lights, light, fade: ROOM.fade, camera: ROOM.cameras[id as RoomView], spots }])) as Record<RoomView, StageView>
  }
  return async (id: ViewId): Promise<StageView> => (id === 'door' ? door ??= stairwell() : (await (room ??= flat()))[id])
}
