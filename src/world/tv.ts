import { AdditiveBlending, Box3, CanvasTexture, LinearFilter, Mesh, NearestFilter, NoColorSpace, PlaneGeometry, ShaderMaterial, Vector4, VideoTexture, type Object3D } from 'three'
import list from '../content/clips.json'
import { TINT } from '../engine/assets'
import type { Sound } from '../engine/sound'
import { HIGHLIGHT } from '../render/style'
import { decal } from './build'
import type { Live } from './outside'
import { shuffled } from './shuffle'

/** `silent`: the film has no sound, so the tube hums instead. */
const clips: { file: string; silent?: boolean }[] = list
const KEY = 'clip' // the clip that began the last visit on this device
const STATIC = 400 // ms at least between two clips
const FRAME = 1000 / 30 - 4 // ms between pictures; a little short, so a 60 Hz screen gets every second frame
const NOISE = 1000 / 15, NUMBER = 1800 // ms per picture of static, ms the channel number shows
const POSE = 2 // seconds into the clip, for pictures and for a set that stands still
const DIGITS = [0o75557, 0o26227, 0o71747, 0o71317, 0o55711, 0o74717, 0o74757, 0o71122, 0o75757, 0o75717] // 3 x 5 dots each, a row per octal digit

const picture = /* glsl */`
  uniform sampler2D map; uniform float noise, time;
  float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  /** uv from the top left of the 4:3 glass. The clip stands whole in the middle, between dark sides. */
  vec3 seen(vec2 uv){
    if (noise > .5) return vec3(pow(hash(floor(uv * vec2(120., 90.)) + mod(time, 977.) * vec2(13., 7.)), 1.6) * .42 + .05 * step(.8, fract(uv.y * 1.3 + time * .11)) + .02);
    // The edges bow out with the tube, the corners are round, and the last few lines are dull. The middle stays square and true.
    vec2 p = (uv * 2. - 1.) * vec2(4. / 3., 1.) * 1.02; p *= 1. + .05 * p.yx * p.yx;
    vec2 q = abs(p) - .88; float in_ = .12 - length(max(q, 0.)) - min(max(q.x, q.y), 0.); // how far inside the edge, 1 = half the picture
    vec3 glass = vec3(.0045, .005, .0045);
    if (in_ < 0.) return glass;
    return mix(glass, pow(textureLod(map, p * .5 + .5, 0.).rgb, vec3(2.2)) * .92 + .004, mix(.12, 1., smoothstep(0., .075, in_)));
  }`

/** The TV: one <video>, one clip loaded at a time. Clips follow each other through static, in a new order every visit, round and round. */
export function createTv(root: HTMLElement, screen: Mesh, { calm, still }: { calm: boolean; still: boolean }) {
  const video = document.createElement('video')
  Object.assign(video, { muted: true, playsInline: true, preload: 'auto', hidden: true }); video.setAttribute('aria-hidden', 'true')
  root.append(video)
  const map = new VideoTexture(video); map.colorSpace = NoColorSpace; map.flipY = false; map.minFilter = map.magFilter = LinearFilter; map.generateMipmaps = false
  const card = document.createElement('canvas'); card.width = 8; card.height = 5
  const number = new CanvasTexture(card); number.flipY = false; number.magFilter = number.minFilter = NearestFilter; number.generateMipmaps = false
  const uniforms = { map: { value: map }, number: { value: number }, noise: { value: 1 }, time: { value: 0 }, shown: { value: 0 }, tint: { value: new Vector4(0, 0, 0, 0) } }

  screen.material = new ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 at; void main(){ at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
      varying vec2 at; uniform sampler2D number; uniform float shown; ${picture} ${TINT}
      void main(){
        vec3 c = seen(at);
        vec2 n = (at - vec2(.79, .07)) / vec2(.12, .1) * vec2(8., 5.);
        if (shown > .5 && n.x >= 0. && n.y >= 0. && n.x < 8. && n.y < 5.) c = mix(c, vec3(.5, .62, .36), texelFetch(number, ivec2(n), 0).a);
        // Lines of the tube, gone where they would be finer than the room's pixels.
        float line = at.y * 84.; c *= 1. - .2 * step(.5, fract(line)) * smoothstep(.55, .4, fwidth(line));
        // Thick curved glass: darker towards the rim, a dull reflection of the room high up.
        vec2 q = abs(at * 2. - 1.); float rim = length(pow(q, vec2(5.)));
        c = c * (1. - .5 * min(1., rim * rim)) + vec3(.011, .012, .011) * (1. - at.y) * smoothstep(1.15, .3, length(q - vec2(.2, .5)));
        gl_FragColor = vec4(tinted(c, ${HIGHLIGHT.glass.toFixed(3)}), 1.);
      }`,
  })
  /** Light on the floor in front, the average of a few points of the picture. */
  const glow = decal(new Mesh(new PlaneGeometry(1.4, 1), new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: `varying vec2 at; varying vec3 light; ${picture}
      void main(){
        at = uv * 2. - 1.; light = vec3(0.);
        for (float i = 0.; i < 12.; i++) light += noise > .5 ? vec3(.13) : seen(vec2(.2 + .2 * mod(i, 4.), .2 + .3 * floor(i / 4.)));
        light /= 12.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: 'varying vec2 at; varying vec3 light; void main(){ float k = max(0., 1. - length(at)); gl_FragColor = vec4(light * k * k * .28, 1.); }',
  })))
  glow.rotation.x = -Math.PI / 2

  let last: string | null = null
  try { last = localStorage.getItem(KEY) } catch { /* private window: any clip can begin */ }
  /** Where every clip stands in the row this visit. Pictures keep the order of the list. */
  const order = still ? [...clips.keys()] : shuffled(clips.length, clips.findIndex(c => c.file === last)), row = order.map(i => clips[i])
  let begun = still // whether this visit's first clip is written down
  let at = 0, way = 1, phase: 'off' | 'static' | 'play' = 'off', since = 0, drawn = 0, ready = false, fails = 0
  let asked = false // with reduced motion a clip only plays when the visitor presses a button
  let refused = false // the browser wants a press on the page before it plays anything
  let sound: Sound | null = null
  let numbered = false, waiting: (() => void)[] = []
  const frozen = () => still || (calm && !asked), dead = () => fails >= clips.length
  const flush = () => { waiting.forEach(f => f()); waiting = [] }

  function tune(by: number) {
    at = (at + by + clips.length) % clips.length; way = Math.sign(by) || 1
    phase = 'static'; ready = false; since = 0 // counted from the first frame that shows it
    sound?.burst(); sound?.hum(false); show(false)
    video.src = `/clips/${row[at].file}`; video.load() // lets go of the one before
  }
  video.addEventListener('loadeddata', () => { if (frozen()) video.currentTime = Math.min(POSE, video.duration / 2); else ready = true })
  video.addEventListener('seeked', () => { if (frozen()) ready = true })
  video.addEventListener('ended', () => { if (!calm) tune(1) })
  video.addEventListener('error', () => { if (phase === 'off') return; if (++fails < clips.length) tune(way); else flush() })
  document.addEventListener('visibilitychange', () => { if (document.hidden) video.pause() }) // the next frame after coming back starts it again
  addEventListener('pointerdown', () => { refused = false }, true)

  function show(on: boolean) {
    if (on === numbered) return false
    if (on) {
      const g = card.getContext('2d')!; g.clearRect(0, 0, 8, 5); g.fillStyle = '#fff'
      String(at + 1).padStart(2, '0').split('').forEach((d, i) => { for (let b = 0; b < 15; b++) if (DIGITS[+d] >> (14 - b) & 1) g.fillRect(i * 4 + b % 3, Math.floor(b / 3), 1, 1) })
      number.needsUpdate = true
    }
    numbered = on; uniforms.shown.value = Number(on)
    return true
  }

  const box = new Box3().setFromObject(screen as Object3D)
  return {
    glow, box,
    /** Gives the set its voice. Calling again changes nothing. */
    connect(s: Sound) { if (sound) return; sound = s; s.tv(video) },
    /** A button on the set. */
    press(by: 1 | -1) { fails = 0; asked = true; refused = false; tune(by) },
    /** `seen` while the visitor can see it and holds nothing. While it is heard it plays on unseen. True if there is something new to draw. */
    tick(now: number, seen: boolean) {
      if (!seen && !sound?.heard()) { if (!video.paused) video.pause(); return false }
      if (phase === 'off') tune(0)
      if (phase === 'static') {
        since ||= now
        if (ready && (still || now - since >= STATIC)) {
          phase = 'play'; fails = 0; since = now; if (!frozen()) sound?.hum(!!row[at].silent); flush()
          if (!begun) { begun = true; try { localStorage.setItem(KEY, row[at].file) } catch { /* private window */ } }
        }
      } else if (!frozen() && !refused && video.paused && !video.ended) {
        // Some browsers play a picture by itself only without its sound. The next press gives the sound back.
        video.play().catch((e: Error) => { if (e.name !== 'NotAllowedError') return; if (video.muted) refused = true; else video.muted = true })
      }
      if (!seen) return false
      if (phase === 'static') {
        const t = calm ? 1 : Math.floor(now / NOISE), fresh = !uniforms.noise.value || uniforms.time.value !== t
        uniforms.noise.value = 1; uniforms.time.value = t
        return fresh
      }
      const fresh = !!uniforms.noise.value, number = show(!still && now - since <= NUMBER)
      if (!fresh && (video.paused || now - drawn < FRAME)) return number
      uniforms.noise.value = 0; drawn = now; map.needsUpdate = true
      return true
    },
    /** For pictures: when the still frame is there, or never will be. */
    settled: () => new Promise<void>(done => { if (phase === 'play' || dead()) done(); else waiting.push(done) }),
    /** For tests. */
    state: () => ({ channel: at, phase, file: row[at].file, row: row.map(c => c.file), paused: video.paused, time: video.currentTime }),
  } satisfies Live & Record<string, unknown>
}
export type Tv = ReturnType<typeof createTv>
