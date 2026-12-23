import { count, LIMITS, tooLong } from '../../server/limits'
import { identity } from '../content/content'
import './note.css'

const LANDED = "It landed on the floor. I'll find it."

// One slip for the whole visit. Closing it keeps what was written, and a note on its way stays on its way.
let slip: HTMLDialogElement | undefined
let tell: (line: string) => void, drop: () => void

/** The note for the letter slot. `say` gets the dry line once the server has accepted it, and `posted` is called as it falls through. */
export function openNote(root: HTMLElement, say: (line: string) => void, posted = () => {}): void {
  tell = say; drop = posted
  slip ??= write()
  if (slip.open) return
  root.append(slip)
  slip.showModal()
}

function write() {
  const d = document.createElement('dialog')
  d.className = 'slip'
  d.setAttribute('aria-label', 'A note for the letter slot')
  d.innerHTML = `
    <form novalidate>
      <label for="slip-text">Message</label>
      <textarea id="slip-text" name="text" rows="6" autofocus required aria-describedby="slip-left slip-trouble"></textarea>
      <p class="left" id="slip-left"></p>
      <div class="line"><label for="slip-name">Name, optional</label><input id="slip-name" name="name" maxlength="${LIMITS.name}" autocomplete="name"></div>
      <div class="line"><label for="slip-contact">Contact, optional</label><input id="slip-contact" name="contact" maxlength="${LIMITS.contact}" autocomplete="off" autocapitalize="none" spellcheck="false"></div>
      <div hidden><input name="website" tabindex="-1" autocomplete="off" aria-hidden="true" data-1p-ignore data-lpignore="true"></div>
      <p class="trouble" id="slip-trouble" role="alert"></p>
      <div class="ends"><button type="button">Close</button><button type="submit">Post it</button></div>
    </form>`
  const form = d.querySelector('form')!, text = d.querySelector('textarea')!
  const left = d.querySelector('.left')!, trouble = d.querySelector('.trouble')!
  const [close, post] = d.querySelectorAll('button')
  let sending = false

  const complain = (line: string, linkedin = false) => {
    trouble.textContent = line
    if (!linkedin) return
    const a = document.createElement('a')
    Object.assign(a, { href: identity.linkedin, target: '_blank', rel: 'noopener', textContent: 'LinkedIn' })
    trouble.append(' You can also reach me on ', a, '.')
  }
  const wrong = (line: string) => { complain(line); text.setAttribute('aria-invalid', 'true'); text.focus() }

  const tally = () => {
    const room = LIMITS.text - count(text.value.trim())
    left.textContent = room < 0 ? `${-room} too many` : room <= 50 ? `${room} left` : ''
    left.classList.toggle('over', room < 0)
  }
  text.oninput = () => { tally(); trouble.textContent = ''; text.removeAttribute('aria-invalid') }

  form.onsubmit = async e => {
    e.preventDefault()
    if (sending) return
    const note = Object.fromEntries(new FormData(form)) as Record<string, string>
    if (!note.text.trim()) return wrong('There is nothing on it yet.')
    if (tooLong(note.text.trim(), LIMITS.text)) return wrong(`It has to fit in ${LIMITS.text} characters.`)

    // aria-disabled, not disabled: that would drop the keyboard's place.
    sending = text.readOnly = true
    post.setAttribute('aria-disabled', 'true')
    post.textContent = 'Posting'
    trouble.textContent = ''
    let status = 0, landed = false
    try {
      const r = await fetch('/api/note', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(note), signal: AbortSignal.timeout(15_000),
      })
      status = r.status
      landed = r.ok && (await r.json()).ok === true
    } catch { /* offline, too slow or not our server: it did not land */ }
    sending = text.readOnly = false
    post.removeAttribute('aria-disabled')
    post.textContent = 'Post it'

    if (landed) {
      form.reset(); tally()
      d.close() // first, because it moves focus, and that clears the line
      drop()
      return tell(LANDED)
    }
    complain(status === 429 ? "It didn't get through. That was a lot of notes, so wait ten minutes." : "It didn't get through. Your note is still here.", true)
    if (!d.open) tell("It didn't get through. Your note is still here.")
  }

  // A phone's keyboard covers the page without resizing it, so the slip follows the part that is still visible.
  const fit = () => {
    const v = visualViewport
    if (!v || v.scale > 1.01) return // zoomed in by hand: leave it alone
    d.style.setProperty('--room', `${v.height}px`)
    d.style.setProperty('--from', `${v.offsetTop}px`)
  }
  visualViewport?.addEventListener('resize', fit)
  visualViewport?.addEventListener('scroll', fit)
  fit()

  close.onclick = () => d.close()
  // A press on the dimmed door closes it, but not a text selection that ends out there.
  let outside = false
  d.addEventListener('pointerdown', e => { outside = e.target === d })
  d.onclick = e => { if (outside && e.target === d) d.close() }
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'wheel'] as const) d.addEventListener(type, e => e.stopPropagation(), { passive: true })
  addEventListener('hashchange', () => d.close()) // browser Back
  d.onclose = () => { if (!d.open) d.remove() } // this comes a moment late, when it may be open again
  return d
}
