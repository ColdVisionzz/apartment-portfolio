import { Color, DoubleSide, HalfFloatType, LinearMipmapNearestFilter, Matrix4, MeshBasicMaterial, NearestFilter, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import type { Screen } from '../world/screen'
import { OUTLINE, PIXELS } from './style'

/** Something with a line round it: its colour, and how strongly it shows, 0 to 1. */
export type Glow = { objects: Object3D[]; colour: string; level: number }
const MOST = 16 // things that can glow at once, plus one
/** How far it is from `p` along `d` to the walls of the room, in metres. */
const depth = (p: Vector3, d: Vector3) => Math.min(...([['x', -2.3, 2.3], ['y', 0, 2.5], ['z', 0, 6]] as const).map(([k, a, b]) => (d[k] > 1e-6 ? (b - p[k]) / d[k] : d[k] < -1e-6 ? (a - p[k]) / d[k] : Infinity)))

/** Layer 0: solid things, which pick and hide each other. 1: stains and blob shadows. 2: what the outline is drawn round. 3: the computer's glass, drawn once more at full resolution. 4: in nobody's picture. */
export const DECAL = 1, LIT = 2, GLASS = 3, HIDDEN = 4

const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'

// Room at low resolution, then one pass at full resolution: whole-pixel upscale, exposure, soft shoulder,
// sRGB, ordered dither, scanlines. Three skips its own sRGB step for render targets and raw ShaderMaterials.
export function createPipeline(renderer: WebGLRenderer, plain: boolean, calm: boolean) {
  const room = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, stencilBuffer: true })
  const mask = new WebGLRenderTarget(1, 1, { minFilter: LinearMipmapNearestFilter, magFilter: NearestFilter, generateMipmaps: true, samples: 4 })
  const lines = new WebGLRenderTarget(1, 1, { minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false })
  const size = new Vector2()
  let scale = 1
  const finish = new ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      map: { value: room.texture }, scale: { value: 1 }, offset: { value: new Vector2() }, glue: { value: new Vector2() }, dim: { value: 1 }, fade: { value: 0 },
      levels: { value: 2 ** PIXELS.bits - 1 }, dither: { value: plain ? 0 : PIXELS.dither }, scan: { value: plain ? 0 : PIXELS.scanlines },
    },
    vertexShader,
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform float scale, dim, levels, dither, scan, fade; uniform vec2 offset, glue;
      float bayer2(vec2 p){ p = mod(floor(p), 2.); return p.x * 2. + p.y * 3. - p.x * p.y * 4.; }
      void main(){
        vec2 px = floor((gl_FragCoord.xy + offset) / scale), grain = px - glue; // the grain moves with the picture
        vec3 c = texelFetch(map, ivec2(px), 0).rgb;
        c = mix(c, vec3(dot(c, vec3(.2126, .7152, .0722))), fade);
        c = mix(c, .7 + .3 * (1. - exp(-(c - .7) / .3)), step(.7, c)) * dim;
        c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
        float b = (bayer2(grain) * 4. + bayer2(grain / 2.) + .5) / 16. - .5;
        c = floor(c * levels + b * dither + .5) / levels;
        gl_FragColor = vec4(c * (1. - scan * mod(floor(gl_FragCoord.y / scale), 2.)), 1.);
      }`,
  })
  const srgb = (hex: string) => { const c = new Color(hex); return c.convertLinearToSRGB() }
  const line = new ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { map: { value: mask.texture }, width: { value: 1 }, edge: { value: 1 }, edgeAlpha: { value: OUTLINE.edgeAlpha }, inset: { value: 1 }, lod: { value: 2 } },
    vertexShader,
    // The mask holds coverage in red and which thing it is in green; nearer things have the higher number, and their line wins.
    // Distance to the silhouette, inside and out. The mask is antialiased and its coverage moves the distance by
    // part of a pixel, so slanted lines don't step. The line starts `inset` inside, over the blocky rim of the room picture.
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform float width, edge, edgeAlpha, inset, lod;
      // The mip says how much is lit around a pixel. A corner that pokes through its neighbour is only a speck, and doesn't count.
      // Its number, or 0 where two things share the pixel: their average is a third thing's number, but then blue doesn't fit it.
      float whose(ivec2 q){ vec3 m = texelFetch(map, clamp(q, ivec2(0), textureSize(map, 0) - 1), 0).rgb; vec2 n = m.gb / max(m.r, .001) * ${MOST}.; float id = floor(n.x + .5); return max(abs(n.x - id), abs(n.y - mod(id * 7., ${MOST}.))) < .3 ? id : 0.; }
      vec2 at(ivec2 q){
        float id = whose(q), r = texelFetch(map, q, 0).r;
        if (id == 0. && r > 0.) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) id = max(id, whose(q + ivec2(x, y))); // the nearer of the two
        return vec2(r * step(.27, textureLod(map, (vec2(q) + .5) / vec2(textureSize(map, 0)), lod).r), id);
      }
      void main(){
        ivec2 p = ivec2(gl_FragCoord.xy), top = textureSize(map, 0) - 1;
        // Nothing but wall, or nothing but the thing itself, for 16 pixels around: no line here.
        ivec2 far = ivec2(textureSize(map, 4)) - 1; vec2 low = vec2(1.), high = vec2(0.);
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 m = texelFetch(map, clamp(p / 16 + ivec2(x, y), ivec2(0), far), 4).rg; low = min(low, m); high = max(high, m); }
        if (high.r == 0. || (low.r == 1. && low.g == high.g)) { gl_FragColor = vec4(0.); return; }
        vec2 me = at(p); float own = me.r > .5 ? me.g : 0.;
        float outside = 99., inside = 99., sure = 99., other = 0.; int r = int(ceil(width + edge)) + 1;
        for (int y = -r; y <= r; y++) for (int x = -r; x <= r; x++) {
          vec2 q = at(clamp(p + ivec2(x, y), ivec2(0), top)); float l = length(vec2(x, y));
          if (q.r > .01 && (own == 0. || (q.r > .5 && q.g > own))) { outside = min(outside, l + .5 - q.r); if (q.r > .3 && l < sure) { sure = l; other = q.g; } }
          else if (own > 0. && (q.r < .99 || q.g < own)) inside = min(inside, l - .5 + (q.g == own ? q.r : 0.));
        }
        float d = (other > 0. ? outside : -inside) + inset, id = other > 0. ? other : own;
        float start = clamp(d + .5, 0., 1.), inner = clamp(width - d + .5, 0., 1.), outer = clamp(width + edge - d + .5, 0., 1.) * edgeAlpha;
        gl_FragColor = id > 0. ? vec4(inner, max(inner, outer) * start, id / ${MOST}., 1.) : vec4(0.);
      }`,
  })
  /** Colours the lines and lays them over the picture. */
  const paint = new ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: true,
    uniforms: { map: { value: lines.texture }, edgeColour: { value: srgb(OUTLINE.edgeColour) }, colours: { value: Array.from({ length: MOST }, () => new Color()) }, levels: { value: Array<number>(MOST).fill(0) } },
    vertexShader,
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform vec3 edgeColour, colours[${MOST}]; uniform float levels[${MOST}];
      void main(){ vec4 l = texelFetch(map, ivec2(gl_FragCoord.xy), 0); int id = int(l.b * ${MOST}. + .5); if (id == 0) discard; gl_FragColor = vec4(mix(edgeColour, colours[id], l.r), l.g * levels[id]); }`,
  })
  const quad = new FullScreenQuad(finish)
  const black = new MeshBasicMaterial({ color: 0, side: DoubleSide }), tags = Array.from({ length: MOST }, (_, i) => new MeshBasicMaterial({ color: new Color().setRGB(1, i / MOST, i * 7 % MOST / MOST), side: DoubleSide }))
  let drawn = '' // what `lines` shows
  renderer.autoClear = false; renderer.info.autoReset = false

  // ---------- movement in fractions of a room pixel ----------
  // A coarse picture can only move in whole big pixels, which looks jerky at any speed. So the room is drawn with its grid moved along
  // with what is in the middle of the picture, and the scaled-up picture is shifted back by what is left over, in screen pixels.
  const phase = new Vector2(), eye = new Vector3(), gaze = new Vector3(), lens = new Matrix4(), was = new Matrix4(), then = new Vector3()
  let known = false
  function follow(camera: PerspectiveCamera) {
    lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (known && !calm) {
      const x = then.copy(gaze).applyMatrix4(was), dx = -x.x, dy = -x.y
      x.copy(gaze).applyMatrix4(lens)
      const mx = (x.x + dx) * size.x / 2 / scale, my = (x.y + dy) * size.y / 2 / scale
      if (x.z < 1 && Math.hypot(mx, my) < 60) phase.set(phase.x + mx, phase.y + my) // further is a cut
    }
    was.copy(lens); known = true
    camera.getWorldDirection(gaze); camera.getWorldPosition(eye); gaze.multiplyScalar(Math.min(8, Math.max(.3, depth(eye, gaze)))).add(eye)
    const part = (v: number) => Math.min(scale - 1, Math.floor((-v - Math.floor(-v)) * scale))
    finish.uniforms.offset.value.set(part(phase.x), part(phase.y)); finish.uniforms.glue.value.set(Math.ceil(phase.x) % 4, Math.ceil(phase.y) % 4)
  }

  function draw(scene: Scene, camera: PerspectiveCamera, front?: Scene, back = 0) {
    camera.layers.set(0); camera.layers.enable(DECAL)
    follow(camera)
    const { x, y } = finish.uniforms.offset.value, was = camera.view && { ...camera.view }, wide = size.x + scale, tall = size.y + scale
    camera.setViewOffset(size.x, size.y, -x, (was?.enabled ? was.offsetY / was.fullHeight * size.y : 0) + y - scale, wide, tall)
    renderer.setRenderTarget(room); renderer.clear(); renderer.render(scene, camera)
    if (front) {
      renderer.clearDepth(); camera.position.z -= back; camera.updateMatrixWorld(); renderer.render(front, camera)
      camera.position.z += back; camera.updateMatrixWorld()
    }
    if (was?.enabled) camera.setViewOffset(was.fullWidth, was.fullHeight, was.offsetX, was.offsetY, was.width, was.height); else camera.clearViewOffset()
  }

  return {
    /** A cut to another place: the grid starts afresh. */
    cut() { phase.set(0, 0); known = false },
    /** How far the picture is shifted, in device pixels, and how far it has moved, in room pixels. For tests. */
    shift: () => ({ scale, x: finish.uniforms.offset.value.x as number, y: finish.uniforms.offset.value.y as number, phase: phase.toArray() }),
    /** Room pixels, and how many device pixels each one covers. */
    resize(w: number, h: number, k: number, dpr: number) {
      scale = k; size.set(w * k, h * k)
      room.setSize(w + 1, h + 1); mask.setSize(w * k, h * k); lines.setSize(w * k, h * k); drawn = '' // one spare row and column, for the shift
      finish.uniforms.scale.value = k; line.uniforms.width.value = OUTLINE.width * dpr; line.uniforms.edge.value = OUTLINE.edge * dpr; line.uniforms.inset.value = k / 2; line.uniforms.lod.value = dpr > 1.4 ? 3 : 2
    },
    /** `front` is a second scene in front of the first, seen from `back` metres nearer its origin: the stairwell, while the door is open. */
    room(scene: Scene, camera: PerspectiveCamera, fade: number, dim: number, front?: Scene, back = 0) {
      renderer.info.reset()
      draw(scene, camera, front, back)
      finish.uniforms.fade.value = plain ? 0 : fade; finish.uniforms.dim.value = dim
      quad.material = finish; renderer.setRenderTarget(null); quad.render(renderer)
    },
    /** The same picture of the room once more, when only the lines have changed. */
    again() { renderer.info.reset(); quad.material = finish; renderer.setRenderTarget(null); quad.render(renderer) },
    /** The computer's glass again, at full resolution, wherever the room picture shows it. Its edge keeps the room's pixels. */
    sharp(scene: Scene, camera: PerspectiveCamera, glass: Object3D, { uniforms: u }: Screen) {
      glass.layers.enable(GLASS); camera.layers.set(GLASS)
      u.sharp.value = 1; u.room.value = room.texture; u.scale.value = scale; u.offset.value.copy(finish.uniforms.offset.value); u.dim.value = finish.uniforms.dim.value; u.fade.value = finish.uniforms.fade.value
      renderer.setRenderTarget(null); renderer.clearDepth(); renderer.render(scene, camera)
      u.sharp.value = 0; u.room.value = null
    },
    /** Lines round things, the furthest first. `area` is their box in device pixels from the bottom left: only that part is drawn.
     *  While `key` stays the same nothing has moved, so the lines are only coloured again. */
    outline(scene: Scene, camera: PerspectiveCamera, glows: Glow[], area: { x: number; y: number; width: number; height: number }, key: string) {
      const pad = Math.ceil(line.uniforms.width.value + line.uniforms.edge.value) + 2 + scale + 16 // 16: the mip the shader looks at
      const x = Math.max(0, Math.floor(area.x) - pad), y = Math.max(0, Math.floor(area.y) - pad), w = Math.min(size.x, Math.ceil(area.x + area.width) + pad) - x, h = Math.min(size.y, Math.ceil(area.y + area.height) + pad) - y
      if (w <= 0 || h <= 0) return
      const cut = (on: boolean) => { renderer.setScissorTest(on); if (on) renderer.setScissor(x, y, w, h) }
      if (key !== drawn) {
        drawn = key
        const clear = renderer.getClearColor(new Color()), alpha = renderer.getClearAlpha()
        renderer.setClearColor(0, 0); renderer.setRenderTarget(lines); renderer.clear(); renderer.setRenderTarget(mask); renderer.clear(); renderer.setClearColor(clear, alpha)
        // The same lens, cut down to the area: same pixels, and three leaves out everything beside it.
        const was = camera.view && { ...camera.view }, shift = was?.enabled ? was.offsetY / was.fullHeight : 0
        camera.setViewOffset(size.x, size.y, x, shift * size.y + size.y - y - h, w, h); mask.viewport.set(x, y, w, h); renderer.setRenderTarget(mask)
        const each = (g: Glow, layer: number) => g.objects.forEach(o => o.traverse(o => o.layers.set(layer)))
        glows.forEach(g => each(g, HIDDEN))
        camera.layers.set(0); scene.overrideMaterial = black; renderer.render(scene, camera) // everything else, for what hides it
        camera.layers.set(LIT)
        glows.forEach((g, i) => { each(g, LIT); scene.overrideMaterial = tags[i + 1]; renderer.render(scene, camera); each(g, 0) })
        scene.overrideMaterial = null
        mask.viewport.set(0, 0, size.x, size.y)
        if (was?.enabled) camera.setViewOffset(was.fullWidth, was.fullHeight, was.offsetX, was.offsetY, was.width, was.height); else camera.clearViewOffset()
        lines.scissorTest = true; lines.scissor.set(x, y, w, h); renderer.setRenderTarget(lines)
        quad.material = line; quad.render(renderer); lines.scissorTest = false
      }
      glows.forEach((g, i) => { paint.uniforms.colours.value[i + 1].copy(srgb(g.colour)); paint.uniforms.levels.value[i + 1] = g.level })
      renderer.setRenderTarget(null); cut(true)
      quad.material = paint; quad.render(renderer); cut(false)
    },
  }
}
