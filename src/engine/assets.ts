import {
  Color, DoubleSide, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, NearestFilter, NearestMipmapLinearFilter,
  PlaneGeometry, PMREMGenerator, RepeatWrapping, Scene, SRGBColorSpace, TextureLoader, type Material, type Object3D, type Texture, type WebGLRenderer,
} from 'three'
import { GLOSS } from '../render/style'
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
  // One picture per prop, unique UVs. `tv` also covers the stand, `window` the curtains, plant and radiator. The engine swaps the two screens.
  tv: { file: 'tv' }, screen_tv: { file: 'screen_tv' }, pc: { file: 'pc' }, window: { file: 'window' }, fittings: { file: 'fittings' }, strip_light: { file: 'strip_light' },
  'wear-left': { file: 'wear-left' }, 'wear-right': { file: 'wear-right' }, 'wear-floor': { file: 'wear-floor' },
  bookcase: { file: 'bookcase' }, hangings: { file: 'hangings' }, toy_lamp: { file: 'toy_lamp' }, bed: { file: 'bed' },
  print_logo: { file: 'logo', print: true, sharp: 'logo' }, // the Proposales logo. 'logo-plain' in both places takes it away
  cereal: { file: 'cereal-small', print: true, sharp: 'cereal' },
  book: { file: 'book_1-small', print: true }, book_1: { file: 'book_1-small', print: true, sharp: 'book_1' }, book_2: { file: 'book_2-small', print: true, sharp: 'book_2' }, book_3: { file: 'book_3-small', print: true, sharp: 'book_3' }, book_4: { file: 'book_4-small', print: true, sharp: 'book_4' },
  print_figurines: { file: 'figurines-small', print: true, sharp: 'figurines' }, print_diplomas: { file: 'diplomas', print: true }, print_calendar: { file: 'calendar', print: true },
  print_flap: { file: 'flap', print: true }, print_sticker: { file: 'sticker', print: true }, print_cv: { file: 'cv', print: true },
}

type Lit = MeshLambertMaterial | MeshStandardMaterial

/** Surfaces that give light and take none, and how strongly. The strip light is always on. */
const GLOWS: Record<string, number> = { screen_tv: .85, strip_light: 1.05, toy_lamp: .7 }

/** What new plastic mirrors: a dull room with a window to one side and the strip light above. */
function mirror(renderer: WebGLRenderer): Texture {
  const s = new Scene(), pm = new PMREMGenerator(renderer), was = renderer.autoClear; s.background = new Color(GLOSS.room)
  for (const [colour, k, w, h, x, y, z] of GLOSS.lights) { const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(colour).multiplyScalar(k), side: DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m) }
  renderer.autoClear = true
  const t = pm.fromScene(s, GLOSS.blur).texture
  renderer.autoClear = was; pm.dispose()
  return t
}
/** Three lets the even light of the room shine back from smooth plastic as a haze, which turns black into grey. Only the picture in `mirror` may. */
const clear: Material['onBeforeCompile'] = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', 'radiance = vec3(0.);\n#include <lights_fragment_maps>') }
/** Clean colours that come from the model, or one print, under a hard shine. */
const SHINY = ['gloss', 'print_logo']

export function createAssets(renderer: WebGLRenderer) {
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy()
  let reflection: Texture | undefined
  const cache = new Map<string, Lit>(), sharps = new Map<string, { material: Lit; ready: Promise<void> }>()
  const jobs: Promise<unknown>[] = []
  let done = 0, mark = [0, 0]
  const job = <T>(p: Promise<T>) => { jobs.push(p.then(() => { done++ })); return p }

  async function texture(file: string, print?: boolean) {
    const t = await new TextureLoader().loadAsync(`/textures/${print ? 'print/' : ''}${file.includes('.') ? file : file + '.png'}`)
    t.flipY = false; t.colorSpace = SRGBColorSpace
    return t
  }

  function material(name: string, vertexColors = true): Lit {
    const key = `${name}|${vertexColors}`, hit = cache.get(key)
    if (hit) return hit
    const s = SURFACES[name], wear = name.startsWith('wear-')
    const m: Lit = SHINY.includes(name) ? new MeshStandardMaterial({ name, vertexColors, roughness: GLOSS.roughness, envMap: reflection ??= mirror(renderer), envMapIntensity: GLOSS.shine }) : new MeshLambertMaterial({ name, vertexColors, side: ['cereal', 'chair', 'print_cv', 'mat', 'mat_border'].includes(name) ? DoubleSide : 0 })
    if (m instanceof MeshStandardMaterial) m.onBeforeCompile = clear
    if (wear) { m.visible = false; m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2 }
    if (GLOWS[name]) m.color.set('#0c0e0b')
    cache.set(key, m)
    if (name === 'gloss' || name === 'screen_pc') return m // colours from the model; the room puts its own picture there
    if (!s) { console.warn(`No texture for material "${name}"`); return m }
    job(texture(s.file, s.print).then(t => {
      t.magFilter = NearestFilter; t.minFilter = s.print ? LinearMipmapLinearFilter : NearestMipmapLinearFilter // print keeps its letters when shrunk
      if (s.tile) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.setScalar(1 / s.tile) }
      t.needsUpdate = true; m.map = t; m.visible = true; m.needsUpdate = true
      if (GLOWS[name]) { m.emissive.set('#fff'); m.emissiveMap = t; m.emissiveIntensity = GLOWS[name] }
    }, () => console.warn(`Missing texture for "${name}"`)))
    return m
  }

  /** Whether a surface has been drawn yet. */
  const has = (name: string) => name in SURFACES

  /** The same material for the hand: full-size print, smooth filtering. Shows the small print until the big one is in. */
  function sharp(from: Material) {
    const hit = sharps.get(from.uuid)
    if (hit) return hit
    const m = (from as Lit).clone(), file = SURFACES[from.name]?.sharp
    m.onBeforeCompile = from.onBeforeCompile // a clone leaves it out
    if (!GLOWS[from.name]) m.color.set('#fff') // the hand has its own light
    const ready = !file ? Promise.resolve() : texture(file, true).then(t => {
      t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.anisotropy = maxAnisotropy
      t.needsUpdate = true; m.map = t; m.needsUpdate = true
    }, () => console.warn(`Missing sharp print "${file}"`))
    const made = { material: m, ready }
    sharps.set(from.uuid, made)
    return made
  }

  /** Loads a prop, or returns `standIn()` when the file can't be had, so the room still opens. */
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
      console.warn(`missing model ${name}.glb`)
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
  return { material, has, sharp, model, ready, count, percent }
}
export type Assets = ReturnType<typeof createAssets>
