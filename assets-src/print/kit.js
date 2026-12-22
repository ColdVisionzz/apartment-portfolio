// Shared by the sheets that take their text from src/content.
export const $ = s => document.querySelector(s)
export const esc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt()};`)
/** The same numbers every time. */
export const random = seed => () => ((seed = seed * 16807 % 2147483647) - 1) / 2147483646
/** Shrinks a line until it fits its box, for when the text is swapped. */
export function shrink(root = document) {
  root.querySelectorAll('[data-shrink]').forEach(e => {
    let size = parseFloat(getComputedStyle(e).fontSize)
    while ((e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) && size > 8) e.style.fontSize = `${size -= .5}px`
  })
}
/** An SVG filter that only lets a ragged part of the drawing through: rubbed edges, stamps that didn't take. */
export const ragged = (id, seed, cut, freq = '.07 .09') => `<filter id="${id}" x="0" y="0" width="100%" height="100%" filterUnits="userSpaceOnUse"><feGaussianBlur in="SourceGraphic" stdDeviation="1.6" result="b"/><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="4" seed="${seed}" result="n"/><feColorMatrix in="n" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1.6 0 0 0 -.3" result="na"/><feComposite in="b" in2="na" operator="arithmetic" k1="1.9" k2=".1" k4="${-cut}"/><feComponentTransfer result="m"><feFuncA type="linear" slope="9"/></feComponentTransfer><feFlood flood-color="var(--rub,#d9cdb0)"/><feComposite in2="m" operator="in"/></filter>`
/** Ink that didn't take evenly. */
export const uneven = (id, seed, freq = .35, gone = 3.6) => `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="2" seed="${seed}"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -4 0 0 0 ${gone}"/><feComposite in="SourceGraphic" operator="in"/></filter>`
/** Big soft stains in one colour. */
export const stains = (id, seed, rgb, freq, k, off) => `<filter id="${id}" x="0" y="0" width="100%" height="100%" filterUnits="userSpaceOnUse"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="4" seed="${seed}"/><feColorMatrix values="0 0 0 0 ${rgb[0]}  0 0 0 0 ${rgb[1]}  0 0 0 0 ${rgb[2]}  ${k} 0 0 0 ${off}"/></filter>`
