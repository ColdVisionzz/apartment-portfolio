// The front page without the room, and the sitemap. Used by vite.config.ts while building, never in the browser.
import { identity, summary } from '../content/content.ts'
import type { Post } from '../content/posts.ts'
import { data, DOOR, esc, head, PERSON, SITE } from './cv.ts'

const ABOUT = "Rustam's Apartment is a portfolio in the shape of an apartment, where the objects are the work."

// Everything is under #plain, so nothing here can touch the room.
// While the browser gets the room ready the page is out of sight, so nobody with a working room sees it flash by. main.ts hides it for good,
// or shows it at once without WebGL. If the script never comes, it appears by itself. Without JavaScript it is simply there.
const css = `
@keyframes wait{from,to{display:none;visibility:hidden}}
#plain{animation:wait 10s;max-width:52rem;margin:0 auto;padding:1.5rem .75rem 3rem;color:#1d1d1b;font:1.0625rem/1.55 "Liberation Sans",Arial,Helvetica,sans-serif;overflow-wrap:break-word}
#plain img{display:block;width:100%;height:auto;margin-bottom:1.5rem}
#plain h1{margin:0;font-size:clamp(1.75rem,1.2rem + 2.6vw,2.6rem);line-height:1.12;letter-spacing:-.02em}
#plain p{margin:1rem 0 0}
#plain .sub{margin-top:.35rem;font-size:1.2rem}
#plain ul{margin:1rem 0 0;padding:0;list-style:none}
#plain a{display:inline-block;padding:.6rem 0;color:#174a7c;text-underline-offset:.18em;text-decoration-thickness:1px}
#plain a:hover{text-decoration-thickness:2px}
#plain a:focus-visible{outline:3px solid #174a7c;outline-offset:3px}`

/** This page is the one about the person, and the site has a name of its own. */
const site = () => data({ '@graph': [
  { '@type': 'WebSite', '@id': `${SITE}/#website`, name: "Rustam's Apartment", alternateName: identity.short, url: `${SITE}/` },
  { '@type': 'ProfilePage', '@id': `${SITE}/#page`, url: `${SITE}/`, isPartOf: { '@id': `${SITE}/#website` }, mainEntity: PERSON },
] })

export function renderFront(posts: Post[]) {
  const { name, short, title, city, linkedin, github } = identity, item = (url: string, label: string) => `<li><a href="${esc(url)}">${esc(label)}</a></li>`
  return {
    head: `${head('/', `${short} | Rustam's Apartment`, `${name}, ${title} in ${city}. ${ABOUT}`)}
${site()}
<style>${css}</style>
<noscript><style>#plain{animation:none}</style></noscript>`,
    // Lazy, so Chromium never downloads it for whoever gets the room. Firefox does, once, 79 kB.
    body: `<main id="plain">
<img src="${DOOR.src}" alt="${esc(DOOR.alt)}" width="${DOOR.width}" height="${DOOR.height}" loading="lazy">
<h1>${esc(short)}</h1>
<p class="sub">${esc(name)}, ${esc(title)}</p>
<p>${esc(ABOUT)} ${esc(summary.split(/(?<=\.) /).slice(0, 2).join(' '))}</p>
<ul>
${[item('/cv', 'CV'), ...posts.map(p => item(`/blog/${p.name}`, p.title)), item(linkedin, 'LinkedIn'), item(github, 'GitHub')].join('\n')}
</ul>
</main>`,
  }
}

/** Only what is published: `posts` never holds a draft. */
export const sitemap = (posts: string[]) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['/', '/cv', ...posts.map(p => `/blog/${p}`)].map(p => `<url><loc>${SITE}${p}</loc></url>`).join('\n')}
</urlset>
`
