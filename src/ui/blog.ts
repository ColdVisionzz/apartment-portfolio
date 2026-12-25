// Reads src/content/blog/*.md for vite.config.ts. Runs only while building, never in the browser.
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Post } from '../content/posts.ts'
import { esc, page } from './cv.ts'

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/, PICTURE = /^(?:\.\/)?([\w-]+(?:\.[\w-]+)*\.(?:png|jpe?g|webp))$/i
type Look = { /** Level of a post's biggest heading. The title is above it, so # and ## are the same. */ top: number; /** The computer's page has names of its own, so there a heading's is only data. */ id: 'id' | 'data-id'; picture(file: string, alt: string): string }
const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** An address we allow, or null: http(s), another page here or a heading. Posts are named from /blog/, whatever page they are read on. */
function address(to: string) {
  if (/^#[\w-]+$/.test(to)) return to
  if (!URL.canParse(to, 'https://here.invalid/blog/')) return null
  const u = new URL(to, 'https://here.invalid/blog/')
  return u.host === 'here.invalid' && u.protocol === 'https:' ? u.pathname + u.search + u.hash : /^https?:$/.test(u.protocol) ? u.href : null
}

// One after the other: \escaped, `code`, ![picture](file), [link](address), **bold**, *slanted*.
const INLINE = /\\([!-/:-@[-`{-~])|(?<!`)(`+)(?!`)(.+?)(?<!`)\2(?!`)|!\[([^\]]*)\]\(\s*([^\s()]+)\s*\)|\[((?:\\.|!\[[^\]]*\]\([^)]*\)|[^\[\]\\])+)\]\(\s*((?:[^\s()]|\([^\s()]*\))+)\s*\)|\*\*(?=\S)(.+?)(?<=\S)\*\*(?!\*)|(?<!\w)__(?=\S)(.+?)(?<=\S)__(?!\w)|\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?!\*)|(?<!\w)_(?=[^\s_])(.+?)(?<=[^\s_])_(?!\w)/gs
function inline(s: string, look: Look): string {
  let out = '', from = 0
  for (const m of s.matchAll(INLINE)) {
    const [all, plain, , code, alt, file, words, to, b1, b2, i1, i2] = m, picture = file?.match(PICTURE)?.[1], href = to && address(to)
    out += esc(s.slice(from, m.index)); from = m.index + all.length
    if (plain) out += esc(plain)
    else if (code) out += `<code>${esc(code.replace(/^ (.+) $/s, '$1'))}</code>`
    else if (file) { if (!picture) throw new Error(`the picture "${file}" must be a png, jpg or webp in the same folder`); out += look.picture(picture, alt) }
    else if (words) out += href ? `<a href="${esc(href)}">${inline(words, look)}</a>` : inline(words, look)
    else if (b1 ?? b2) out += `<strong>${inline(b1 ?? b2, look)}</strong>`
    else out += `<em>${inline(i1 ?? i2, look)}</em>`
  }
  return out + esc(s.slice(from))
}

const FENCE = /^ {0,3}(`{3,})[^`]*$/, HEADING = /^(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/, ITEM = /^( {0,3})([-*+]|\d{1,9}[.)])( +)(?=\S)/
/** Markdown to HTML. Everything that isn't one of ours comes out as the text it is. */
export function markdown(text: string, look: Look): string {
  const lines = text.replace(/\r\n?/g, '\n').replaceAll('\t', '    ').split('\n'), out: string[] = []
  const starts = (l: string) => FENCE.test(l) || HEADING.test(l) || ITEM.test(l)
  for (let i = 0; i < lines.length;) {
    const line = lines[i], fence = line.match(FENCE), heading = line.match(HEADING), item = line.match(ITEM)
    if (!line.trim()) i++
    else if (fence) {
      const code: string[] = []
      for (i++; i < lines.length && !(lines[i].trim().startsWith(fence[1]) && !lines[i].trim().replaceAll('`', '')); i++) code.push(lines[i])
      i++; out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`)
    } else if (heading) {
      const h = Math.min(6, look.top + Math.max(0, heading[1].length - 2)), words = inline(heading[2], look)
      out.push(`<h${h} ${look.id}="${slug(heading[2])}">${words}</h${h}>`); i++
    } else if (item) {
      const kind = (m: RegExpMatchArray) => (/\d/.test(m[2]) ? 'ol' : 'ul'), list = kind(item), items: string[] = []
      let loose = false
      for (let m: RegExpMatchArray | null; i < lines.length && (m = lines[i].match(ITEM)) && kind(m) === list;) {
        const deep = m[0].length, own = [lines[i++].slice(deep)]
        for (; i < lines.length; i++) {
          const l = lines[i], blank = !l.trim(), next = blank ? lines.slice(i).find(x => x.trim()) ?? '' : l, inside = /^ */.exec(next)![0].length >= Math.min(deep, m[1].length + 2)
          if (!inside && (blank || starts(l))) { if (blank && kind(next.match(ITEM) ?? ['', '', ''] as RegExpMatchArray) === list && ITEM.test(next)) { loose = true; while (!lines[i].trim()) i++ } break }
          if (blank) loose = true
          own.push(inside ? l.replace(new RegExp(`^ {0,${deep}}`), '') : l)
        }
        items.push(markdown(own.join('\n'), look))
      }
      const first = Number.parseInt(item[2]), html = items.map(t => `<li>${loose ? t : t.replace(/^<p>(.*?)<\/p>/s, '$1')}</li>`).join('')
      out.push(`<${list}${first > 1 ? ` start="${first}"` : ''}>${html}</${list}>`)
    } else {
      const words = [line.trim()]
      while (++i < lines.length && lines[i].trim() && !starts(lines[i])) words.push(lines[i].trim())
      out.push(`<p>${inline(words.join('\n'), look)}</p>`)
    }
  }
  return out.join('\n')
}

const realDate = (d: string) => /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d)
const plain = (html: string) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()

/** Every published post, its plain page and the pictures it uses. A draft leaves no trace here. Only `draft: no` publishes: whatever is unclear is a draft. */
export async function readBlog(dir: string, say: (line: string) => void = () => {}) {
  const posts: Post[] = [], pages = new Map<string, string>(), pictures = new Map<string, Buffer>()
  for (const file of existsSync(dir) ? readdirSync(dir).sort() : []) {
    if (!/\.md$/i.test(file) || /^readme\.md$/i.test(file)) continue
    const [, head = '', text = ''] = readFileSync(join(dir, file), 'utf8').match(/^\uFEFF?---[ \t]*\r?\n(.*?)\r?\n---[ \t]*(?:\r?\n(.*))?$/s) ?? []
    const all = [...head.matchAll(/^(\w+)[ \t]*:[ \t]*(.*?)[ \t]*\r?$/gm)].map(([, k, v]) => [k.toLowerCase(), v.replace(/^(["'])(.*)\1$/, '$2')])
    const drafts = all.filter(([k]) => k === 'draft').map(([, v]) => v), { title, date } = Object.fromEntries(all) as Record<string, string | undefined>
    if (drafts.length !== 1 || !/^(no|false)$/i.test(drafts[0])) {
      if (drafts.length !== 1 || !/^(yes|true)$/i.test(drafts[0])) say(`blog: ${file} has no clear "draft: yes" or "draft: no", so it counts as a draft and is left out`)
      continue
    }
    const name = file.slice(0, -3), stop = (why: string): never => { throw new Error(`Blog post ${file}: ${why}`) }
    if (!NAME.test(name)) stop('the file name may only have small letters a to z, digits and hyphens')
    if (!title) stop('there is no title')
    if (!date || !realDate(date)) stop(`the date must be a real one, written like 2026-12-31, not "${date ?? ''}"`)
    try {
      const sizes = new Map<string, string>()
      markdown(text, { top: 2, id: 'id', picture: f => { sizes.set(f, ''); return '' } })
      for (const f of sizes.keys()) {
        const { default: sharp } = await import('sharp')
        // Turned as the camera was held, at most 1600 wide, and without what cameras write into their files, such as the place.
        const { data, info } = await sharp(readFileSync(join(dir, f))).rotate().resize({ width: 1600, withoutEnlargement: true }).toBuffer({ resolveWithObject: true })
        pictures.set(f, data); sizes.set(f, `width="${info.width}" height="${info.height}"`)
      }
      const look = { picture: (f: string, alt: string) => `<img src="/blog/${esc(f)}" alt="${esc(alt)}" ${sizes.get(f)}>` }
      const html = markdown(text, { ...look, top: 2, id: 'id' }), about = plain(html.match(/<p>(.*?)<\/p>/s)?.[1] ?? '')
      posts.push({ name, title: title!, date: date!, html: markdown(text, { ...look, top: 4, id: 'data-id' }) })
      pages.set(name, page(`/blog/${name}`, title!, about.length > 160 ? `${about.slice(0, 159).replace(/\s+\S*$/, '')}…` : about || title!, `<main class="post">
<header><h1>${esc(title!)}</h1>
<p class="contact"><time datetime="${date}">${new Date(date!).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}</time></p></header>
${html}
</main>`))
    } catch (e) { stop(e instanceof Error ? e.message : String(e)) }
  }
  return { posts: posts.sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name)), pages, pictures }
}
