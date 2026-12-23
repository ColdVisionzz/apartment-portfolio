import { Color, DoubleSide, HalfFloatType, LinearMipmapNearestFilter, MeshBasicMaterial, NearestFilter, ShaderMaterial, Vector2, WebGLRenderTarget, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import type { Screen } from '../world/screen'
import { OUTLINE, PIXELS } from './style'

/** Layer 0: solid things, which pick and hide each other. 1: stains and blob shadows. 2: what the outline is drawn round. 3: the computer's glass, drawn once more at full resolution. */
export const DECAL = 1, LIT = 2, GLASS = 3

const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'

// Room at low resolution, then one pass at full resolution: whole-pixel upscale, exposure, soft shoulder,
// sRGB, ordered dither, scanlines. Three skips its own sRGB step for render targets and raw ShaderMaterials.
export function createPipeline(renderer: WebGLRenderer, plain: boolean) {
  const room = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, stencilBuffer: true })
  const mask = new WebGLRenderTarget(1, 1, { minFilter: LinearMipmapNearestFilter, magFilter: NearestFilter, generateMipmaps: true, samples: 4 })
  const size = new Vector2()
  let scale = 1
  const finish = new ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      map: { value: room.texture }, scale: { value: 1 }, dim: { value: 1 }, fade: { value: 0 },
      levels: { value: 2 ** PIXELS.bits - 1 }, dither: { value: plain ? 0 : PIXELS.dither }, scan: { value: plain ? 0 : PIXELS.scanlines },
    },
    vertexShader,
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform float scale, dim, levels, dither, scan, fade;
      float bayer2(vec2 p){ p = mod(floor(p), 2.); return p.x * 2. + p.y * 3. - p.x * p.y * 4.; }
      void main(){
        vec2 px = floor(gl_FragCoord.xy / scale);
        vec3 c = texelFetch(map, ivec2(px), 0).rgb;
        c = mix(c, vec3(dot(c, vec3(.2126, .7152, .0722))), fade);
        c = mix(c, .7 + .3 * (1. - exp(-(c - .7) / .3)), step(.7, c)) * dim;
        c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
        float b = (bayer2(px) * 4. + bayer2(px / 2.) + .5) / 16. - .5;
        c = floor(c * levels + b * dither + .5) / levels;
        gl_FragColor = vec4(c * (1. - scan * mod(px.y, 2.)), 1.);
      }`,
  })
  const srgb = (hex: string) => { const c = new Color(hex); return c.convertLinearToSRGB() }
  const line = new ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: true,
    uniforms: { map: { value: mask.texture }, width: { value: 1 }, edge: { value: 1 }, colour: { value: srgb(OUTLINE.colour) }, edgeColour: { value: srgb(OUTLINE.edgeColour) }, edgeAlpha: { value: OUTLINE.edgeAlpha }, inset: { value: 1 }, lod: { value: 2 } },
    vertexShader,
    // Distance to the silhouette, inside and out. The mask is antialiased and its coverage moves the distance by
    // part of a pixel, so slanted lines don't step. The line starts `inset` inside, over the blocky rim of the room picture.
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform float width, edge, edgeAlpha, inset, lod; uniform vec3 colour, edgeColour;
      // The mip says how much is lit around a pixel. A corner that pokes through its neighbour is only a speck, and doesn't count.
      float lit(ivec2 q){ return texelFetch(map, q, 0).r * step(.27, textureLod(map, (vec2(q) + .5) / vec2(textureSize(map, 0)), lod).r); }
      void main(){
        ivec2 p = ivec2(gl_FragCoord.xy), top = textureSize(map, 0) - 1;
        float outside = 99., inside = 99.; int r = int(ceil(width + edge)) + 1;
        for (int y = -r; y <= r; y++) for (int x = -r; x <= r; x++) {
          ivec2 q = clamp(p + ivec2(x, y), ivec2(0), top);
          float c = lit(q), l = length(vec2(x, y));
          if (c > .01) outside = min(outside, l + .5 - c);
          if (c < .99) inside = min(inside, l - .5 + c);
        }
        float d = (lit(p) > .5 ? -inside : outside) + inset;
        float start = clamp(d + .5, 0., 1.), inner = clamp(width - d + .5, 0., 1.), outer = clamp(width + edge - d + .5, 0., 1.) * edgeAlpha;
        gl_FragColor = vec4(mix(edgeColour, colour, inner), max(inner, outer) * start);
      }`,
  })
  const quad = new FullScreenQuad(finish)
  const black = new MeshBasicMaterial({ color: 0, side: DoubleSide }), white = new MeshBasicMaterial({ color: 0xffffff, side: DoubleSide })
  renderer.autoClear = false; renderer.info.autoReset = false

  return {
    /** Room pixels, and how many device pixels each one covers. */
    resize(w: number, h: number, k: number, dpr: number) {
      scale = k; size.set(w * k, h * k)
      room.setSize(w, h); mask.setSize(w * k, h * k)
      finish.uniforms.scale.value = k; line.uniforms.width.value = OUTLINE.width * dpr; line.uniforms.edge.value = OUTLINE.edge * dpr; line.uniforms.inset.value = k / 2; line.uniforms.lod.value = dpr > 1.4 ? 3 : 2
    },
    /** `front` is a second scene in front of the first, seen from `back` metres nearer its origin: the stairwell, while the door is open. */
    room(scene: Scene, camera: PerspectiveCamera, fade: number, dim: number, front?: Scene, back = 0) {
      renderer.info.reset()
      camera.layers.set(0); camera.layers.enable(DECAL)
      renderer.setRenderTarget(room); renderer.clear(); renderer.render(scene, camera)
      if (front) {
        renderer.clearDepth(); camera.position.z -= back; camera.updateMatrixWorld(); renderer.render(front, camera)
        camera.position.z += back; camera.updateMatrixWorld()
      }
      finish.uniforms.fade.value = plain ? 0 : fade; finish.uniforms.dim.value = dim
      quad.material = finish; renderer.setRenderTarget(null); quad.render(renderer)
    },
    /** The computer's glass again, at full resolution, wherever the room picture shows it. Its edge keeps the room's pixels. */
    sharp(scene: Scene, camera: PerspectiveCamera, glass: Object3D, { uniforms: u }: Screen) {
      glass.layers.enable(GLASS); camera.layers.set(GLASS)
      u.sharp.value = 1; u.room.value = room.texture; u.scale.value = scale; u.dim.value = finish.uniforms.dim.value; u.fade.value = finish.uniforms.fade.value
      renderer.setRenderTarget(null); renderer.clearDepth(); renderer.render(scene, camera)
      u.sharp.value = 0; u.room.value = null
    },
    /** `area` is the object's box in device pixels from the bottom left. Only that part of the view is drawn, so what lies outside it costs nothing. */
    outline(scene: Scene, camera: PerspectiveCamera, lit: Object3D[], area: { x: number; y: number; width: number; height: number }) {
      const each = (fn: (o: Object3D) => void) => lit.forEach(o => o.traverse(fn)), clear = renderer.getClearColor(new Color()), alpha = renderer.getClearAlpha()
      const pad = Math.ceil(line.uniforms.width.value + line.uniforms.edge.value) + 2 + scale + 8 // 8: the mip the shader looks at
      const x = Math.max(0, Math.floor(area.x) - pad), y = Math.max(0, Math.floor(area.y) - pad), w = Math.min(size.x, Math.ceil(area.x + area.width) + pad) - x, h = Math.min(size.y, Math.ceil(area.y + area.height) + pad) - y
      if (w <= 0 || h <= 0) return
      renderer.setRenderTarget(mask); renderer.setClearColor(0, 1); renderer.clear(); renderer.setClearColor(clear, alpha)
      // The same lens, cut down to the area: same pixels, and three leaves out everything beside it.
      const was = camera.view && { ...camera.view }, shift = was?.enabled ? was.offsetY / was.fullHeight : 0
      camera.setViewOffset(size.x, size.y, x, shift * size.y + size.y - y - h, w, h); mask.viewport.set(x, y, w, h); renderer.setRenderTarget(mask)
      each(o => o.layers.set(LIT))
      camera.layers.set(0); scene.overrideMaterial = black; renderer.render(scene, camera) // everything else, for what hides it
      camera.layers.set(LIT); scene.overrideMaterial = white; renderer.render(scene, camera)
      each(o => o.layers.set(0)); scene.overrideMaterial = null
      mask.viewport.set(0, 0, size.x, size.y)
      if (was?.enabled) camera.setViewOffset(was.fullWidth, was.fullHeight, was.offsetX, was.offsetY, was.width, was.height); else camera.clearViewOffset()
      renderer.setRenderTarget(null)
      renderer.setScissorTest(true); renderer.setScissor(x, y, w, h)
      quad.material = line; quad.render(renderer); renderer.setScissorTest(false)
    },
  }
}
