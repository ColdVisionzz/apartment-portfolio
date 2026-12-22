import { cereal } from '../content/content'
import './read.css'

/** The text of a held object, as real HTML. A native dialog traps focus and closes on Esc. */
export function openRead(root: HTMLElement, id: string) {
  if (id !== 'cereal') return
  const { title, steps, story, side } = cereal
  const d = document.createElement('dialog')
  d.className = 'carton'
  d.setAttribute('aria-labelledby', 'carton-title')
  // All of this is our own text from content.ts, so it needs no escaping.
  d.innerHTML = `
    <header><h2 id="carton-title">${title}</h2><button type="button">Close</button></header>
    <div class="print" tabindex="0" role="region" aria-labelledby="carton-title">
      <ol>${steps.map(s => `<li><h3>${s.title}</h3><p>${s.text}</p></li>`).join('')}</ol>
      <section class="story"><h3>${story.title}</h3><p>${story.text}</p><p class="source">${story.source}</p></section>
      <dl>${side.map(s => `<div><dt>${s.title}</dt><dd>${s.text}</dd></div>`).join('')}</dl>
    </div>`
  d.querySelector('button')!.onclick = () => d.close()
  // A press on the dimmed room closes it. Presses inside must not reach the held box behind.
  d.onclick = e => { if (e.target === d) d.close() }
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'wheel'] as const) d.addEventListener(type, e => e.stopPropagation(), { passive: true })
  d.onclose = () => d.remove()
  root.append(d)
  d.showModal()
}
