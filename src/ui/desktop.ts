import greeting from '../content/greeting.txt?raw'
import type { Stage } from '../types'
import './desktop.css'

type Corners = [number, number][]
const TEXT = { desk: 20.5, phone: 15.4, share: 1 / 33 } // least size of the letters on the visitor's screen in CSS px, and their share of a wider glass. Below 20, c turns into o at one pixel per px; phones have more
const SMALL = 500, TINY = 230 // CSS px of glass under which the menu goes, to show more of the text, and under which only the open file fits
const CLOCK = '14:07' // in pictures, so that they repeat

/** The transform that lays a w x h element on four corners, clockwise from top left. */
export function fit(w: number, h: number, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]: Corners) {
  const ax = x1 - x2, ay = y1 - y2, bx = x3 - x2, by = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3
  const d = ax * by - bx * ay, g = (sx * by - bx * sy) / d, k = (ax * sy - sx * ay) / d
  return `matrix3d(${[
    (x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w,
    (x3 - x0 + k * x3) / h, (y3 - y0 + k * y3) / h, 0, k / h,
    0, 0, 1, 0, x0, y0, 0, 1].map(n => n.toFixed(9)).join()})`
}

/** The computer's screen: one open text file and a way to the CV. Laid out at the size the glass has on screen, never shrunk. */
export function createDesktop(still: boolean) {
  const el = document.createElement('section')
  el.className = 'desk'
  el.hidden = true
  el.setAttribute('aria-label', 'Computer')
  el.innerHTML = `
    <div class="icons">
      <button type="button" data-file><svg viewBox="0 0 20 24" aria-hidden="true"><path d="M2 1h11l5 5v17H2z"/><path d="M13 1v5h5M5 10h10M5 13h10M5 16h10M5 19h6"/></svg><span>greeting<wbr>.txt</span></button>
      <a href="/cv"><svg viewBox="0 0 20 24" aria-hidden="true"><path d="M2 1h16v22H2z"/><path d="M5 5h4v5H5zM11 6h4M11 9h4M5 13h10M5 16h10M5 19h7"/></svg><span>cv</span></a>
    </div>
    <div class="win">
      <div class="title"><h2>greeting.txt</h2><button type="button" aria-label="Close greeting.txt">×</button></div>
      <p class="menu" aria-hidden="true"><span>File</span><span>Edit</span><span>View</span><span>Help</span></p>
      <div class="text" tabindex="0" role="region" aria-label="greeting.txt"></div>
    </div>
    <div class="bar"><span>boywhocriedniche</span><time></time></div>`
  const find = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!
  const win = find('.win'), text = find('.text'), file = find('[data-file]'), time = find('time')

  // The cursor hangs on to the last word, so it can never start a line alone.
  const paragraphs = greeting.trim().split(/\n\s*\n/)
  text.append(...paragraphs.map((words, i) => {
    const p = document.createElement('p')
    if (i < paragraphs.length - 1) { p.textContent = words; return p }
    const [, start, word] = words.match(/^(.*?)(\S*)$/s)!, end = document.createElement('span'), cursor = document.createElement('i')
    end.className = 'end'; cursor.className = still ? 'cursor' : 'cursor blink'; cursor.setAttribute('aria-hidden', 'true')
    end.append(word, cursor); p.append(start, end)
    return p
  }))
  /** A text that doesn't fit opens where the writer stopped. */
  const toEnd = () => { text.scrollTop = text.scrollHeight }
  file.onclick = () => { win.hidden = false; toEnd(); text.focus({ preventScroll: true }) }
  find('.title button').onclick = () => { win.hidden = true; file.focus({ preventScroll: true }) }

  const tell = () => { time.textContent = still ? CLOCK : new Date().toLocaleTimeString('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' }) }
  tell()
  if (!still) setInterval(tell, 5000)

  return {
    el, text, toEnd,
    /** Lays it on the glass. */
    place(corners: Corners | null) {
      el.style.visibility = corners ? '' : 'hidden'
      if (!corners) return
      const [a, b, c, d] = corners, far = ([x, y]: number[], [u, v]: number[]) => Math.hypot(x - u, y - v)
      const w = Math.round((far(a, b) + far(d, c)) / 2), h = Math.round((far(a, d) + far(b, c)) / 2)
      Object.assign(el.style, {
        width: `${w}px`, height: `${h}px`, transform: fit(w, h, corners),
        fontSize: `${Math.max(TEXT[Math.min(innerWidth, innerHeight) < 600 ? 'phone' : 'desk'], w * TEXT.share).toFixed(2)}px`,
      })
      el.classList.toggle('small', w < SMALL); el.classList.toggle('tiny', w < TINY)
    },
  }
}

export function mountDesktop(layer: Element, before: Element, stage: Stage) {
  const desk = createDesktop(new URLSearchParams(location.search).has('still'))
  layer.insertBefore(desk.el, before)
  const moved = () => { if (!desk.el.hidden) desk.place(stage.corners('screen_pc')) }
  const show = (on: boolean) => {
    const opens = on && desk.el.hidden
    desk.el.hidden = !on; moved()
    if (opens) desk.toEnd()
  }
  // The camera leaves before the engine has a new view to name, and every way out changes the hash.
  addEventListener('hashchange', () => { if (location.hash !== '#pc') show(false) })
  return { show, moved, focus: () => desk.text.focus({ preventScroll: true }) }
}
