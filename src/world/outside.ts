import { Box3, Color, Mesh, MirroredRepeatWrapping, NoColorSpace, PlaneGeometry, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector4, type Texture } from 'three'
import { TINT } from '../engine/assets'
import { HIGHLIGHT, OUTLOOK, OUTSIDE } from '../render/style'
import type { Sky } from './sky'

/** Something in the room that moves by itself. The stage asks it on every frame, and draws only if it says so. */
export type Live = { box: Box3; tick(now: number, on: boolean): boolean }

const RATE = 12 // pictures a second for rain and snow

/** A picture from `scripts/outside.ts`. The view turns over at its sides, so it never ends. */
async function picture(file: string, colour: boolean) {
  const t = await new TextureLoader().loadAsync(`/textures/${file}.png`)
  t.colorSpace = colour ? SRGBColorSpace : NoColorSpace; t.wrapS = MirroredRepeatWrapping; t.anisotropy = 4
  return t
}

/** The pane and all that is behind it: a painted yard, looked up along the eye's line through the glass, so it shifts behind the frame as the view leans. */
export function createOutside(w: number, h: number, calm: boolean) {
  const { left, right, top, bottom } = OUTLOOK
  const uniforms = {
    paint: { value: null as Texture | null }, lights: { value: null as Texture | null }, data: { value: null as Texture | null },
    haze: { value: new Color() }, light: { value: new Color() }, thick: { value: 1 }, lamps: { value: 0 }, few: { value: 0 }, rain: { value: 0 }, snow: { value: 0 }, time: { value: 0 }, tint: { value: new Vector4(0, 0, 0, 0) },
  }
  const pane = new Mesh(new PlaneGeometry(w, h), new ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec3 at; varying vec2 on; void main(){ on = uv; vec4 p = modelMatrix * vec4(position, 1.); at = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* glsl */`
      varying vec3 at; varying vec2 on; uniform sampler2D paint, lights, data; uniform vec3 haze, light; uniform float thick, lamps, few, rain, snow, time; ${TINT}
      float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main(){
        vec3 dir = at - cameraPosition;
        vec2 uv = (dir.xy / -dir.z - vec2(${left.toFixed(3)}, ${bottom.toFixed(3)})) / vec2(${(right - left).toFixed(3)}, ${(top - bottom).toFixed(3)});
        vec3 c = texture2D(paint, uv).rgb, d = texture2D(data, uv).rgb; // d: distance (1 is the sky), snow, lit early
        float clear = exp(-thick * d.r) * min(1., (1. - d.r) * 10.);
        vec3 sky = haze * (1. + .22 * (c.g - .5) * smoothstep(.9, 1., d.r));
        c = mix(sky, mix(c * light, vec3(.8, .82, .83) * light + .03, d.g * snow), clear); // snow keeps a little light of its own at night
        c += texture2D(lights, uv).rgb * lamps * clear * mix(1., d.b, few);
        vec2 px = floor(gl_FragCoord.xy); // pixels of the room picture
        if (rain > 0.) {
          float h = hash(vec2(px.x, 3.)), len = 38. + 40. * h;
          if (h < .4 && fract(px.y / len + time * (2.6 + h * 2.) + h * 91.) < .2) c = mix(c, haze + mix(-.13, .035, clear), .2 + .15 * (1. - clear)); // against the sky it is the darker one
          // Drops that crawl down the glass, each with a wet trail above it.
          float col = floor(at.x / .011), g = hash(vec2(col, 8.)), y = fract(at.y * .8 + time * (.02 + .05 * g) + g * 57.);
          if (g < .34) c = y < .012 ? c * mix(.94, .8, clear) : y < .3 ? mix(c, haze + .02, .22 * (1. - y / .3)) : c;
        }
        if (snow > 0.) for (float i = 0.; i < 3.; i++) {
          float s = 17. + i * 8.; vec2 q = px + vec2(3. * sin(time * .7 + i * 2.), time * (16. + i * 11.)), cell = floor(q / s);
          vec2 spot = floor(vec2(hash(cell + i * 9.), hash(cell.yx + i * 5. + 40.)) * (s - 5.)) + 2., d = mod(q, s) - spot;
          // Soft at the rim and never brighter than a lit window, or they are stars.
          if (hash(cell + 70. + i) < .6) c = mix(c, haze * .9 + .16, .7 * smoothstep(1.6 + i * .5, .3, length(d - .5)));
        }
        // Lit up, the glass gleams along the frame. The houses stay as they are.
        vec2 rim = min(on, 1. - on) * vec2(${w.toFixed(3)}, ${h.toFixed(3)});
        gl_FragColor = vec4(tinted(c, ${(2.5 * HIGHLIGHT.glass).toFixed(3)} * smoothstep(.2, 0., min(rim.x, rim.y))), 1.);
      }`,
  }))
  pane.name = 'pane'
  const ready = Promise.all(([['paint', 'outside', true], ['lights', 'outside-lights', true], ['data', 'outside-data', false]] as const).map(async ([to, file, colour]) => { uniforms[to].value = await picture(file, colour) }))
    .then(() => {}, () => console.warn('Missing pictures of the view outside'))
  let falling = false
  return {
    mesh: pane, box: new Box3(),
    /** The pictures are in, or can't be had and the window is one dull grey. */
    ready,
    set({ time, weather }: Sky) {
      const o = OUTSIDE[time], [colour, thick] = o.haze[weather]
      uniforms.haze.value.set(colour); uniforms.light.value.set(o.light)
      uniforms.thick.value = thick; uniforms.lamps.value = o.lamps; uniforms.few.value = Number(o.few)
      uniforms.rain.value = Number(weather === 'rain'); uniforms.snow.value = Number(weather === 'snow')
      falling = weather === 'rain' || weather === 'snow'
    },
    tick(now: number, on: boolean) {
      const t = Math.floor(now / 1000 * RATE) / RATE % 600
      if (!falling || calm || !on || t === uniforms.time.value) return false
      uniforms.time.value = t
      return true
    },
  }
}
export type Outside = ReturnType<typeof createOutside>
