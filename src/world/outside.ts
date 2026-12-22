import { Box3, Color, Mesh, PlaneGeometry, ShaderMaterial } from 'three'
import { OUTSIDE } from '../render/style'
import type { Sky } from './sky'

/** Something in the room that moves by itself. The stage asks it on every frame, and draws only if it says so. */
export type Live = { box: Box3; tick(now: number, on: boolean): boolean }

const RATE = 12 // pictures a second for rain and snow

/** The pane and all that is behind it: three rows of slab blocks in the haze, found by following the eye through the glass, so they shift as the view leans. */
export function createOutside(w: number, h: number, calm: boolean) {
  const uniforms = {
    haze: { value: new Color() }, block: { value: new Color() }, ground: { value: new Color() },
    seen: { value: 0 }, lit: { value: 0 }, rain: { value: 0 }, snow: { value: 0 }, time: { value: 0 },
  }
  const pane = new Mesh(new PlaneGeometry(w, h), new ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec3 at; void main(){ vec4 p = modelMatrix * vec4(position, 1.); at = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* glsl */`
      varying vec3 at; uniform vec3 haze, block, ground; uniform float seen, lit, rain, snow, time;
      float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      const float DOWN = -13.; // the street: this is the fifth floor
      vec3 row(vec3 c, vec3 dir, float far, float clear, float seed){
        vec2 p = at.xy + dir.xy / -dir.z * far;
        float wide = 47., n = floor(p.x / wide + seed), kind = floor(hash(vec2(n, seed)) * 3.), x = p.x - (n + .5 - seed) * wide, y = p.y - DOWN;
        vec2 size = kind < 1. ? vec2(20., 21.6) : kind < 2. ? vec2(11., 29.7) : vec2(21., 13.5);
        float k = seen * clear;
        if (y < 0.) return mix(c, ground, k);
        if (abs(x) > size.x || y > size.y + .7) return c;
        vec2 cell = floor(vec2(x / 3.1, y / 2.7)), f = fract(vec2(x / 3.1, y / 2.7));
        bool roof = y > size.y, pane = !roof && f.x > .24 && f.x < .72 && f.y > .34 && f.y < .84;
        vec3 wall = block * (roof ? .7 : f.x < .07 || f.y < .08 ? .86 : 1.);
        if (!pane) return mix(c, wall, k);
        float h = hash(cell + n * 31. + seed * 77.), stairs = mod(cell.x + n, 7.) == 2. ? .55 : 0.;
        if (h > lit + stairs * step(.01, lit)) return mix(c, block * .55, k);
        float tone = hash(cell.yx + n * 17.);
        vec3 lamp = (tone < .6 ? vec3(.62, .44, .19) : tone < .85 ? vec3(.5, .46, .33) : vec3(.28, .36, .4)) * (.55 + .45 * hash(cell * 3. + n));
        return mix(c, lamp, mix(.35, 1., clear) * min(1., k * 1.6));
      }
      void main(){
        vec3 dir = at - cameraPosition, c = haze;
        c = row(c, dir, 170., .4, .37); c = row(c, dir, 105., .68, .81); c = row(c, dir, 58., 1., .12);
        vec2 px = floor(gl_FragCoord.xy); // pixels of the room picture
        if (rain > 0.) {
          float h = hash(vec2(px.x, 3.)), len = 38. + 40. * h;
          if (h < .4 && fract(px.y / len + time * (2.6 + h * 2.) + h * 91.) < .2) c = mix(c, haze * 1.25 + .035, .4);
          // Drops that crawl down the glass, each with a wet trail above it.
          float col = floor(at.x / .011), g = hash(vec2(col, 8.)), y = fract(at.y * .8 + time * (.02 + .05 * g) + g * 57.);
          if (g < .34) c = y < .02 ? c * .72 : y < .3 ? mix(c, haze * 1.12 + .02, .5 * (1. - y / .3)) : c;
        }
        if (snow > 0.) for (float i = 0.; i < 3.; i++) {
          float s = 9. + i * 5.; vec2 q = px + vec2(3. * sin(time * .7 + i * 2.), time * (16. + i * 11.)), cell = floor(q / s);
          vec2 spot = floor(vec2(hash(cell + i * 9.), hash(cell.yx + i * 5. + 40.)) * (s - 2.)), d = mod(q, s) - spot;
          float big = 1. + step(1., i);
          if (hash(cell + 70. + i) < .6 && d.x >= 0. && d.y >= 0. && d.x < big && d.y < big) c = mix(c, haze * .45 + vec3(.42, .43, .42), .85);
        }
        gl_FragColor = vec4(c, 1.);
      }`,
  }))
  pane.name = 'pane'
  let falling = false
  return {
    mesh: pane, box: new Box3(),
    set({ time, weather }: Sky) {
      const o = OUTSIDE[time], [colour, seen] = o.haze[weather]
      uniforms.haze.value.set(colour); uniforms.block.value.set(o.block); uniforms.ground.value.set(o.ground)
      uniforms.seen.value = seen; uniforms.lit.value = o.lit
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
