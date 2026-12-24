import { CanvasTexture, CustomToneMapping, DoubleSide, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshLambertMaterial, NoToneMapping, PlaneGeometry, ShaderChunk, SRGBColorSpace, type Material, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three'
import { DECAL } from '../render/pipeline'
import { LEAF, ROOM } from '../render/style'

const FINE = 5 // the layer of what is drawn once more at full resolution
/** What the last pass of the room picture does to colours, for ordinary materials: greyer, soft where it is bright, and dimmed. */
ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', /* glsl */`vec3 CustomToneMapping( vec3 c ) {
  c = mix(c, vec3(dot(c, vec3(.2126, .7152, .0722))), ${ROOM.fade.toFixed(3)});
  return toneMappingExposure * mix(c, .7 + .3 * (1. - exp(-(c - .7) / .3)), step(.7, c));
}`)

/** The calendar's paper: what is on it, the page that turns, and the full resolution it gets when you stand in front of it, so the pen can be read. */
export function createLeaf(renderer: WebGLRenderer, calm: boolean) {
  const picture = () => {
    const c = document.createElement('canvas'), t = new CanvasTexture(c); c.width = 1024; c.height = 1536
    t.flipY = false; t.colorSpace = SRGBColorSpace; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = renderer.capabilities.getMaxAnisotropy()
    return { map: t, copy(from: CanvasImageSource) { c.getContext('2d')!.drawImage(from, 0, 0, c.width, c.height); t.needsUpdate = true } }
  }
  const sheet = picture(), over = picture()
  const { w, h, r, time } = LEAF, geometry = new PlaneGeometry(w, h, 1, 40), p = geometry.attributes.position, uv = geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
  const front = new Mesh(geometry, new MeshLambertMaterial({ map: over.map })), rear = new Mesh(geometry, new MeshLambertMaterial({ color: LEAF.back, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }))
  front.add(rear); front.visible = false; front.traverse(o => { o.layers.set(DECAL); o.layers.enable(FINE) }) // never in the way of a finger
  let turning: { by: 1 | -1; at: number; then: () => void } | null = null, hung: Object3D | null = null

  /** The page at t: 0 flat on the wall, 1 gone over the top. It rolls from its lower edge round a bend of radius r, and what has passed the bend lies in front of the rest. */
  function bend(t: number) {
    const fold = h - t * (h * 1.5 + Math.PI * r)
    for (let i = 0; i < p.count; i++) {
      const s = h * uv.getY(i), past = s - fold, a = past / r // s: how far down the page
      const [down, out] = past <= 0 ? [s, 0] : a < Math.PI ? [fold + r * Math.sin(a), r * (1 - Math.cos(a))] : [fold - past + Math.PI * r, 2 * r]
      p.setY(i, h / 2 - down); p.setZ(i, out)
    }
    p.needsUpdate = true; geometry.computeVertexNormals(); geometry.computeBoundingSphere()
  }
  const finish = () => { turning?.then(); turning = null; front.visible = false }

  return {
    /** Puts the picture on the model's paper and the page that turns in front of it. */
    hang(o: Object3D, paper: Material, scene: Scene) {
      hung = o; (paper as MeshLambertMaterial).map = sheet.map
      front.position.copy(o.position).setZ(o.position.z + .024); front.rotation.z = -.021; // as crooked as it hangs
      scene.add(front)
    },
    /** A new picture. `by` 1 lifts the page that hangs there away from it, -1 lays it over that page, 0 only swaps. */
    show(from: CanvasImageSource, by: -1 | 0 | 1) {
      finish()
      if (calm || !by || !hung) return sheet.copy(from)
      over.copy(by > 0 ? sheet.map.image : from)
      if (by > 0) sheet.copy(from)
      turning = { by, at: 0, then: () => { if (by < 0) sheet.copy(over.map.image) } }
      front.visible = true; bend(by > 0 ? 0 : 1)
    },
    /** True while the page moves. */
    tick(dt: number) {
      if (!turning) return false
      turning.at += dt / time
      if (turning.at >= 1) finish(); else { const k = turning.at ** 2 * (3 - 2 * turning.at); bend(turning.by > 0 ? k : 1 - k) }
      return true
    },
    /** For tests: what hangs there, and whether its page is on the move. */
    picture: () => sheet.map.image as HTMLCanvasElement, turning: () => !!turning,
    /** Draws the calendar, or another paper thing on a wall, again over the room picture, in the screen's own pixels. Nothing ever stands in front of it. */
    sharp(scene: Scene, camera: PerspectiveCamera, names: string[], dim = 1) {
      for (const n of names) scene.getObjectByName(n)?.traverse(o => o.layers.enable(FINE)); scene.traverse(o => { if ('isLight' in o) o.layers.enable(FINE) }); camera.layers.set(FINE)
      renderer.toneMapping = CustomToneMapping; renderer.toneMappingExposure = dim // as dark as the room behind something held
      renderer.setRenderTarget(null); renderer.clearDepth(); renderer.render(scene, camera)
      renderer.toneMapping = NoToneMapping
    },
  }
}
export type Leaf = ReturnType<typeof createLeaf>
