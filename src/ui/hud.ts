import { identity } from '../content/content'
import type { Hotspot, MountHud } from '../types'
import './hud.css'
import { openRead } from './read'

const SPEED = 130 // degrees a second while a key or button is held down
const STEP = 30 // degrees for one press of a turn button
const KEYS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/** Every visible word and every key. The engine draws the outline and handles the pointer. */
export const mountHud: MountHud = (root, stage) => {
  const el = document.createElement('main')
  el.className = 'hud'
  el.innerHTML = `
    <h1 class="vh"></h1>
    <div class="layer">
      <div class="spots"></div>
      <button class="control back" type="button" hidden>Back</button>
      <p class="word" aria-hidden="true"></p>
      <div class="hold" role="group" tabindex="-1" hidden>
        <button class="control" type="button" data-turn="-1">Turn left</button>
        <button class="control" type="button" data-turn="1">Turn right</button>
        <button class="control" type="button" data-do="read">Read</button>
        <button class="control" type="button" data-do="put">Put back</button>
      </div>
      <a class="control plain" href="/cv">Plain version</a>
    </div>
    <p class="vh" role="status"></p>`
  const find = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!
  find('h1').textContent = `${identity.name}, ${identity.title}`
  const layer = find('.layer'), spots = find('.spots'), back = find<HTMLButtonElement>('.back'), word = find('.word')
  const hold = find('.hold'), read = find<HTMLButtonElement>('[data-do=read]'), status = find('[role=status]')
  root.append(el)

  let canGoBack = false
  let lit: Hotspot | null = null, inHand: Hotspot | null = null, byKey = false
  let line = '', lineTimer = 0
  const buttons = new Map<string, HTMLElement>()

  const show = () => { word.textContent = line || (inHand ? '' : lit?.name) || '' }
  const hush = () => { clearTimeout(lineTimer); line = ''; status.textContent = '' }

  function moved() {
    for (const [id, b] of buttons) {
      const box = stage.box(id)
      // Off screen it stays in the tab order, at the edge it left by.
      if (box) Object.assign(b.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px` })
    }
  }

  function list() {
    const focused = [...buttons].find(([, b]) => b === document.activeElement)?.[0]
    buttons.clear()
    spots.replaceChildren(...stage.hotspots().map(spot => {
      const b = document.createElement(spot.href ? 'a' : 'button')
      if (b instanceof HTMLAnchorElement) b.href = spot.href!
      else { b.type = 'button'; b.onclick = () => stage.activate(spot.id) }
      b.className = 'spot'
      b.setAttribute('aria-label', spot.name)
      b.onfocus = () => stage.highlight(spot.id)
      b.onblur = () => stage.highlight(null)
      buttons.set(spot.id, b)
      return b
    }))
    moved()
    if (focused) buttons.get(focused)?.focus({ preventScroll: true })
  }

  // Turning: one loop for held arrow keys and held buttons.
  const pressed = new Map<string, [number, number]>()
  let frame = 0, last = 0
  const spin = (now: number) => {
    const s = SPEED * Math.min(.05, (now - last) / 1000)
    last = now
    let x = 0, y = 0
    for (const [dx, dy] of pressed.values()) { x += dx; y += dy }
    if (x || y) stage.turn(x * s, y * s)
    frame = pressed.size ? requestAnimationFrame(spin) : 0
  }
  const press = (key: string, dir: [number, number]) => {
    pressed.set(key, dir)
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(spin) }
  }
  const release = () => pressed.clear()

  hold.querySelectorAll<HTMLButtonElement>('[data-turn]').forEach(b => {
    const dir = Number(b.dataset.turn)
    let wait = 0, spun = false
    b.onpointerdown = () => { spun = false; wait = window.setTimeout(() => { spun = true; press('button', [dir, 0]) }, 250) }
    b.onpointerup = b.onpointerleave = b.onpointercancel = () => { clearTimeout(wait); pressed.delete('button') }
    b.onclick = e => { if (!spun || e.detail === 0) stage.turn(dir * STEP, 0); spun = false }
  })
  const reading = () => document.querySelector('dialog[open]') !== null
  const openText = () => { if (inHand && !reading()) { release(); openRead(root, inHand.id) } }
  read.onclick = openText
  find('[data-do=put]').onclick = () => stage.putBack()
  back.onclick = () => stage.back()

  addEventListener('pointerdown', () => { byKey = false }, true)
  addEventListener('keydown', e => {
    byKey = true
    if (reading() || e.ctrlKey || e.metaKey || e.altKey) return
    // The press that picks something up must not go on to read it when the key repeats.
    if (e.repeat && !KEYS[e.key]) { if (e.key === 'Enter' || e.key === ' ') e.preventDefault(); return }
    if (e.key === 'Escape') {
      if (inHand) stage.putBack(); else if (canGoBack) stage.back()
    } else if (inHand && KEYS[e.key]) {
      e.preventDefault(); press(e.key, KEYS[e.key])
    } else if (inHand && e.key === 'Enter' && !(e.target as Element).closest?.('a,button')) {
      e.preventDefault(); openText()
    }
  })
  addEventListener('keyup', e => pressed.delete(e.key))
  addEventListener('blur', release)

  return {
    view(_id, canBack) { hush(); canGoBack = canBack; back.hidden = !!inHand || !canBack; list(); show() },
    highlight(spot) {
      if (spot && spot.id !== lit?.id) hush()
      lit = spot; show()
    },
    held(spot) {
      const was = inHand
      inHand = spot
      hush(); release()
      spots.hidden = !!spot; hold.hidden = !spot
      back.hidden = !!spot || !canGoBack // Put back does that job while something is held
      layer.classList.toggle('holding', !!spot)
      if (spot) { hold.setAttribute('aria-label', spot.name); (byKey ? read : hold).focus({ preventScroll: true }) }
      // Back to the object for the keyboard. With a mouse that would leave it lit for no reason.
      else if (was && byKey) buttons.get(was.id)?.focus({ preventScroll: true })
      show()
    },
    moved,
    say(text) {
      hush()
      line = text; status.textContent = text; show()
      lineTimer = window.setTimeout(() => { hush(); show() }, 4500)
    },
  }
}
