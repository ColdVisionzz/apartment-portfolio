import { education, identity, projects, skills, summary } from '../content/content.ts'
import { jobs } from '../content/jobs.ts'

const esc = (s: string) =>
  s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const link = (url: string, label: string, what = '') =>
  `<a href="${esc(url)}">${esc(label)}${what && `<span class="vh">, ${esc(what)}</span>`}</a>`

const entry = (when: string, body: string) => `<article class="row"><p class="when">${when}</p><div>${body}</div></article>`

const css = `
:root{color-scheme:light}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:#fff;color:#1d1d1b;font:1.0625rem/1.55 "Liberation Sans",Arial,Helvetica,sans-serif;overflow-wrap:break-word}
.page{max-width:52rem;margin:0 auto;padding:1.5rem 1.25rem 4rem}
a{color:#174a7c;text-underline-offset:.18em;text-decoration-thickness:1px}
a:hover{text-decoration-thickness:2px}
a:focus-visible{outline:3px solid #174a7c;outline-offset:3px}
h1,h2,h3,p,ul,dl,dd{margin:0}
h1{font-size:clamp(1.75rem,1.2rem + 2.6vw,2.6rem);line-height:1.12;letter-spacing:-.02em;text-wrap:balance}
h2{font-size:1.25rem;line-height:1.3;padding-top:.75rem;border-top:2px solid #1d1d1b;margin:2.75rem 0 1.25rem}
h3{font-size:1.0625rem;line-height:1.35}
.back{display:inline-block;padding:.7rem 0;margin-bottom:1.5rem}
.sub{font-size:1.2rem;margin-top:.35rem}
.contact{margin-top:.35rem;color:#4b4b47}
.contact a{display:inline-block;padding:.6rem 0}
.row{display:grid;grid-template-columns:11.5rem 1fr;gap:0 1.25rem}
.row+.row{margin-top:1.6rem}
.when{color:#4b4b47;font-variant-numeric:tabular-nums}
.org{font-weight:400}
.row p+p,.row div>h3+p{margin-top:.35rem}
ul{padding-left:1.1rem;margin-top:.4rem}
li+li{margin-top:.3rem}
.links a{display:inline-block;padding:.6rem 0;margin-right:1.25rem}
.links small{display:block;font-size:.9375rem;color:#4b4b47}
.meta{color:#4b4b47}
dl .row+.row{margin-top:.9rem}
dt{font-weight:700}
.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media (max-width:40rem){.row{grid-template-columns:1fr}.when{margin-bottom:.1rem}}
@media print{
@page{size:A4;margin:14mm 16mm}
body{font-size:9.6pt;line-height:1.4}
.page{max-width:none;padding:0}
.back{display:none}
a{color:inherit}
h1{font-size:20pt}h2{font-size:12pt;margin:14pt 0 7pt;padding-top:4pt;border-top-width:1pt;break-after:avoid}h3,.sub{font-size:10.5pt}
.row{grid-template-columns:38mm 1fr;gap:0 5mm;break-inside:avoid}.row+.row{margin-top:8pt}dl .row+.row{margin-top:4pt}
.contact a,.links a{padding:0}.links small{font-size:8.5pt}
.links a::after,.contact a::after{content:" (" attr(href) ")";font-size:8.5pt}
.links a{display:block}
}`

export function renderCv(): string {
  const { name, title, city, linkedin } = identity
  const degree = education.degree
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>CV: ${esc(name)}, ${esc(title)}</title>
<meta name="description" content="${esc(`${title} in ${city}. Experience, projects, skills and education.`)}">
<link rel="icon" href="data:,">
<style>${css}</style>
</head>
<body>
<div class="page">
<nav aria-label="Site"><a class="back" href="/">Back to the apartment</a></nav>
<header>
<h1>${esc(name)}</h1>
<p class="sub">${esc(title)}</p>
<p class="contact">${esc(city)} &nbsp; ${link(linkedin, 'LinkedIn')}</p>
</header>
<main>
<section aria-labelledby="summary"><h2 id="summary">Summary</h2><p>${esc(summary)}</p></section>
<section aria-labelledby="experience"><h2 id="experience">Experience</h2>
${jobs.map(j => entry(`${esc(j.from)} to ${esc(j.to)}`,
    `<h3>${esc(j.role)}, <span class="org">${esc(j.company)}</span></h3><ul>${j.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>`)).join('\n')}
</section>
<section aria-labelledby="projects"><h2 id="projects">Projects</h2>
${projects.map(p => `<article class="row"><h3>${esc(p.name)}</h3><div><p>${esc(p.about)}</p>${
    p.worthKnowing ? `<p>Worth knowing: ${esc(p.worthKnowing)}</p>` : ''}<p class="meta">Built with: ${esc(p.builtWith)}.</p><p class="links">${
    p.demo ? `${link(p.demo.url, 'Demo', p.name)} ` : ''}${link(p.code.url, p.code.label, p.name)}${
    p.demo ? ` <small>${esc(p.demo.note)}.</small>` : ''}</p></div></article>`).join('\n')}
</section>
<section aria-labelledby="skills"><h2 id="skills">Skills</h2>
<dl>${skills.map(s => `<div class="row"><dt>${esc(s.name)}</dt><dd>${esc(s.items.join(', '))}</dd></div>`).join('\n')}</dl>
</section>
<section aria-labelledby="education"><h2 id="education">Education and certifications</h2>
${entry(`${esc(degree.from)} to ${esc(degree.to)}`, `<h3>${esc(degree.name)}</h3><p>${esc(degree.school)}</p>`)}
${education.other.map(o => `<article class="row"><h3>${esc(o.name)}</h3><p>${esc(o.text)}</p></article>`).join('\n')}
</section>
</main>
</div>
</body>
</html>
`
}
