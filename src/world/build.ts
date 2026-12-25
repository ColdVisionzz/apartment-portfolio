import { DECAL } from '../render/pipeline'
import { BoxGeometry, BufferAttribute, CanvasTexture, Mesh, MeshBasicMaterial, MeshLambertMaterial, NearestFilter, PlaneGeometry, type Material, type Object3D } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type Shade = (x: number, y: number) => number

/** Flat panel, origin top left in its own space, UVs in metres and y down (`unit`: 0..1 instead).
 *  `shade` gives the baked darkness per vertex, 0..1, from metres right and down. */
export function panel(w: number, h: number, mat: Material, shade: Shade = () => 1, unit = false, step = .15, stepX = step) {
  const g = new PlaneGeometry(w, h, Math.ceil(w / stepX), Math.ceil(h / step)), p = g.attributes.position, uv = g.attributes.uv
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + w / 2, y = h / 2 - p.getY(i)
    uv.setXY(i, unit ? x / w : x, unit ? y / h : y)
    col.fill(shade(x, y), i * 3, i * 3 + 3)
  }
  g.setAttribute('color', new BufferAttribute(col, 3))
  return new Mesh(g, mat)
}

/** Textured box with UVs in metres, resting on y = 0. */
export function block(w: number, h: number, d: number, mat: Material, name = '', shade = 1) {
  const g = new BoxGeometry(w, h, d), uv = g.attributes.uv, n = g.attributes.normal
  for (let i = 0; i < uv.count; i++) {
    const sx = Math.abs(n.getX(i)) > .5 ? d : w, sy = Math.abs(n.getY(i)) > .5 ? d : h
    uv.setXY(i, uv.getX(i) * sx, (1 - uv.getY(i)) * sy)
  }
  g.setAttribute('color', new BufferAttribute(new Float32Array(uv.count * 3).fill(shade), 3))
  g.translate(0, h / 2, 0)
  const m = new Mesh(g, mat); m.name = name
  return m
}

/** Joins the meshes under `root` that share a material, to save draw calls. Those named in `keep`, and empties, stay as they are. */
export function join<T extends Object3D>(root: T, keep: string[] = []): T {
  root.updateWorldMatrix(true, true)
  const by = new Map<Material, Mesh[]>(), home = root.matrixWorld.clone().invert()
  root.traverse(o => { if (o instanceof Mesh && !Array.isArray(o.material) && !keep.includes(o.name)) by.set(o.material, [...by.get(o.material) ?? [], o]) })
  for (const [mat, all] of by) {
    if (all.length < 2 || all.some(m => m.children.length)) continue
    const g = mergeGeometries(all.map(m => m.geometry.clone().applyMatrix4(home.clone().multiply(m.matrixWorld))))
    if (!g) continue
    all.forEach(m => m.removeFromParent()); root.add(new Mesh(g, mat))
  }
  return root
}

/** Darkening towards an edge: `d` metres from it, fading out over `reach`. */
export const edge = (d: number, reach: number, amount: number) => 1 - amount * Math.max(0, 1 - d / reach) ** 2

/** Stains and shadows: seen, but never picked. */
export const decal = <T extends Mesh>(m: T) => { m.layers.set(DECAL); return m }

let blobMap: CanvasTexture | undefined
/** Joins shadows that come and go together. They share the look of the first. */
export function pool(all: Mesh[]) {
  return decal(new Mesh(mergeGeometries(all.map(m => { m.updateMatrix(); return m.geometry.applyMatrix4(m.matrix) })), all[0].material))
}

/** The same for shadows of things that leave one at a time: `userData.shades` shows or hides those of one of them, still in a single draw call. */
export function shades(all: [id: string, of: Mesh[]][]) {
  const m = pool(all.flatMap(([, of]) => of)), index = m.geometry.index!, whole = index.array.slice(), at = new Map<string, [number, number]>()
  let n = 0
  for (const [id, of] of all) { const start = n; for (const o of of) n += o.geometry.index!.count; at.set(id, [start, n]) }
  m.userData.shades = (id: string, on: boolean) => {
    const [from, to] = at.get(id) ?? [0, 0]
    if (from === to) return
    for (let i = from; i < to; i++) index.setX(i, on ? whole[i] : 0)
    index.needsUpdate = true
  }
  m.userData.shaded = () => Object.fromEntries([...at].map(([id, [from, to]]) => [id, Array.from({ length: to - from }, (_, i) => index.getX(from + i)).some(Boolean)]))
  return m
}

/** Dust on a board of w x d metres, with a clean ring round the foot of everything standing on it. `feet` are metres from the middle, and the radius. */
export function dust(w: number, d: number, feet: [x: number, y: number, r: number][]) {
  const k = 256, c = document.createElement('canvas'), g = c.getContext('2d')!
  c.width = Math.round(w * k); c.height = Math.round(d * k)
  const img = g.createImageData(c.width, c.height)
  for (let i = 0; i < c.width * c.height; i++) {
    const x = (i % c.width + .5) / k - w / 2, y = (Math.floor(i / c.width) + .5) / k - d / 2
    const off = Math.min(...feet.map(([fx, fy, r]) => Math.hypot(x - fx, y - fy) - r)) // metres outside the nearest foot
    const grain = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1
    img.data.set([255, 255, 255, 255 * (off < .003 ? 0 : off < .011 ? .62 : .26 + .16 * grain)], i * 4)
  }
  g.putImageData(img, 0, 0)
  const map = new CanvasTexture(c); map.magFilter = NearestFilter
  const m = decal(new Mesh(new PlaneGeometry(w, d), new MeshLambertMaterial({ map, color: '#c9c0a8', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })))
  m.rotation.x = -Math.PI / 2
  return m
}

/** Blob shadow lying on a surface: a rounded box that fades at the rim. */
export function blob(w: number, d: number, strength: number) {
  if (!blobMap) {
    const n = 24, c = document.createElement('canvas'), g = c.getContext('2d')!, img = g.createImageData(n, n)
    c.width = c.height = n
    for (let i = 0; i < n * n; i++) {
      const x = Math.abs((i % n + .5) / n * 2 - 1), y = Math.abs((Math.floor(i / n) + .5) / n * 2 - 1)
      img.data[i * 4 + 3] = 255 * Math.min(1, Math.max(0, 1 - (x ** 4 + y ** 4) ** .25) * 2.2)
    }
    g.putImageData(img, 0, 0)
    blobMap = new CanvasTexture(c); blobMap.magFilter = NearestFilter
  }
  const m = decal(new Mesh(new PlaneGeometry(w, d), new MeshBasicMaterial({ map: blobMap, color: '#0b0d07', transparent: true, opacity: strength, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })))
  m.rotation.x = -Math.PI / 2
  return m
}
