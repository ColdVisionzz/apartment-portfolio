// Paints HTML into a canvas, as it is laid out now: flat colours, borders, line drawings, pictures, words, the selection and the focus line.
// Enough for a 1997 desktop. Nothing outside `clip` is measured further, so a long text costs no more than what shows of it.
type Clip = { left: number; top: number; right: number; bottom: number }
type G = CanvasRenderingContext2D

const range = document.createRange()
const metrics = new Map<string, [up: number, down: number]>()
const across = (a: Clip, b: Clip): Clip => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) })
const apart = (a: Clip, b: Clip) => a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom
const box = (g: G, c: Clip, colour: string, dx = 0, dy = 0) => { g.fillStyle = colour; g.fillRect(c.left + dx, c.top + dy, c.right - c.left, c.bottom - c.top) }

const TILE = 384
let tile: HTMLCanvasElement | null = null
/** Old, slightly yellow paper from a scanner: grain and a few specks, the same every time. Opaque and dot for dot, which is quick to copy in every browser. */
function paper(g: G, c: Clip, colour: string, clip: Clip) {
  const fine = g.getTransform().a, round = (n: number) => Math.round(n * fine) / fine
  if (!tile) {
    tile = document.createElement('canvas'); tile.width = tile.height = TILE * fine
    const p = tile.getContext('2d')!
    let seed = 7
    const next = () => (seed = seed * 16807 % 2147483647) / 2147483647
    p.scale(fine, fine); p.fillStyle = colour; p.fillRect(0, 0, TILE, TILE)
    for (let i = 0; i < 9000; i++) { p.fillStyle = next() < .6 ? '#6b551c0c' : '#fffdf014'; p.fillRect(next() * TILE, next() * TILE, 2 + next() * 3, 2 + next() * 3) }
    for (let i = 0; i < 16; i++) { p.fillStyle = '#3a301c55'; p.fillRect(next() * TILE, next() * TILE, 1.5 + next() * 1.5, 1.5) }
  }
  g.save(); g.beginPath(); g.rect(c.left, c.top, c.right - c.left, c.bottom - c.top); g.clip()
  for (let y = c.top; y < Math.min(c.bottom, clip.bottom); y += TILE) if (y + TILE > clip.top) for (let x = c.left; x < c.right; x += TILE) g.drawImage(tile, round(x), round(y), TILE, TILE)
  g.restore()
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], LEVELS = 3
const few = new WeakMap<HTMLImageElement, HTMLCanvasElement>()
/** A picture in big dots and 27 colours. */
function dots(img: HTMLImageElement, w: number, h: number) {
  const had = few.get(img)
  if (had?.width === w && had.height === h) return had
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.imageSmoothingQuality = 'high'; g.fillStyle = '#e8e5d6'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h)
  const all = g.getImageData(0, 0, w, h), d = all.data
  for (let i = 0; i < d.length; i++) if (i % 4 < 3) {
    const n = i >> 2, push = (BAYER[(n % w % 4) + (Math.floor(n / w) % 4) * 4] + .5) / 16 - .5
    d[i] = Math.min(LEVELS - 1, Math.max(0, Math.round(d[i] / 255 * (LEVELS - 1) + push))) * 255 / (LEVELS - 1)
  }
  g.putImageData(all, 0, 0); few.set(img, c)
  return c
}

/** Where the letters stand in a line box: the browser puts the middle of ascent and descent in the middle of it. */
function base(g: G, s: CSSStyleDeclaration) {
  g.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`
  let m = metrics.get(g.font)
  if (!m) { const t = g.measureText('x'); metrics.set(g.font, m = [t.fontBoundingBoxAscent, t.fontBoundingBoxDescent]) }
  return (r: DOMRect) => r.y + (r.height + m[0] - m[1]) / 2
}
/** Fonts have arrived: measure them again. */
export const forget = () => metrics.clear()

function text(g: G, node: Text, s: CSSStyleDeclaration, clip: Clip, line: boolean, selected: Range[]) {
  const words = [...node.data.matchAll(/\S+/g)]
  if (!words.length) return
  range.selectNodeContents(node)
  const lines = [...range.getClientRects()].filter(r => !apart(r, clip))
  if (!lines.length) return
  const at = base(g, s), size = parseFloat(s.fontSize)
  // Word by word, each where the browser put it, so the letters lie exactly under the ones that can be selected.
  const placed: [string, number, number][] = []
  for (const m of words) {
    range.setStart(node, m.index); range.setEnd(node, m.index + m[0].length)
    const r = range.getBoundingClientRect()
    if (apart(r, clip)) { if (r.top >= clip.bottom) break; continue }
    const parts = r.height > size * 1.9 ? [...range.getClientRects()] : [r] // a long word broken over several lines
    let from = 0
    for (const part of parts) {
      const share = parts.length > 1 ? Math.round(part.width / (g.measureText(m[0]).width / m[0].length)) : m[0].length
      placed.push([m[0].slice(from, part === parts.at(-1) ? undefined : from + share), part.x, at(part)]); from += share
    }
  }
  const write = (colour: string) => {
    g.fillStyle = colour
    for (const [word, x, y] of placed) g.fillText(word, x, y)
    if (line) for (const r of lines) g.fillRect(r.x, Math.round(at(r) + size * .1), r.width, Math.max(2, size / 14))
  }
  write(s.color)
  for (const sel of selected) if (sel.intersectsNode(node)) {
    range.setStart(node, sel.startContainer === node ? sel.startOffset : 0); range.setEnd(node, sel.endContainer === node ? sel.endOffset : node.length)
    if (range.collapsed) continue
    g.save(); g.beginPath()
    for (const r of range.getClientRects()) g.rect(r.x, r.y, r.width, r.height)
    g.clip(); g.fillStyle = '#2c3f66'; g.fillRect(clip.left, clip.top, clip.right - clip.left, clip.bottom - clip.top); write('#f7f4e6'); g.restore()
  }
}

/** `dot` is how big a dot of a picture is, in the same px as the layout. */
export function paint(g: G, el: Element, clip: Clip, dot: number, line = false, selected = ranges()) {
  const b = el.getBoundingClientRect()
  if (b.width <= 1 || apart(b, clip)) return
  const s = getComputedStyle(el)
  if (el instanceof SVGSVGElement) {
    const v = el.viewBox.baseVal
    g.save(); g.translate(b.x, b.y); g.scale(b.width / v.width, b.height / v.height)
    for (const p of el.querySelectorAll('path')) {
      const look = getComputedStyle(p), path = new Path2D(p.getAttribute('d')!)
      if (look.fill !== 'none') { g.fillStyle = look.fill; g.fill(path) }
      if (look.stroke !== 'none') { g.strokeStyle = look.stroke; g.lineWidth = parseFloat(look.strokeWidth); g.stroke(path) }
    }
    return g.restore()
  }
  if (el instanceof HTMLImageElement) {
    box(g, b, '#8d8a7c')
    if (!el.naturalWidth) return
    g.imageSmoothingEnabled = false; g.drawImage(dots(el, Math.max(1, Math.round(b.width / dot)), Math.max(1, Math.round(b.height / dot))), b.x, b.y, b.width, b.height)
    return
  }
  const shade = s.boxShadow.match(/^(.+\)) (-?[\d.]+)px (-?[\d.]+)px/)
  if (shade) box(g, b, shade[1], Number(shade[2]), Number(shade[3]))
  if (s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent') for (const r of s.display === 'inline' ? el.getClientRects() : [b]) box(g, r, s.backgroundColor)
  if (el.classList.contains('sheet')) {
    paper(g, b, s.backgroundColor, clip)
    g.save(); g.translate(b.x, b.y)
    // Punched, like everything that once stood in a binder.
    for (const y of [.36, .64]) { g.beginPath(); g.arc(b.width * .032, b.height * y, b.width * .0125, 0, 7); g.fillStyle = '#77746a'; g.fill(); g.strokeStyle = '#57544b'; g.lineWidth = 1.5; g.stroke() }
    g.restore()
  }
  const [top, right, bottom, left] = [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].map(parseFloat)
  if (top) box(g, { ...edges(b), bottom: b.top + top }, s.borderTopColor)
  if (left) box(g, { ...edges(b), right: b.left + left }, s.borderLeftColor)
  if (bottom) box(g, { ...edges(b), top: b.bottom - bottom }, s.borderBottomColor)
  if (right) box(g, { ...edges(b), left: b.right - right }, s.borderRightColor)
  if (s.display === 'list-item' && s.listStyleType !== 'none') {
    range.selectNodeContents(el)
    const first = range.getClientRects()[0], size = parseFloat(s.fontSize)
    if (first) {
      const y = base(g, s)(first), n = [...el.parentElement!.children].indexOf(el) + ((el.parentElement as HTMLOListElement).start || 1)
      g.fillStyle = s.color
      if (s.listStyleType === 'decimal') { const t = `${n}.`; g.fillText(t, b.x - size * .4 - g.measureText(t).width, y) } else g.fillRect(b.x - size * .7, y - size * .4, size * .24, size * .24)
    }
  }
  const cut = s.overflowY !== 'visible', inner = cut ? across(clip, { left: b.left + left, top: b.top + top, right: b.right - right, bottom: b.bottom - bottom }) : clip
  if (cut) { g.save(); g.beginPath(); g.rect(inner.left, inner.top, inner.right - inner.left, inner.bottom - inner.top); g.clip() }
  const under = line || s.textDecorationLine === 'underline'
  const kids = [...el.childNodes]
  if (el.classList.contains('desk')) kids.sort((a, b) => depth(a) - depth(b)) // windows lie on each other
  for (const node of kids) if (node instanceof Element) paint(g, node, inner, dot, under, selected); else if (node instanceof Text) text(g, node, s, inner, under, selected)
  if (cut) g.restore()
  if (el === document.activeElement && el.matches(':focus-visible')) {
    // Light and dark by turns, so it shows on anything.
    const off = el.matches('.text a') ? -3 : 2.5 // round a link's letters, inside anything larger
    for (const r of s.display === 'inline' ? el.getClientRects() : [b]) for (const [colour, from] of [['#1b1a16', 0], ['#f7f4e6', 5]] as const) {
      g.setLineDash([5, 5]); g.lineDashOffset = from; g.strokeStyle = colour; g.lineWidth = 3; g.strokeRect(r.x + off, r.y + off, r.width - 2 * off, r.height - 2 * off); g.setLineDash([])
    }
  }
}
const edges = ({ left, top, right, bottom }: DOMRect): Clip => ({ left, top, right, bottom })
const depth = (n: Node) => n instanceof HTMLElement ? Number(n.style.zIndex) || 0 : 0
const ranges = () => { const s = getSelection(); return s && !s.isCollapsed ? Array.from({ length: s.rangeCount }, (_, i) => s.getRangeAt(i)) : [] }
