import { diplomas, identity, lines, names, notes } from '../content/content'
import type { Hotspot, MountHud, ViewId } from '../types'
import { mountCalendar } from './calendar'
import { mountDesktop } from './desktop'
import './hud.css'
import { openNote } from './note'
import { openBeside, openRead } from './read'

const SPEED = 130 // degrees a second while a key or button is held down
const TOLD = 'knows-tap' // on this device the line about tapping has been shown
const STEP = 30 // degrees for one press of a turn button
const KEYS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/** Every visible word and every key. The engine draws the highlight and handles the pointer. */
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
      <div class="hold pair" role="group" aria-label="Diplomas" hidden>
        <button class="control" type="button" data-step="-1">Previous</button>
        <button class="control" type="button" data-step="1">Next</button>
      </div>
      <div class="hold leaf" role="group" aria-label="Calendar" hidden><button class="control" type="button"></button></div>
      <a class="control plain" href="/cv">Plain version</a>
    </div>
    <button class="control sound" type="button"></button>
    <p class="vh" role="status"></p>
    <div class="vh sheet" aria-live="polite" aria-atomic="true"></div>`
  const find = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!
  find('h1').textContent = `${identity.name}, ${identity.title}`
  const layer = find('.layer'), spots = find('.spots'), back = find<HTMLButtonElement>('.back'), word = find('.word')
  const plain = find('.plain'), hold = find('.hold'), pair = find('.pair'), leaf = find('.leaf'), sheet = find('.sheet'), read = find<HTMLButtonElement>('[data-do=read]'), status = find('[role=status]')
  root.append(el)
  const sound = find<HTMLButtonElement>('.sound'), tell = () => { sound.textContent = stage.sound.on ? 'Sound on' : 'Sound off' }
  sound.onclick = () => { stage.sound.set(!stage.sound.on); tell() }
  tell()
  const desk = mountDesktop(layer, back, stage)
  /** A sheet can be turned two ways, so its name depends on how it hangs. */
  const title = (spot: Hotspot) => (spot.id === 'page' && calendar.back ? names.page_back : spot.name)
  let dates = '' // what the calendar shows, in words
  const calendar = mountCalendar(stage, (text, back) => {
    dates = text; leaf.firstElementChild!.textContent = back ? 'This month' : 'Previous month'
    if (view !== 'calendar') return
    sheet.innerHTML = dates; list(); show()
  })

  let canGoBack = false
  let lit: Hotspot | null = null, inHand: Hotspot | null = null, byKey = false
  let line = '', lineTimer = 0
  let place = '', view: ViewId | null = null, cameFrom: ViewId | null = null, arrived = false // where we are, a close-up counted as its own place
  let diploma: string | null = null, leftDiploma = '' // the one that is close, and the one the keyboard goes back to
  let playing = false, spent = '' // the intro, and the key that ended it, until it is let go
  const lastSpot = new Map<string, string>() // place -> the hotspot the keyboard was on
  const buttons = new Map<string, HTMLElement>()

  const show = () => {
    const spot = !line && !inHand && lit, small = document.createElement('small')
    word.replaceChildren(line || (spot && spot.id !== 'page' ? title(spot) : ''))
    if (spot && spot.purpose) { small.textContent = spot.purpose; word.append(' ', small) }
  }
  const hush = () => { clearTimeout(lineTimer); line = ''; status.textContent = '' }

  function moved() {
    desk.moved()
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
      b.setAttribute('aria-label', [title(spot), spot.purpose].filter(Boolean).join(' '))
      b.onfocus = () => { lastSpot.set(place, spot.id); stage.highlight(spot.id) }
      b.onblur = () => stage.highlight(null)
      buttons.set(spot.id, b)
      return b
    }))
    moved()
    if (focused && !arrived) buttons.get(focused)?.focus({ preventScroll: true })
  }

  /** In a new place the keyboard starts at the thing it came from, else where it was last time, else at the first thing. A mouse gets no focus at all. */
  function land() {
    if (!arrived || playing) return
    arrived = false
    if (!byKey || inHand || diploma) return
    if (view === 'pc') return desk.focus()
    const spot = buttons.get(cameFrom ?? '') ?? buttons.get(lastSpot.get(place) ?? '') ?? [...buttons.values()][0]
    ;(spot ?? (back.hidden ? plain : back)).focus({ preventScroll: true })
  }

  /** From a diploma back to its frame on the wall, once the engine lists the frames again. */
  function backToFrame() {
    const frame = buttons.get(leftDiploma)
    if (!frame || diploma) return
    leftDiploma = ''
    if (byKey) frame.focus({ preventScroll: true })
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
  pair.querySelectorAll<HTMLButtonElement>('button').forEach(b => { b.onclick = () => stage.step(Number(b.dataset.step) as 1 | -1) })
  leaf.querySelector('button')!.onclick = () => calendar.turn()
  // The camera leaves before the engine has a new view to name.
  addEventListener('hashchange', () => { if (location.hash !== '#calendar') leaf.hidden = true })
  const reading = () => document.querySelector('dialog[open]') !== null
  /** On a wide screen the leaflet stands beside the figurine as long as it is held. On a standing phone a tap opens it. */
  let beside: HTMLElement | null = null
  function unfold() {
    const toy = !!inHand?.id.startsWith('figurine'), wide = toy && innerWidth >= innerHeight
    if (wide && !beside) document.querySelector<HTMLDialogElement>('dialog[open]')?.close()
    if (!wide) { beside?.remove(); beside = null } else beside ??= openBeside(root, inHand!.id)
    el.classList.toggle('split', wide)
    read.hidden = wide; read.classList.toggle('quiet', toy) // still there for keyboards and screen readers
  }
  addEventListener('resize', () => { if (inHand) unfold() })
  const openText = () => { if (inHand && !reading() && !beside) { release(); stage.sound.play('page'); openRead(root, inHand.id) } }
  read.onclick = openText
  const put = find('[data-do=put]')
  put.onclick = () => stage.putBack()
  back.onclick = () => stage.back()

  // Only Tab, or an arrow or Enter on a focused object, makes someone a keyboard user. Any movement or press of the mouse ends it, with its line and its light.
  const keyboard = (on: boolean) => { byKey = on; el.classList.toggle('mouse', !on); if (!on && [...buttons.values()].includes(document.activeElement as HTMLElement)) (document.activeElement as HTMLElement).blur() }
  let pointer = ''
  for (const type of ['pointerdown', 'pointermove'] as const) addEventListener(type, e => {
    // Browsers also send a move when only the page under the mouse has changed.
    const at = `${e.clientX} ${e.clientY}`
    if (type === 'pointerdown' || at !== pointer) keyboard(false)
    pointer = at
  }, true)
  addEventListener('keydown', e => {
    if (e.key === 'Tab' || ((e.key === 'Enter' || KEYS[e.key]) && (document.activeElement as HTMLElement).classList.contains('spot'))) keyboard(true)
    if (playing && (e.key === 'Tab' || document.activeElement === sound)) return // the sound switch works at any time
    if (playing || (e.repeat && e.key === spent)) {
      if (e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.key)) return // the browser's own keys
      e.preventDefault()
      // A repeat is the press that started the intro, still held down.
      if (playing && !e.repeat) { spent = e.key; stage.skip() }
      return
    }
    if (reading() || e.ctrlKey || e.metaKey || e.altKey) return
    if (beside?.contains(document.activeElement) && e.key !== 'Escape') return // scrolling the text
    // The press that picks something up must not go on to read it when the key repeats.
    if (e.repeat && !KEYS[e.key]) { if (e.key === 'Enter' || e.key === ' ') e.preventDefault(); return }
    if (e.key === 'Escape') {
      if (inHand) stage.putBack(); else if (canGoBack) stage.back()
    } else if (diploma && KEYS[e.key]?.[0]) {
      e.preventDefault()
      if (!e.repeat) stage.step(KEYS[e.key][0] as 1 | -1)
    } else if (view === 'calendar' && !leaf.hidden && KEYS[e.key]?.[0]) {
      e.preventDefault() // left is back in time, and only where there is something to turn to
      if (!e.repeat && KEYS[e.key][0] < 0 !== calendar.back) calendar.turn()
    } else if (inHand && KEYS[e.key]) {
      e.preventDefault(); press(e.key, KEYS[e.key])
    } else if (inHand && e.key === 'Enter' && !(e.target as Element).closest?.('a,button')) {
      e.preventDefault(); openText()
    }
  })
  addEventListener('keyup', e => {
    pressed.delete(e.key)
    if (e.key === spent) { spent = ''; e.preventDefault() } // Space clicks on the way up
  })
  addEventListener('blur', () => { release(); spent = '' })

  const say = (text: string) => {
    hush()
    line = text; status.textContent = text; show()
    lineTimer = window.setTimeout(() => { hush(); show() }, 4500)
  }

  return {
    view(id, canBack) {
      const next = `${id} ${canBack}`
      if (next !== place) { arrived = true; cameFrom = view; view = id; place = next }
      el.dataset.view = id
      hush(); canGoBack = canBack; back.hidden = !!inHand || !canBack
      leaf.hidden = id !== 'calendar'; layer.classList.toggle('leafing', id === 'calendar')
      if (id === 'calendar') sheet.innerHTML = dates; else if (id === 'noticeboard') sheet.innerHTML = notes.map(n => `<p>${n}</p>`).join(''); else if (!diploma) sheet.innerHTML = ''
      desk.show(id === 'pc'); list(); show(); land(); backToFrame()
    },
    highlight(spot) {
      if (spot && spot.id !== lit?.id) hush()
      lit = spot; show()
    },
    held(spot) {
      const was = inHand
      inHand = spot
      hush(); release()
      if (!spot) document.querySelector<HTMLDialogElement>('dialog[open]')?.close() // browser Back while reading
      spots.hidden = !!spot; hold.hidden = !spot
      back.hidden = !!spot || !canGoBack // Put back does that job while something is held
      layer.classList.toggle('holding', !!spot)
      unfold()
      if (spot) { hold.setAttribute('aria-label', spot.name); (!byKey ? hold : beside ? put : read).focus({ preventScroll: true }) }
      // Back to the object for the keyboard. With a mouse that would leave it lit for no reason.
      else if (was && byKey) buttons.get(was.id)?.focus({ preventScroll: true })
      show()
      if (!spot || beside || !read.classList.contains('quiet')) return
      try { if (localStorage.getItem(TOLD)) return; localStorage.setItem(TOLD, '1') } catch { /* private window: told every time */ }
      say(lines.turn)
    },
    putting() { beside?.classList.add('leaving') },
    tapped: openText,
    moved,
    intro(on) {
      playing = on; layer.hidden = on
      if (on) { hush(); release(); arrived = true } else { moved(); show(); queueMicrotask(land) } // after the view the engine names next
    },
    close(id) {
      if (diploma && !id) leftDiploma = diploma
      const opened = !diploma && id
      diploma = id; pair.hidden = !id
      layer.classList.toggle('closeup', !!id)
      const d = id && diplomas[Number(id.replace('frame_', '')) - 1]
      sheet.innerHTML = d ? `${d.institute ? `<p>${d.institute}</p>` : ''}<h2>${d.title}</h2><p>${d.items.join(', ')}.</p>${d.line ? `<p>${d.line}</p>` : ''}` : ''
      if (opened && byKey) pair.querySelector<HTMLElement>('[data-step="1"]')!.focus({ preventScroll: true })
      backToFrame()
    },
    turn: () => calendar.turn(), activity: a => calendar.set(a),
    note: () => openNote(root, say, () => stage.sound.play('flap')),
    say,
  }
}
