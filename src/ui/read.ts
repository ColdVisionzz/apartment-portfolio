import { cereal, projects, type Toy } from '../content/content'
import { jobs } from '../content/jobs'
import { cvText } from './cv'
import './read.css'

const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)

/** The text of a held object, as real HTML that looks like that object. A native dialog traps focus and closes on Esc. */
export function openRead(root: HTMLElement, id: string) {
  const [, kind, which] = id.match(/^(book|figurine)_(\w+)$/) ?? [, id, '']
  const html = kind === 'cereal' ? carton() : kind === 'book' ? book(Number(which)) : kind === 'figurine' ? leaflet(which as Toy) : kind === 'cv' ? sheet() : ''
  if (!html) return
  const d = document.createElement('dialog')
  d.className = `read ${kind} ${id}`
  d.setAttribute('aria-labelledby', 'read-title')
  d.innerHTML = html
  d.querySelector('button')!.onclick = () => d.close()
  // A press on the dimmed room closes it. Presses inside must not reach the held object behind.
  d.onclick = e => { if (e.target === d) d.close() }
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'wheel'] as const) d.addEventListener(type, e => e.stopPropagation(), { passive: true })
  d.onclose = () => d.remove()
  root.append(d)
  d.showModal()
}

/** The leaflet of a held figurine, open beside it. Part of the page, not a dialog: turning the figurine goes on while this is read. */
export function openBeside(root: HTMLElement, id: string) {
  const a = document.createElement('aside')
  a.className = `read figurine beside ${id}`
  a.setAttribute('aria-labelledby', 'read-title')
  a.innerHTML = leaflet(id.replace('figurine_', '') as Toy, false)
  root.append(a)
  return a
}

const CLOSE = '<button type="button">Close</button>'
const SCROLLS = 'tabindex="0" role="region" aria-labelledby="read-title"'

/** The back of the box, unfolded. Our own text, so it needs no escaping. */
function carton() {
  const { title, steps, story, side } = cereal
  return `
    <header><h2 id="read-title">${title}</h2>${CLOSE}</header>
    <div class="print" ${SCROLLS}>
      <ol>${steps.map(s => `<li><h3>${s.title}</h3><p>${s.text}</p></li>`).join('')}</ol>
      <section class="story"><h3>${story.title}</h3><p>${story.text}</p><p class="source">${story.source}</p></section>
      <dl>${side.map(s => `<div><dt>${s.title}</dt><dd>${s.text}</dd></div>`).join('')}</dl>
    </div>`
}

/** The CV from the letter slot: the text of /cv on a sheet of paper. */
function sheet() {
  const { head, body } = cvText(2, 'sheet-')
  return `${CLOSE}<div class="print" tabindex="0" role="region" aria-labelledby="read-title">
    ${head.replace('<h2>', '<h2 id="read-title">')}<p class="plain"><a href="/cv">Plain version</a></p>
    ${body.replace(/<a (href="http[^>]*)>(.*?)<\/a>/g, '<a $1 target="_blank" rel="noopener">$2<span class="vh"> (opens in a new tab)</span></a>')}</div>`
}

/** The job book, open. Its title page on the left, what it says on the right. */
function book(n: number) {
  const job = jobs[n - 1]
  if (!job) return ''
  return `${CLOSE}
    <div class="print" ${SCROLLS}>
      <div class="leaf"><h2 id="read-title">${esc(job.role)}</h2><p class="company">${esc(job.company)}</p><p class="years">${esc(job.from)} to ${esc(job.to)}</p></div>
      <div class="leaf"><ul>${job.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>
    </div>`
}

// The series, as the factory drew them. 40 x 52, one ink.
const TOYS: Record<Toy, string> = {
  door: '<path d="M7 2h26v41H7z"/><path class="cut" d="M11 43V6h18v37M23 22h5M15 31h10"/><path d="M3 43h34v5H3z"/>',
  player: '<path d="M1 11h9v30H1zM30 11h9v30h-9zM11 6h18v35H11z"/><g class="hole"><circle cx="20" cy="17" r="7.4"/><circle cx="5.5" cy="31" r="2.8"/><circle cx="34.5" cy="31" r="2.8"/></g><circle cx="20" cy="17" r="2.2"/><path class="cut" d="M14 30h12M14.5 36h1M19.5 36h1M24.5 36h1"/><path d="M3 43h34v5H3z"/>',
  suitcase: '<path class="line wide" d="M14 12V6h12v6"/><path d="M5 12h30v29H5z"/><path class="cut" d="M12 27h15M22 22l5 5-5 5"/><path d="M3 43h34v5H3z"/>',
  bouncer: '<circle cx="20" cy="10" r="7"/><path d="M12 10a8 8 0 0 1 16 0" class="line"/><path d="M4 20h32l-3 24H7z"/><path class="cut" d="M8 29h24M10 33h20"/>',
  padlock: '<path class="line wide" d="M13 20v-7a7 7 0 0 1 14 0v7"/><path d="M9 19h22v17H9z"/><path class="cut" d="M20 25v5"/><path d="M4 38h32v4H4zM7 42h3v6H7zM30 42h3v6h-3z"/>',
  light: '<path d="M12 2h16v31H12z"/><g class="hole"><circle cx="20" cy="8" r="3.4"/><circle cx="20" cy="17.5" r="3.4"/></g><path class="line" d="M12 22l-7 7M28 22l7 8M17 33v14M23 33v14"/>',
}

/** The folded leaflet that came with the toy. */
function leaflet(toy: Toy, closes = true) {
  const p = projects.find(p => p.toy === toy)
  if (!p) return ''
  const link = (url: string, label: string) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}<span class="vh"> (opens in a new tab)</span></a>`
  return `
    <header><h2 id="read-title">${esc(p.name)}</h2>${closes ? CLOSE : ''}</header>
    <div class="print" ${SCROLLS}>
      <p class="about">${esc(p.about)}</p>
      ${p.worthKnowing ? `<p class="fold"><b>Worth knowing:</b> ${esc(p.worthKnowing)}</p>` : ''}
      <p class="fold"><b>Built with:</b> ${esc(p.builtWith)}.</p>
      <p class="fold links">${p.demo ? link(p.demo.url, 'Demo') : ''}${link(p.code.url, p.code.label)}${p.demo ? `<small>${esc(p.demo.note)}.</small>` : ''}</p>
      <div class="fold series" aria-hidden="true"><span>Samla hela serien</span>${projects.map(p => `<svg viewBox="0 0 40 50"${p.toy === toy ? ' class="this"' : ''}>${TOYS[p.toy]}</svg>`).join('')}</div>
    </div>`
}
