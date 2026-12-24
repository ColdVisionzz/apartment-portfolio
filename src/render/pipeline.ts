import { HalfFloatType, Matrix4, NearestFilter, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import type { Screen } from '../world/screen'
import { PIXELS } from './style'

/** What is in the hand, or on its way there: a scene and a lens of its own, and the size of its pixels in the room's. */
export type Hand = { scene: Scene; camera: PerspectiveCamera; pixels: number }

/** How far it is from `p` along `d` to the walls of the room, in metres. */
const depth = (p: Vector3, d: Vector3) => Math.min(...([['x', -2.3, 2.3], ['y', 0, 2.5], ['z', 0, 6]] as const).map(([k, a, b]) => (d[k] > 1e-6 ? (b - p[k]) / d[k] : d[k] < -1e-6 ? (a - p[k]) / d[k] : Infinity)))

/** Layer 0: solid things, which pick and hide each other. 1: stains and blob shadows. 2: the computer's glass, drawn once more at full resolution. */
export const DECAL = 1, GLASS = 2

const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'

// Room at low resolution, then one pass at full resolution: whole-pixel upscale, exposure, soft shoulder,
// sRGB, ordered dither, scanlines. Three skips its own sRGB step for render targets and raw ShaderMaterials.
export function createPipeline(renderer: WebGLRenderer, plain: boolean, calm: boolean) {
  const room = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, stencilBuffer: true })
  // What is held gets a picture of its own, as coarse as the room's or a little finer, so only the room behind it is dimmed. Its alpha says where it is.
  const hand = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter })
  const size = new Vector2()
  let scale = 1
  const finish = new ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      map: { value: room.texture }, scale: { value: 1 }, offset: { value: new Vector2() }, glue: { value: new Vector2() }, dim: { value: 1 }, fade: { value: 0 },
      hand: { value: hand.texture }, holds: { value: false }, part: { value: 1 },
      levels: { value: 2 ** PIXELS.bits - 1 }, dither: { value: plain ? 0 : PIXELS.dither }, scan: { value: plain ? 0 : PIXELS.scanlines },
    },
    vertexShader,
    fragmentShader: /* glsl */`
      uniform sampler2D map, hand; uniform bool holds; uniform float part, scale, dim, levels, dither, scan, fade; uniform vec2 offset, glue;
      float bayer2(vec2 p){ p = mod(floor(p), 2.); return p.x * 2. + p.y * 3. - p.x * p.y * 4.; }
      void main(){
        vec2 px = floor((gl_FragCoord.xy + offset) / scale), grain = px - glue; // the grain moves with the picture
        vec3 c = texelFetch(map, ivec2(px), 0).rgb; float dark = dim;
        if (holds) {
          vec2 at = floor((gl_FragCoord.xy + offset) / part); vec4 h = texelFetch(hand, ivec2(at), 0);
          if (h.a > 0.) { c = mix(c * dim, h.rgb / h.a, h.a); dark = 1.; if (part != scale) grain = at - glue; }
        }
        c = mix(c, vec3(dot(c, vec3(.2126, .7152, .0722))), fade);
        c = mix(c, .7 + .3 * (1. - exp(-(c - .7) / .3)), step(.7, c)) * dark;
        c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
        float b = (bayer2(grain) * 4. + bayer2(grain / 2.) + .5) / 16. - .5;
        c = floor(c * levels + b * dither + .5) / levels;
        gl_FragColor = vec4(c * (1. - scan * mod(floor(gl_FragCoord.y / scale), 2.)), 1.);
      }`,
  })
  const quad = new FullScreenQuad(finish)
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

  function draw(scene: Scene, camera: PerspectiveCamera, front?: Scene, back = 0, held?: Hand | null) {
    camera.layers.set(0); camera.layers.enable(DECAL)
    follow(camera)
    const { x, y } = finish.uniforms.offset.value, was = camera.view && { ...camera.view }, wide = size.x + scale, tall = size.y + scale
    camera.setViewOffset(size.x, size.y, -x, (was?.enabled ? was.offsetY / was.fullHeight * size.y : 0) + y - scale, wide, tall)
    renderer.setRenderTarget(room); renderer.clear(); renderer.render(scene, camera)
    if (front) {
      renderer.clearDepth(); camera.position.z -= back; camera.updateMatrixWorld(); renderer.render(front, camera)
      camera.position.z += back; camera.updateMatrixWorld()
    }
    finish.uniforms.holds.value = !!held
    if (held) { // the same crop as above, for a lens that isn't an ordinary one on its way
      const part = Math.max(1, Math.floor(scale * held.pixels)), nx = Math.ceil(wide / part), ny = Math.ceil(tall / part) // whole pixels of the screen
      if (hand.width !== nx || hand.height !== ny) hand.setSize(nx, ny)
      finish.uniforms.part.value = part
      const e = held.camera.projectionMatrix.elements, [e0, e5, e8, e9] = [e[0], e[5], e[8], e[9]], sx = size.x / (nx * part), sy = size.y / (ny * part)
      e[0] *= sx; e[5] *= sy; e[8] = sx * e8 - ((size.x + 2 * x) / (nx * part) - 1); e[9] = sy * e9 - ((size.y + 2 * y) / (ny * part) - 1)
      renderer.setRenderTarget(hand); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(held.scene, held.camera)
      e[0] = e0; e[5] = e5; e[8] = e8; e[9] = e9
    }
    if (was?.enabled) camera.setViewOffset(was.fullWidth, was.fullHeight, was.offsetX, was.offsetY, was.width, was.height); else camera.clearViewOffset()
  }

  return {
    /** A cut to another place: the grid starts afresh. */
    cut() { phase.set(0, 0); known = false },
    /** How far the picture is shifted, in device pixels, and how far it has moved, in room pixels. For tests. */
    shift: () => ({ scale, x: finish.uniforms.offset.value.x as number, y: finish.uniforms.offset.value.y as number, phase: phase.toArray() }),
    /** Room pixels, and how many device pixels each one covers. */
    resize(w: number, h: number, k: number) {
      scale = k; size.set(w * k, h * k)
      room.setSize(w + 1, h + 1) // one spare row and column, for the shift
      finish.uniforms.scale.value = k
    },
    /** `held` is drawn over the dimmed room, in the same pixels, dither, colours and lines. `front` is a second scene in front of the first, seen from `back` metres nearer its origin: the stairwell, while the door is open. */
    room(scene: Scene, camera: PerspectiveCamera, fade: number, dim: number, front?: Scene, back = 0, held?: Hand | null) {
      renderer.info.reset()
      draw(scene, camera, front, back, held)
      finish.uniforms.fade.value = plain ? 0 : fade; finish.uniforms.dim.value = dim
      quad.material = finish; renderer.setRenderTarget(null); quad.render(renderer)
    },
    /** The computer's glass again, at full resolution, wherever the room picture shows it. Its edge keeps the room's pixels. */
    sharp(scene: Scene, camera: PerspectiveCamera, glass: Object3D, { uniforms: u }: Screen) {
      glass.layers.enable(GLASS); camera.layers.set(GLASS)
      u.sharp.value = 1; u.room.value = room.texture; u.scale.value = scale; u.offset.value.copy(finish.uniforms.offset.value); u.dim.value = finish.uniforms.dim.value; u.fade.value = finish.uniforms.fade.value
      renderer.setRenderTarget(null); renderer.clearDepth(); renderer.render(scene, camera)
      u.sharp.value = 0; u.room.value = null
    },
  }
}
