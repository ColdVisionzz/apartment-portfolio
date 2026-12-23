import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoBlending, ShaderMaterial, SRGBColorSpace, Vector2, Vector4, type Box3, type Mesh, type Texture } from 'three'
import { TINT } from '../engine/assets'
import { HIGHLIGHT, MONITOR } from '../render/style'
import type { ScreenPicture } from '../types'
import type { Live } from './outside'

/** The glass of the computer. There is one picture of the desktop, painted by the UI, and this shows it at every distance: in the
 *  room's own pixels from afar, and at the visitor's full resolution (`sharp`) from the moment the camera sets off towards it. */
export function createScreen(maxAnisotropy: number, still: boolean) {
  const uniforms = {
    map: { value: null as Texture | null }, cursor: { value: new Vector4() }, on: { value: 1 }, glow: { value: MONITOR.glow }, tint: { value: new Vector4(0, 0, 0, 0) },
    // Filled in by the pipeline for the sharp pass: the room picture, whose alpha says where the glass is not covered.
    sharp: { value: 0 }, room: { value: null as Texture | null }, scale: { value: 1 }, offset: { value: new Vector2() }, dim: { value: 1 }, fade: { value: 0 },
  }
  const material = new ShaderMaterial({
    uniforms, blending: NoBlending,
    vertexShader: 'varying vec2 at; void main(){ at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
      varying vec2 at; uniform sampler2D map, room; uniform vec4 cursor; uniform vec2 offset; uniform float on, glow, sharp, scale, dim, fade; ${TINT}
      void main(){
        if (sharp > .5 && texelFetch(room, ivec2(floor((gl_FragCoord.xy + offset) / scale)), 0).a > .5) discard;
        vec3 c = texture2D(map, at).rgb;
        vec2 in_ = step(cursor.xy, at) * step(at, cursor.xy + cursor.zw);
        c = mix(c, vec3(.011, .010, .008), in_.x * in_.y * on);
        // Lines of the tube, gone where they would be finer than what shows them; a dull streak of the window; darker towards the rim.
        float line = at.y * 192.; c *= 1. - .1 * step(.5, fract(line)) * smoothstep(.5, .25, fwidth(line));
        c += .012 * smoothstep(.2, 0., abs(at.x * .8 + at.y * .35 - .5)) * vec3(1., .96, .84);
        vec2 q = abs(at * 2. - 1.); float rim = length(pow(q, vec2(6.)));
        c *= glow * (1. - .45 * smoothstep(.45, 1.1, rim));
        c = tinted(c, ${HIGHLIGHT.glass.toFixed(3)});
        if (sharp > .5) {
          c = mix(c, vec3(dot(c, vec3(.2126, .7152, .0722))), fade);
          c = mix(c, .7 + .3 * (1. - exp(-(c - .7) / .3)), step(.7, c)) * dim;
          c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
        }
        gl_FragColor = vec4(c, sharp);
      }`,
  })
  let texture: CanvasTexture | null = null
  return {
    material, uniforms,
    /** A new picture, or the same one painted again. */
    show({ canvas, cursor }: ScreenPicture) {
      if (texture?.image !== canvas) {
        texture?.dispose(); texture = new CanvasTexture(canvas); texture.flipY = false; texture.colorSpace = SRGBColorSpace
        texture.minFilter = LinearMipmapLinearFilter; texture.magFilter = LinearFilter; texture.anisotropy = maxAnisotropy
        uniforms.map.value = texture
      }
      texture.needsUpdate = true
      uniforms.cursor.value.set(...(cursor ?? [0, 0, 0, 0]))
    },
    /** The cursor blinks. */
    live: (glass: Mesh, box: Box3): Live => ({
      box: box.setFromObject(glass),
      tick(now, on) {
        const lit = still || !on || now % (2 * MONITOR.blink) < MONITOR.blink ? 1 : 0
        if (uniforms.on.value === lit) return false
        uniforms.on.value = lit
        return true
      },
    }),
  }
}
export type Screen = ReturnType<typeof createScreen>
