import type { Scene } from 'three'
import { lines, names } from '../content/content'
import type { Assets } from '../engine/assets'
import { DOOR, ROOM, type Framing, type Light, type SceneStyle } from '../render/style'
import type { Hotspot } from '../types'
import { buildRoom } from '../world/room'
import { buildStairwell } from '../world/stairwell'

export type Built = 'door' | 'cereal'
export type Time = 'day' | 'dusk' | 'night'

/** What a click does. `hold` lifts it, `close` moves the camera, `say` answers in one line, `lamp` is the stairwell timer. */
export type Spot = Hotspot & { /** Meshes to draw the line round, when not all of them. */ outline?: string[] } & ({ does: 'link' | 'hold' | 'lamp' } | { does: 'close'; camera: Framing; /** Hotspots still there up close. */ keeps: string[] } | { does: 'say'; line: string })
export type StageView = { id: Built; scene: Scene; style: SceneStyle; light: Light; spots: Spot[]; /** Light after the timer has run out. */ off?: Light }

// ponytail: dusk uses the night light until the window view brings real dusk.
const at = (s: SceneStyle, t: Time) => s.light[t === 'day' ? 'day' : 'night']

export const VIEWS: Record<Built, (a: Assets, time: Time) => Promise<StageView>> = {
  door: async (a, t) => ({
    id: 'door', scene: await buildStairwell(a), style: DOOR, light: at(DOOR, t), off: DOOR.off,
    spots: [
      { id: 'cv', name: names.cv, meshes: ['cv'], href: '/cv', does: 'link' },
      { id: 'slot', name: names.slot, meshes: ['slot', 'flap_slot', 'sticker'], outline: ['slot', 'flap_slot'], does: 'close', camera: DOOR.close, keeps: ['cv'] },
      { id: 'handle', name: names.handle, meshes: ['handle'], does: 'say', line: lines.handle },
      { id: 'light', name: names.light, meshes: ['prop:light_button'], does: 'lamp' },
    ],
  }),
  cereal: async (a, t) => ({
    id: 'cereal', scene: await buildRoom(a), style: ROOM, light: at(ROOM, t),
    spots: [{ id: 'cereal', name: names.cereal, meshes: ['prop:cereal'], does: 'hold' }],
  }),
}
