import {
  Color, DoubleSide, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, NearestFilter, NearestMipmapLinearFilter,
  PlaneGeometry, PMREMGenerator, RepeatWrapping, Scene, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector4, type Material, type Object3D, type Texture, type WebGLRenderer,
} from 'three'
import { GLOSS, HIGHLIGHT, INK, PRINT, STRENGTH } from '../render/style'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

// Material name -> texture. `tile` is metres per repeat (1 UV unit = 1 m). No tile = unique 0..1 UVs.
// `held` is the big print, loaded only when the object is picked up.
type Surface = { file: string; tile?: number; print?: true; held?: string }
const SURFACES: Record<string, Surface> = {
  laminate: { file: 'laminate', tile: .5 }, plastic: { file: 'plastic', tile: .5 }, steel: { file: 'steel', tile: .5 },
  edging: { file: 'edging', tile: .5 }, chair: { file: 'chair', tile: .5 }, frame: { file: 'frame', tile: .5 }, chipboard: { file: 'chipboard', tile: .25 },
  mat: { file: 'mat', tile: .6 }, mat_border: { file: 'mat_border', tile: .5 }, lamp: { file: 'lamp', tile: .25 }, mug: { file: 'mug', tile: .25 }, screen: { file: 'screen', tile: .5 },
  wallpaper: { file: 'wallpaper', tile: 1.06 }, lino: { file: 'lino', tile: 1 }, ceiling: { file: 'ceiling', tile: 1.2 },
  'stairwell-floor': { file: 'stairwell-floor', tile: .5 }, 'stairwell-wall': { file: 'stairwell-wall', tile: 2.6 }, door_front: { file: 'door' },
  'wear-room': { file: 'wear-room' }, 'wear-desk': { file: 'wear-desk' }, 'wear-stairwell': { file: 'wear-stairwell' }, 'wear-frame': { file: 'wear-frame' },
  // One picture per prop, unique UVs. `tv` also covers the stand, `window` the curtains, plant and radiator. The engine paints the two screens.
  tv: { file: 'tv' }, pc: { file: 'pc' }, window: { file: 'window' }, fittings: { file: 'fittings' }, strip_light: { file: 'strip_light' },
  'wear-left': { file: 'wear-left' }, 'wear-right': { file: 'wear-right' }, 'wear-floor': { file: 'wear-floor' },
  bookcase: { file: 'bookcase' }, hangings: { file: 'hangings' }, toy_lamp: { file: 'toy_lamp' }, bed: { file: 'bed' },
  print_logo: { file: 'logo', print: true, held: 'logo' }, // the Proposales logo. 'logo-plain' in both places takes it away
  cereal: { file: 'cereal-small', print: true, held: 'cereal' },
  book_1: { file: 'book_1-small', print: true, held: 'book_1' }, book_2: { file: 'book_2-small', print: true, held: 'book_2' }, book_3: { file: 'book_3-small', print: true, held: 'book_3' }, book_4: { file: 'book_4-small', print: true, held: 'book_4' },
  print_figurines: { file: 'figurines-small', print: true, held: 'figurines' }, print_player: { file: 'player-small', print: true, held: 'player' }, print_door: { file: 'door-small', print: true, held: 'door' }, print_diplomas: { file: 'diplomas', print: true },
  noticeboard: { file: 'noticeboard' }, print_noticeboard: { file: 'noticeboard', print: true }, print_flyer: { file: 'flyer', print: true }, print_ad: { file: 'ad.webp', print: true },
  print_flap: { file: 'flap', print: true }, print_sticker: { file: 'sticker', print: true }, print_cv: { file: 'cv', print: true },
  print_cv_page: { file: 'cv_page-small', print: true, held: 'cv_page' }, print_cv_back: { file: 'cv_back', print: true, held: 'cv_back' },
}

type Lit = MeshLambertMaterial | MeshStandardMaterial

/** Surfaces that give light and take none, and how strongly. The strip light is always on. */
const GLOWS: Record<string, number> = { strip_light: 1.05, toy_lamp: .7 }

/** What new plastic mirrors: a dull room with a window to one side and the strip light above. */
function mirror(renderer: WebGLRenderer): Texture {
  const s = new Scene(), pm = new PMREMGenerator(renderer), was = renderer.autoClear; s.background = new Color(GLOSS.room)
  for (const [colour, k, w, h, x, y, z] of GLOSS.lights) { const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(colour).multiplyScalar(k), side: DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m) }
  renderer.autoClear = true
  const t = pm.fromScene(s, GLOSS.blur).texture
  renderer.autoClear = was; pm.dispose()
  return t
}
/** What the shaders need for a highlight: `tint` is the colour, and how strongly, 0 to 1. Its own texture and shading still show. */
export const TINT = /* glsl */`
  uniform vec4 tint;
  vec3 tinted(vec3 c, float much){ return mix(c, tint.rgb * mix(${HIGHLIGHT.dark.toFixed(3)}, ${HIGHLIGHT.light.toFixed(3)}, min(1., dot(c, vec3(.2126, .7152, .0722)))), tint.a * much * ${HIGHLIGHT.colour.toFixed(3)}) * (1. + ${HIGHLIGHT.lift.toFixed(3)} * tint.a * much); }
`
/** Print is looked at PRINT.looks x PRINT.looks times inside each of the room's pixels, each look as fine as the space between two. One look through the usual
 *  mipmaps takes in the neighbours too, and blurs small letters. The looks are averaged as the eye sees them, not as light, which would turn thin black strokes grey. */
const LOOKS = /* glsl */`
  #ifdef USE_MAP
    vec2 across = dFdx(vMapUv), down = dFdy(vMapUv); vec4 seen = vec4(0.);
    for (int i = 0; i < ${PRINT.looks}; i++) for (int j = 0; j < ${PRINT.looks}; j++) {
      vec4 t = texture2D(map, vMapUv + across * ((float(i) + .5) / ${PRINT.looks}. - .5) + down * ((float(j) + .5) / ${PRINT.looks}. - .5), ${(-Math.log2(PRINT.looks)).toFixed(3)});
      seen += vec4(sqrt(t.rgb) * t.a, t.a);
    }
    vec3 ink = seen.rgb / max(seen.a, .001); diffuseColor *= vec4(max(ink * ink - BLACK, 0.) / (1. - BLACK), seen.a / ${PRINT.looks ** 2}.);
  #endif`
/** Every material can take a highlight. All are built the same way, so the first one costs no new shader; what is read has one more. */
export function lightable(m: Lit) {
  const tint = { value: new Vector4(0, 0, 0, 0) } // without the numbers its strength would be 1
  const print = PRINT.on.includes(m.name), ink = INK[m.name] ?? { black: 0, dark: HIGHLIGHT.dark }
  tints.set(m, tint)
  m.customProgramCacheKey = () => `${print} ${ink.black} ${ink.dark}`
  // Three lets the even light of the room shine back from smooth plastic as a haze, which turns black into grey. Only the picture in `mirror` may.
  m.onBeforeCompile = s => {
    s.uniforms.tint = tint
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${TINT.replace(`mix(${HIGHLIGHT.dark.toFixed(3)}`, `mix(${ink.dark.toFixed(3)}`)}`).replace('#include <opaque_fragment>', 'outgoingLight = tinted(outgoingLight, 1.);\n#include <opaque_fragment>')
    if (print) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', LOOKS.replaceAll('BLACK', ink.black.toFixed(4)))
    if (m instanceof MeshStandardMaterial) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', 'radiance = vec3(0.);\n#include <lights_fragment_maps>')
  }
  return m
}
const tints = new WeakMap<Material, { value: Vector4 }>()
/** Clean colours that come from the model, or one print, under a hard shine. */
const SHINY = ['gloss', 'print_logo']

export function createAssets(renderer: WebGLRenderer) {
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy()
  let reflection: Texture | undefined
  const cache = new Map<string, Lit>(), hands = new Map<string, { material: Lit; ready: Promise<void> }>()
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
    const m: Lit = SHINY.includes(name) ? new MeshStandardMaterial({ name, vertexColors, roughness: GLOSS.roughness, envMap: reflection ??= mirror(renderer), envMapIntensity: GLOSS.shine }) : new MeshLambertMaterial({ name, vertexColors, side: ['cereal', 'chair', 'print_cv', 'mat', 'mat_border', 'print_ad'].includes(name) ? DoubleSide : 0 })
    lightable(m)
    if (wear) { m.visible = false; m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2 }
    if (GLOWS[name]) m.color.set('#0c0e0b')
    if (name === 'print_ad') { m.transparent = true; m.alphaTest = .02 } // its torn edge
    cache.set(key, m)
    if (['gloss', 'screen_pc', 'screen_tv', 'book', 'print_calendar'].includes(name)) return m // colours from the model; the room puts its own pictures on the others
    if (!s) { console.warn(`No texture for material "${name}"`); return m }
    job(texture(s.file, s.print).then(t => {
      t.magFilter = NearestFilter; t.minFilter = s.print ? LinearMipmapLinearFilter : NearestMipmapLinearFilter // print keeps its letters when shrunk
      if (s.tile) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.setScalar(1 / s.tile) }
      t.needsUpdate = true; m.map = t; m.visible = true; m.needsUpdate = true
      if (GLOWS[name]) { m.emissive.set('#fff'); m.emissiveMap = t; m.emissiveIntensity = GLOWS[name] }
    }, () => console.warn(`Missing texture for "${name}"`)))
    return m
  }

  /** Gives a thing its own copies of its materials, once their pictures are in, so that a highlight or a fade doesn't reach what shares them. */
  const own = (o: Object3D) => o.traverse(o => {
    if (!(o instanceof Mesh) || o.userData.own) return
    o.userData.own = true
    const copy = (m: Material) => { if (!tints.has(m) || m.name === 'lamp') return m; const c = lightable(m.clone() as Lit); c.userData.of = m.userData.of ?? m.uuid; return c } // the lamp's light is switched by name, and nothing else has it
    o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material)
  })
  /** Lights a thing in a colour, 0 to 1. */
  function tint(o: Object3D, colour: string, level: number, usual: [much: number, bright: number] = [1, 1]) {
    own(o)
    o.traverse(o => { if (o instanceof Mesh) for (const m of [o.material].flat() as Material[]) {
      const t = tints.get(m) ?? (m instanceof ShaderMaterial ? m.uniforms.tint as { value: Vector4 } | undefined : undefined)
      if (t) { const [much, bright] = STRENGTH[m.name] ?? usual; hue.set(colour).multiplyScalar(bright); t.value.set(hue.r, hue.g, hue.b, level * much) }
    } })
  }
  const hue = new Color()

  /** The same material for the hand: the big print, shrunk smoothly. Shows the small print until the big one is in. */
  function held(from: Material) {
    const key = from.userData.of ?? from.uuid, hit = hands.get(key)
    if (hit) return hit
    const m = lightable((from as Lit).clone()), file = SURFACES[from.name]?.held
    if (!GLOWS[from.name]) m.color.set('#fff') // the hand has its own light
    const ready = !file ? Promise.resolve() : texture(file, true).then(t => {
      t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; if (!PRINT.on.includes(from.name)) t.anisotropy = maxAnisotropy
      t.needsUpdate = true; m.map = t; m.needsUpdate = true
    }, () => console.warn(`Missing held print "${file}"`))
    const made = { material: m, ready }
    hands.set(key, made)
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
  return { material, held, own, tint, model, ready, count, percent }
}
export type Assets = ReturnType<typeof createAssets>
