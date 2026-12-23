import greeting from '../content/greeting.txt?raw'
import { posts } from '../content/posts'
import { FACE, LOW } from '../render/style'
import type { ScreenPicture, Stage } from '../types'
import { cvText } from './cv'
import './desktop.css'
import { forget, paint } from './paint'

type Corners = [number, number][]
const W = 1024, H = 768, FINE = 2 // the desktop, in its own px, and how many dots each gets in the picture
const CLOCK = '14:07' // in pictures, so that they repeat
const SMALL = 520 // glass narrower than this, in CSS px, shows one window at a time

/** The transform that lays a w x h element on four corners, clockwise from top left. */
export function fit(w: number, h: number, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]: Corners) {
  const ax = x1 - x2, ay = y1 - y2, bx = x3 - x2, by = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3
  const d = ax * by - bx * ay, g = (sx * by - bx * sy) / d, k = (ax * sy - sx * ay) / d
  return `matrix3d(${[
    (x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w,
    (x3 - x0 + k * x3) / h, (y3 - y0 + k * y3) / h, 0, k / h,
    0, 0, 1, 0, x0, y0, 0, 1].map(n => n.toFixed(9)).join()})`
}

/** How wide the glass will be once the visitor sits down, in CSS px. Known beforehand from the camera, so the layout never changes on the way there. */
function glass() {
  const { fill, wide = Math.min(.96, fill * 1.05) } = FACE.pc[innerWidth < innerHeight ? 'portrait' : innerHeight <= LOW ? 'low' : 'landscape'] as { fill: number; wide?: number }
  return Math.min(innerHeight * fill * W / H, innerWidth * wide)
}
const between = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

const arrow = (d: string) => `<svg viewBox="0 0 10 10"><path d="${d}"/></svg>`
/** Something to scroll, with an old scroll bar. The bar is for the mouse: keys and screen readers use the text itself. */
const pane = (kind: string, inside: string, label = '') => `<div class="pane ${kind}"><div class="text"${label && ` tabindex="0" role="region" aria-label="${label}"`}>${inside}</div>
  <div class="sbar" aria-hidden="true"><b data-by="-1">${arrow('M5 3l3 4H2z')}</b><i><b class="thumb"></b></i><b data-by="1">${arrow('M5 7L2 3h6z')}</b></div></div>`
const win = (id: string, extra: string, inside: string) => `<div class="win" data-win="${id}" role="dialog" aria-label="${id}" hidden>
  <div class="title"><h2>${id}${extra && `<span aria-hidden="true"> - ${extra}</span>`}</h2><button type="button" aria-label="Close ${id}">×</button></div>${inside}</div>`
const icon = (id: string, words: string, d: string) => `<button type="button" data-open="${id}"><svg viewBox="0 0 20 24" aria-hidden="true">${d}</svg><span>${words}</span></button>`

const cv = cvText(3)
const HTML = `
  <div class="icons">
    ${icon('greeting.txt', 'greeting<wbr>.txt', '<path d="M2 1h11l5 5v17H2z"/><path d="M13 1v5h5M5 10h10M5 13h10M5 16h10M5 19h6"/>')}
    ${icon('cv', 'cv', '<path d="M2 1h16v22H2z"/><path d="M5 5h4v5H5zM11 6h4M11 9h4M5 13h10M5 16h10M5 19h7"/>')}
    ${icon('blog', 'blog', '<path d="M1 4h18v17H1z"/><path d="M1 8h18M7 8v13M3 11h2M3 14h2M3 17h2M10 11h7M10 14h7M10 17h5"/>')}
  </div>
  ${win('greeting.txt', '', `<p class="menu" aria-hidden="true"><span><u>F</u>ile</span><span><u>E</u>dit</span><span><u>V</u>iew</span><span><u>H</u>elp</span></p>${pane('note', '', 'greeting.txt')}`)}
  ${win('cv', 'Skrivbiträdet', `<div class="tools" aria-hidden="true"><s>${arrow('M2 1h4l2 2v6H2z')}</s><s>${arrow('M1 2h3l1 1h4v5H1z')}</s><s>${arrow('M1 1h8v8H1zM3 1v3h4V1M3 9V6h4v3')}</s><em>Maskin</em><em>12</em><s>F</s><s>K</s><s>U</s><span class="count"></span></div>
  <div class="ruler" aria-hidden="true"><svg viewBox="0 0 640 16"><path d="M0 0h640v16H0z"/><path d="${Array.from({ length: 65 }, (_, i) => `M${i * 10} 16v-${i % 8 ? i % 4 ? 4 : 7 : 11}`).join('')}"/></svg></div>
  ${pane('desk-grey', `<div class="flow"><div class="sheets" aria-hidden="true"></div>${cv.head}${cv.body}</div>`, 'cv')}`)}
  ${win('blog', '', posts.length ? `<div class="reader">${pane('list', `<nav aria-label="Posts"><ul></ul></nav>`)}<div class="post"><button type="button" class="all">« Posts</button>${pane('page', '', 'blog')}</div></div>` : pane('page', '<p>Nothing here yet.</p>', 'blog'))}
  <div class="bar"><span class="who">boywhocriedniche</span><div class="tasks" role="group" aria-label="Open windows">${['greeting.txt', 'cv', 'blog'].map(id => `<button type="button" data-open="${id}" aria-label="${id} window">${id}</button>`).join('')}</div><time></time></div>
  <p id="newtab" hidden>Opens in a new tab</p>`

/** The computer: a greeting, the CV and the blog in windows. It is laid out at one size and painted into the picture that the monitor
 *  shows in the room. The HTML itself lies over the glass, too thin to see: for selecting, scrolling, pressing and reading aloud. Letters
 *  of its own would be a second copy, and Firefox loses letters that lie in perspective. */
export function createDesktop(still: boolean, changed: (p: ScreenPicture) => void, play: (sound: string) => void = () => {}) {
  const el = document.createElement('section')
  el.className = 'desk'
  el.setAttribute('aria-label', 'Computer')
  el.innerHTML = HTML
  const find = <T extends HTMLElement>(s: string, from: Element = el) => from.querySelector<T>(s)!
  const all = <T extends HTMLElement>(s: string, from: Element = el) => [...from.querySelectorAll<T>(s)]
  const time = find('time'), wins = Object.fromEntries(all('.win').map(w => [w.dataset.win!, w])), order: string[] = [] // the last one lies on top
  const note = find('.note .text'), flow = find('.flow'), count = find('.count')
  let small = false, dot = 2

  // ---------- greeting.txt ----------
  // The cursor hangs on to the last word, so it can never start a line alone.
  const paragraphs = greeting.trim().split(/\n\s*\n/), cursor = document.createElement('i')
  note.append(...paragraphs.map((words, i) => {
    const p = document.createElement('p')
    if (i < paragraphs.length - 1) { p.textContent = words; return p }
    const [, start, word] = words.match(/^(.*?)(\S*)$/s)!, end = document.createElement('span')
    end.className = 'end'; cursor.className = 'cursor'; cursor.setAttribute('aria-hidden', 'true')
    end.append(word, cursor); p.append(start, end)
    return p
  }))

  // ---------- the picture ----------
  const canvas = document.createElement('canvas'); canvas.width = W * FINE; canvas.height = H * FINE
  const g = canvas.getContext('2d')!
  /** Every scroll bar where its text is, and the page number. */
  function bars() {
    for (const [bar, track, thumb, now, seen, whole, tall] of all('.sbar').filter(b => b.offsetWidth).map(b => {
      const t = b.previousElementSibling!, i = find('i', b)
      return [b, i, find('.thumb', b), t.scrollTop, t.clientHeight, t.scrollHeight, i.clientHeight] as const
    })) {
      const size = Math.max(track.offsetWidth, tall * seen / whole)
      bar.classList.toggle('full', whole <= seen + 1)
      Object.assign(thumb.style, { height: `${size}px`, top: `${whole > seen ? (tall - size) * now / (whole - seen) : 0}px` })
    }
    const sheets = all('.sheet'), t = flow.parentElement!, middle = t.scrollTop + t.clientHeight / 2
    if (sheets.length) count.textContent = `Page ${Math.max(1, sheets.filter(s => s.offsetTop + flow.offsetTop < middle).length)} of ${sheets.length}`
  }
  let asked = 0, part: Element | null = null
  /** Everything, or only the front window: enough when it scrolls, and much less work. */
  function repaint(only: Element | null = null) {
    cancelAnimationFrame(asked); asked = 0; part = null
    bars()
    const was = el.style.transform
    el.style.transform = 'none' // measured flat; the browser never draws it like this
    const at = el.getBoundingClientRect(), c = cursor.getBoundingClientRect(), t = note.getBoundingClientRect()
    g.setTransform(FINE, 0, 0, FINE, -at.x * FINE, -at.y * FINE)
    paint(g, only ?? el, at, dot)
    const covers = order.slice(order.indexOf('greeting.txt') + 1).map(id => wins[id].getBoundingClientRect())
    const shows = order.includes('greeting.txt') && c.width && c.y >= t.y && c.bottom <= t.bottom && !covers.some(b => b.left < c.right && b.right > c.x && b.top < c.bottom && b.bottom > c.y)
    el.style.transform = was
    changed({ canvas, cursor: shows ? [(c.x - at.x) / W, (c.y - at.y) / H, c.width / W, c.height / H] : null })
  }
  /** Once per frame, however much happens in it. */
  const later = () => { part = null; asked ||= requestAnimationFrame(() => repaint(part)) }
  const scrolled = (e: Event) => { const all = asked && !part, w = (e.target as Element).closest('.front'); later(); if (!all) part = w }

  /** Sheets of A4 behind the CV. What would be cut by the end of one moves to the next, together with the headings right above it. */
  function sheets() {
    const wide = flow.offsetWidth
    if (!wide) return
    const tall = Math.round(wide * 1.414), gap = 26, edge = parseFloat(getComputedStyle(flow).paddingTop), parts = all(':is(h3,h4,h5,p,li,dt,dd)', flow)
    for (const p of parts) p.style.paddingTop = ''
    const where = parts.map(p => ({ p, top: p.offsetTop, end: p.offsetTop + p.offsetHeight, leads: p.matches('h4,h5,dt,.when') }))
    let moved = 0, page = 0
    for (let i = 0, first = 0; i < where.length; first = ++i) {
      while (where[i].leads && i < where.length - 1) i++
      if (where[i].end + moved <= page * (tall + gap) + tall - edge) continue
      const push = ++page * (tall + gap) + edge - where[first].top - moved
      where[first].p.style.paddingTop = `${push}px`; moved += push
    }
    find('.sheets').innerHTML = Array.from({ length: page + 1 }, (_, i) => `<div class="sheet" style="top:${i * (tall + gap)}px;height:${tall}px"></div>`).join('')
    flow.style.height = `${(page + 1) * (tall + gap) - gap}px`
  }

  // ---------- windows ----------
  const top = () => order.at(-1)
  function arrange() {
    for (const [id, w] of Object.entries(wins)) {
      w.hidden = !order.includes(id); w.style.zIndex = String(order.indexOf(id) + 1); w.classList.toggle('front', id === top())
      const task = find(`.tasks [data-open="${id}"]`)
      task.classList.toggle('on', id === top()); task.hidden = small ? !order.length : w.hidden
      if (id === top()) task.setAttribute('aria-current', 'true'); else task.removeAttribute('aria-current')
    }
    el.classList.toggle('busy', order.length > 0)
  }
  const front = (id: string) => { if (id !== top()) { order.splice(order.indexOf(id), 1); order.push(id); arrange(); later() } }
  /** Where the keyboard goes in a window: the text, or the list of posts. */
  const hold = (id: string | undefined) => { if (id) (all('.text[tabindex],nav button', wins[id]).find(t => t.offsetWidth) ?? find('button', wins[id])).focus({ preventScroll: true }) }
  function open(id: string) {
    if (order.includes(id)) front(id)
    else {
      order.push(id); arrange()
      if (id === 'cv') sheets()
      if (id === 'greeting.txt') toEnd()
      later(); play('disk')
    }
    hold(id)
  }
  function shut(id: string) {
    order.splice(order.indexOf(id), 1); arrange(); later()
    if (small && order.length) hold(top()); else find(`.icons [data-open="${id}"]`).focus({ preventScroll: true })
  }
  /** A text that doesn't fit opens where the writer stopped. */
  const toEnd = () => { note.scrollTop = note.scrollHeight }

  // ---------- blog ----------
  const reader = el.querySelector<HTMLElement>('.reader'), post = el.querySelector<HTMLElement>('.page .text')!
  function read(name: string) {
    const p = posts.find(p => p.name === name)
    if (!p) return
    post.innerHTML = `<h3></h3><p class="when"><time datetime="${p.date}">${p.date}</time></p>${p.html}`
    find('h3', post).textContent = p.title; post.setAttribute('aria-label', p.title); post.scrollTop = 0
    outside(post)
    for (const img of all<HTMLImageElement>('img', post)) img.onload = () => later()
    for (const b of all('nav button')) if (b.dataset.post === name) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current')
    later()
  }
  /** Other addresses open beside the site. A post or a heading stays in the reader. */
  function outside(from: Element) {
    for (const a of all<HTMLAnchorElement>('a[href]', from)) {
      const to = a.getAttribute('href')!, name = to.match(/^\/blog\/([a-z0-9-]+)\/?$/)?.[1]
      if (to.startsWith('#') || posts.some(p => p.name === name)) continue
      a.target = '_blank'; a.rel = 'noopener'; a.setAttribute('aria-describedby', 'newtab')
    }
  }
  if (reader) {
    find('nav ul').append(...posts.map(p => {
      const li = document.createElement('li'), b = document.createElement('button'), title = document.createElement('span'), date = document.createElement('time')
      b.type = 'button'; b.dataset.post = p.name; title.textContent = p.title; date.dateTime = date.textContent = p.date
      b.append(title, ' ', date); li.append(b)
      return li
    }))
    read(posts[0].name)
  }
  outside(flow)

  // ---------- mouse, finger and keys ----------
  /** From the window to the desktop's own px: the glass is seen a little from the side. */
  const inside = (e: PointerEvent) => { const p = new DOMMatrix(el.style.transform).inverse().transformPoint({ x: e.clientX, y: e.clientY }); return { x: p.x / p.w, y: p.y / p.w } }
  let drag: ((e: PointerEvent) => void) | null = null, again = 0
  const stop = () => { drag = null; clearInterval(again); later() }
  let start: [Node, number] | null = null // where a drag over the words began
  el.addEventListener('pointerdown', e => {
    const on = e.target as Element, w = on.closest<HTMLElement>('.win'), bar = on.closest<HTMLElement>('.sbar'), title = on.closest('.title')
    if (e.button) return
    start = null
    if (on.closest('a,button,.sbar,.title')) play('click')
    if (w) front(w.dataset.win!)
    later()
    const from = inside(e)
    if (bar) {
      const t = bar.previousElementSibling as HTMLElement, track = find('i', bar), thumb = find('.thumb', bar), by = Number(on.closest<HTMLElement>('[data-by]')?.dataset.by ?? 0), top0 = t.scrollTop
      if (t.tabIndex === 0) t.focus({ preventScroll: true })
      if (on === thumb) drag = e => { t.scrollTop = top0 + (inside(e).y - from.y) * (t.scrollHeight - t.clientHeight) / (track.clientHeight - thumb.offsetHeight) }
      else {
        // Measured now, with the desktop flat, so that it holds however the glass leans.
        let y = from.y
        for (let o: HTMLElement | null = track; o && o !== el; o = o.offsetParent as HTMLElement | null) y -= o.offsetTop + (o === track ? 0 : o.clientTop)
        const step = () => {
          const at = thumb.offsetTop, way = by || (y < at ? -1 : y > at + thumb.offsetHeight ? 1 : 0)
          t.scrollTop += way * (by ? parseFloat(getComputedStyle(t).fontSize) * 2.4 : t.clientHeight * .9); bars()
        }
        step(); clearInterval(again); again = window.setInterval(() => { if (Date.now() > wait) step() }, 70)
        const wait = Date.now() + 350
      }
    } else if (title && w && !on.closest('button') && !small) {
      const x = w.offsetLeft, y = w.offsetTop, floor = find('.bar').offsetTop
      drag = e => {
        const p = inside(e) // never over the edge of the glass, never under the bar
        Object.assign(w.style, { left: `${between(x + p.x - from.x, 0, W - w.offsetWidth)}px`, top: `${between(y + p.y - from.y, 0, floor - w.offsetHeight)}px` })
        later()
      }
    } else return
    el.setPointerCapture(e.pointerId)
  })
  el.addEventListener('pointermove', e => {
    drag?.(e)
    const s = getSelection()
    if (e.buttons & 1 && !drag && !start && s?.anchorNode) start = [s.anchorNode, s.anchorOffset]
  })
  for (const e of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(e, stop)
  // A press on a bar must not take the keyboard away from the text, or start to select it.
  el.addEventListener('mousedown', e => { if ((e.target as Element).closest('.sbar,.title') && !(e.target as Element).closest('button')) e.preventDefault() })
  let under: Element | null = null
  el.addEventListener('pointerover', e => { const now = (e.target as Element).closest('button'); if (now !== under) { under = now; later() } })
  el.addEventListener('pointerleave', () => { under = null; later() })

  el.addEventListener('click', e => {
    const on = e.target as Element, b = on.closest('button'), a = on.closest('a')
    if (b?.dataset.open) open(b.dataset.open)
    else if (b?.dataset.post) { read(b.dataset.post); reader!.classList.add('reading'); if (small) hold('blog'); later() }
    else if (b?.matches('.all')) { reader!.classList.remove('reading'); find('nav [aria-current]').focus({ preventScroll: true }); later() }
    else if (b) shut(b.closest<HTMLElement>('.win')!.dataset.win!)
    if (!a || a.target) return
    e.preventDefault()
    const to = a.getAttribute('href')!
    if (!to.startsWith('#')) { read(to.split('/')[2]); return post.focus({ preventScroll: true }) }
    const heading = all('[data-id]', post).find(h => h.dataset.id === to.slice(1))
    if (heading) post.scrollTop = heading.offsetTop - 12
  })
  el.addEventListener('focusin', e => { const w = (e.target as Element).closest<HTMLElement>('.win'); if (w) front(w.dataset.win!); later() })
  el.addEventListener('focusout', later)
  el.addEventListener('scroll', scrolled, true)
  // "Select all" means the text one is in, not everything on the site.
  el.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'a') return
    e.preventDefault(); getSelection()!.selectAllChildren(find('.text[tabindex]', wins[top() ?? 'cv']))
  })
  let marked = false
  document.addEventListener('selectionchange', () => {
    const s = getSelection()
    // Under perspective Chromium lets the start follow the mouse from about one place in eight, and nothing gets marked. So hold it.
    if (start && s?.isCollapsed && s.focusNode && el.contains(start[0]) && (s.focusNode !== start[0] || s.focusOffset !== start[1])) return s.setBaseAndExtent(...start, s.focusNode, s.focusOffset)
    const now = !!s && !s.isCollapsed && el.contains(s.anchorNode)
    if (now || marked) later()
    marked = now
  })

  // ---------- sizes ----------
  function layout() {
    const scale = glass() / W, ends = all('.text').map(t => [t, t.scrollTop / Math.max(1, t.scrollHeight - t.clientHeight)] as const)
    small = glass() < SMALL; dot = Math.max(2, Math.round(1.5 / scale))
    el.classList.toggle('small', small)
    el.style.fontSize = `${small ? Math.round(between(16 / scale, 34, 44)) : 38}px`
    el.style.setProperty('--doc', `${small ? Math.round(between(15.5 / scale, 34, 42)) : Math.round(between(17 / scale, 22, 34))}px`)
    arrange(); sheets()
    for (const [t, at] of ends) t.scrollTop = at * (t.scrollHeight - t.clientHeight)
    repaint()
  }
  let size = glass()
  addEventListener('resize', () => { if (size !== (size = glass())) layout() })

  const tell = () => {
    const now = still ? CLOCK : new Date().toLocaleTimeString('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' })
    if (now === time.textContent) return false
    time.textContent = now
    return true
  }
  tell()
  if (!still) setInterval(() => { if (tell()) repaint() }, 5000)

  return {
    el, focus: () => (top() ? hold(top()) : find('.icons button').focus({ preventScroll: true })),
    /** The first look, and again when the letters are in. */
    start() { if (!order.length) order.push('greeting.txt'); forget(); layout(); toEnd(); repaint() },
    /** Lays it on the glass. */
    place(corners: Corners | null) { if (corners) el.style.transform = fit(W, H, corners) },
  }
}

export function mountDesktop(layer: Element, before: Element, stage: Stage) {
  const desk = createDesktop(new URLSearchParams(location.search).has('still'), p => stage.picture(p), name => stage.sound.play(name))
  layer.insertBefore(desk.el, before)
  let on = false
  const moved = () => { if (on) desk.place(stage.corners('screen_pc')) }
  const show = (is: boolean) => { on = is; desk.el.classList.toggle('on', is); desk.el.inert = !is; moved() }
  show(false)
  // Painted at once, and again when its letters are in. Loading them here means nobody ever sees others.
  desk.start(); void Promise.all(['38px Desk', '24px Page', '700 24px Page'].map(f => document.fonts.load(f))).then(desk.start, () => {})
  // The camera leaves before the engine has a new view to name, and every way out changes the hash.
  addEventListener('hashchange', () => { if (location.hash !== '#pc') show(false) })
  return { show, moved, focus: desk.focus }
}
