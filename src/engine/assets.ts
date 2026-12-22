import {
  DoubleSide, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshLambertMaterial, NearestFilter, NearestMipmapLinearFilter,
  RepeatWrapping, SRGBColorSpace, TextureLoader, type Material, type Object3D,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

// Material name -> texture. `tile` is metres per repeat (1 UV unit = 1 m). No tile = unique 0..1 UVs.
// `sharp` is the big print, loaded only when the object is picked up.
type Surface = { file: string; tile?: number; print?: true; sharp?: string }
const SURFACES: Record<string, Surface> = {
  laminate: { file: 'laminate', tile: .5 }, plastic: { file: 'plastic', tile: .5 }, steel: { file: 'steel', tile: .5 },
  edging: { file: 'edging', tile: .5 }, chair: { file: 'chair', tile: .5 }, frame: { file: 'frame', tile: .5 }, chipboard: { file: 'chipboard', tile: .25 },
  mat: { file: 'mat', tile: .6 }, mat_border: { file: 'mat_border', tile: .5 }, lamp: { file: 'lamp', tile: .25 }, mug: { file: 'mug', tile: .25 }, screen: { file: 'screen', tile: .5 },
  wallpaper: { file: 'wallpaper', tile: 1.06 }, lino: { file: 'lino', tile: 1 }, ceiling: { file: 'ceiling', tile: 1.2 },
  'stairwell-floor': { file: 'stairwell-floor', tile: .5 }, 'stairwell-wall': { file: 'stairwell-wall', tile: 2.6 }, door_front: { file: 'door' },
  'wear-room': { file: 'wear-room' }, 'wear-desk': { file: 'wear-desk' }, 'wear-stairwell': { file: 'wear-stairwell' }, 'wear-frame': { file: 'wear-frame' },
  cereal: { file: 'cereal-small', print: true, sharp: 'cereal' },
  print_flap: { file: 'flap', print: true }, print_sticker: { file: 'sticker', print: true }, print_cv: { file: 'cv', print: true },
}

export function createAssets(maxAnisotropy: number) {
  const cache = new Map<string, MeshLambertMaterial>(), sharps = new Map<string, { material: MeshLambertMaterial; ready: Promise<void> }>()
  const jobs: Promise<unknown>[] = []
  let done = 0, mark = [0, 0]
  const job = <T>(p: Promise<T>) => { jobs.push(p.then(() => { done++ })); return p }

  async function texture(file: string, print?: boolean) {
    const t = await new TextureLoader().loadAsync(`/textures/${print ? 'print/' : ''}${file}.png`)
    t.flipY = false; t.colorSpace = SRGBColorSpace
    return t
  }

  function material(name: string, vertexColors = true): MeshLambertMaterial {
    const key = `${name}|${vertexColors}`, hit = cache.get(key)
    if (hit) return hit
    const s = SURFACES[name], wear = name.startsWith('wear-')
    const m = new MeshLambertMaterial({ name, vertexColors, side: ['cereal', 'chair', 'print_cv', 'mat', 'mat_border'].includes(name) ? DoubleSide : 0 })
    if (wear) { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2 }
    cache.set(key, m)
    if (!s) { console.warn(`No texture for material "${name}"`); return m }
    job(texture(s.file, s.print).then(t => {
      t.magFilter = NearestFilter; t.minFilter = s.print ? LinearMipmapLinearFilter : NearestMipmapLinearFilter // print keeps its letters when shrunk
      if (s.tile) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.setScalar(1 / s.tile) }
      t.needsUpdate = true; m.map = t; m.needsUpdate = true
    }, () => console.warn(`Missing texture for "${name}"`)))
    return m
  }

  /** The same material for the hand: full-size print, smooth filtering. Shows the small print until the big one is in. */
  function sharp(from: Material) {
    const hit = sharps.get(from.uuid)
    if (hit) return hit
    const m = (from as MeshLambertMaterial).clone(), file = SURFACES[from.name]?.sharp
    const ready = !file ? Promise.resolve() : texture(file, true).then(t => {
      t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.anisotropy = maxAnisotropy
      t.needsUpdate = true; m.map = t; m.needsUpdate = true
    }, () => console.warn(`Missing sharp print "${file}"`))
    const made = { material: m, ready }
    sharps.set(from.uuid, made)
    return made
  }

  /** Loads a prop, or returns the temporary stand-in when the file isn't there yet. */
  const model = (name: string, standIn: () => Object3D) => job(load(name, standIn))
  async function load(name: string, standIn: () => Object3D): Promise<Object3D> {
    let root: Object3D
    try {
      root = (await new GLTFLoader().loadAsync(`/models/${name}.glb`)).scene
      root.traverse(o => {
        if (!(o instanceof Mesh)) return
        const swap = (m: { name: string }) => material(m.name.replace(/\.\d+$/, ''), !!o.geometry.attributes.color)
        o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material)
      })
    } catch {
      console.warn(`TEMPORARY stand-in for ${name}.glb`)
      root = standIn()
    }
    const g = new Group(); g.name = `prop:${name}`; g.add(root)
    return g
  }
  /** Settles every texture asked for so far. */
  const ready = async () => { for (let n = -1; n !== jobs.length;) { n = jobs.length; await Promise.all(jobs) } }
  /** Counts from here on, for `percent`. */
  const count = () => { mark = [done, jobs.length] }
  /** How many of the files asked for since `count` are in. */
  const percent = () => 100 * (done - mark[0]) / Math.max(1, jobs.length - mark[1])
  return { material, sharp, model, ready, count, percent }
}
export type Assets = ReturnType<typeof createAssets>
