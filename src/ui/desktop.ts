import greeting from '../content/greeting.txt?raw'
import type { ScreenPicture, Stage } from '../types'
import './desktop.css'

type Corners = [number, number][]
const W = 1024, H = 768, FINE = 2 // the one layout, in its own px, and how many dots each gets in the picture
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

/** Paints an element and all in it as it is laid out now: flat colours, borders, line drawings and words. Enough for a 1997 desktop. */
function paint(g: CanvasRenderingContext2D, el: Element) {
  const s = getComputedStyle(el), b = el.getBoundingClientRect()
  if (s.display === 'none' || !b.width) return
  if (el instanceof SVGSVGElement) {
    const v = el.viewBox.baseVal
    g.save(); g.translate(b.x, b.y); g.scale(b.width / v.width, b.height / v.height)
    for (const p of el.querySelectorAll('path')) {
      const line = getComputedStyle(p), path = new Path2D(p.getAttribute('d')!)
      if (line.fill !== 'none') { g.fillStyle = line.fill; g.fill(path) }
      g.strokeStyle = line.stroke; g.lineWidth = parseFloat(line.strokeWidth); g.stroke(path)
    }
    return g.restore()
  }
  g.fillStyle = s.backgroundColor; g.fillRect(b.x, b.y, b.width, b.height)
  const [top, right, bottom, left] = [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].map(parseFloat)
  if (top) { g.fillStyle = s.borderTopColor; g.fillRect(b.x, b.y, b.width, top) }
  if (left) { g.fillStyle = s.borderLeftColor; g.fillRect(b.x, b.y, left, b.height) }
  if (bottom) { g.fillStyle = s.borderBottomColor; g.fillRect(b.x, b.bottom - bottom, b.width, bottom) }
  if (right) { g.fillStyle = s.borderRightColor; g.fillRect(b.right - right, b.y, right, b.height) }
  g.save()
  if (s.overflowY !== 'visible') { g.beginPath(); g.rect(b.x + left, b.y + top, b.width - left - right, b.height - top - bottom); g.clip() }
  for (const node of el.childNodes) {
    if (node instanceof Element) { paint(g, node); continue }
    g.font = `${s.fontSize} ${s.fontFamily}`; g.fillStyle = s.getPropertyValue('--ink'); g.textBaseline = 'alphabetic'
    const up = g.measureText('x').fontBoundingBoxAscent, down = g.measureText('x').fontBoundingBoxDescent
    // Word by word, each where the browser put it, so the letters lie exactly under the ones that can be selected.
    for (const m of (node.textContent ?? '').matchAll(/\S+/g)) {
      const r = document.createRange(); r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length)
      let from = 0
      for (const part of r.getClientRects()) { // more than one when a long word is broken over two lines
        const share = r.getClientRects().length > 1 ? Math.round(part.width / (g.measureText(m[0]).width / m[0].length)) : m[0].length
        g.fillText(m[0].slice(from, from += share), part.x, part.y + (part.height + up - down) / 2)
      }
    }
    if (s.textDecorationLine === 'underline') g.fillRect(b.x, b.bottom - 5, b.width, 2)
  }
  g.restore()
}

/** The computer's screen: one open text file and a way to the CV. It is laid out once, at one size, and painted into the picture that
 *  the monitor shows in the room. The HTML itself lies over the glass with see-through letters: for selecting, scrolling, pressing and
 *  reading aloud. Letters of its own would be a second copy, and Firefox loses letters that lie in perspective. */
export function createDesktop(still: boolean, changed: (p: ScreenPicture) => void) {
  const el = document.createElement('section')
  el.className = 'desk'
  el.setAttribute('aria-label', 'Computer')
  Object.assign(el.style, { width: `${W}px`, height: `${H}px` })
  el.innerHTML = `
    <div class="icons">
      <button type="button" data-file><svg viewBox="0 0 20 24" aria-hidden="true"><path d="M2 1h11l5 5v17H2z"/><path d="M13 1v5h5M5 10h10M5 13h10M5 16h10M5 19h6"/></svg><span>greeting<wbr>.txt</span></button>
      <a href="/cv"><svg viewBox="0 0 20 24" aria-hidden="true"><path d="M2 1h16v22H2z"/><path d="M5 5h4v5H5zM11 6h4M11 9h4M5 13h10M5 16h10M5 19h7"/></svg><span>cv</span></a>
    </div>
    <div class="win">
      <div class="title"><h2>greeting.txt</h2><button type="button" aria-label="Close greeting.txt">×</button></div>
      <p class="menu" aria-hidden="true"><span><u>F</u>ile</span><span><u>E</u>dit</span><span><u>V</u>iew</span><span><u>H</u>elp</span></p>
      <div class="text" tabindex="0" role="region" aria-label="greeting.txt"></div>
    </div>
    <div class="bar"><span>boywhocriedniche</span><time></time></div>`
  const find = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!
  const win = find('.win'), text = find('.text'), file = find('[data-file]'), time = find('time')

  // The cursor hangs on to the last word, so it can never start a line alone.
  const paragraphs = greeting.trim().split(/\n\s*\n/), cursor = document.createElement('i')
  text.append(...paragraphs.map((words, i) => {
    const p = document.createElement('p')
    if (i < paragraphs.length - 1) { p.textContent = words; return p }
    const [, start, word] = words.match(/^(.*?)(\S*)$/s)!, end = document.createElement('span')
    end.className = 'end'; cursor.className = 'cursor'; cursor.setAttribute('aria-hidden', 'true')
    end.append(word, cursor); p.append(start, end)
    return p
  }))

  const canvas = document.createElement('canvas'); canvas.width = W * FINE; canvas.height = H * FINE
  const g = canvas.getContext('2d')!
  function repaint() {
    const was = el.style.transform, on = el.classList.contains('on')
    el.style.transform = 'none'; el.classList.remove('on') // measured flat and in its own colours; the browser never draws it like this
    const at = el.getBoundingClientRect(), c = cursor.getBoundingClientRect(), t = text.getBoundingClientRect()
    g.setTransform(FINE, 0, 0, FINE, -at.x * FINE, -at.y * FINE)
    paint(g, el)
    if (!win.hidden && text.scrollHeight > text.clientHeight + 1) { // a thin bar shows that there is more
      const k = t.height / text.scrollHeight
      g.fillStyle = '#6d6a5e'; g.fillRect(t.right - 11, t.y + 3 + text.scrollTop * k, 7, t.height * k - 6)
    }
    const shows = !win.hidden && c.y >= t.y && c.bottom <= t.bottom
    el.style.transform = was; el.classList.toggle('on', on)
    changed({ canvas, cursor: shows ? [(c.x - at.x) / W, (c.y - at.y) / H, c.width / W, c.height / H] : null })
  }
  /** A text that doesn't fit opens where the writer stopped. */
  const toEnd = () => { text.scrollTop = text.scrollHeight; repaint() }
  text.onscroll = repaint
  file.onclick = () => { win.hidden = false; toEnd(); text.focus({ preventScroll: true }) }
  find('.title button').onclick = () => { win.hidden = true; repaint(); file.focus({ preventScroll: true }) }

  const tell = () => {
    const now = still ? CLOCK : new Date().toLocaleTimeString('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' })
    if (now === time.textContent) return false
    time.textContent = now
    return true
  }
  tell()
  if (!still) setInterval(() => { if (tell()) repaint() }, 5000)

  return {
    el, text, toEnd,
    /** Lays it on the glass. */
    place(corners: Corners | null) { if (corners) el.style.transform = fit(W, H, corners) },
  }
}

export function mountDesktop(layer: Element, before: Element, stage: Stage) {
  const desk = createDesktop(new URLSearchParams(location.search).has('still'), p => stage.picture(p))
  layer.insertBefore(desk.el, before)
  let on = false
  const moved = () => { if (on) desk.place(stage.corners('screen_pc')) }
  const show = (is: boolean) => { on = is; desk.el.classList.toggle('on', is); desk.el.inert = !is; moved() }
  show(false)
  // Painted at once, and again when its letters are in. Loading them here means nobody ever sees others.
  desk.toEnd(); void document.fonts.load('38px Desk').then(desk.toEnd, () => {})
  // The camera leaves before the engine has a new view to name, and every way out changes the hash.
  addEventListener('hashchange', () => { if (location.hash !== '#pc') show(false) })
  return { show, moved, focus: () => desk.text.focus({ preventScroll: true }) }
}
