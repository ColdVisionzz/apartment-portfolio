// Loop the mascot, and the printing press. Every drawing is authored once and printed as three plates:
// a white knock-out, the colours (shifted, so they miss), and the black key line on top.
//   .o = outline-only stroke   .i = coloured stroke inside it   .n = colour with no key line   .k = solid black
const INK = '#1d1410', RED = '#d2342a', YELLOW = '#f5cf2e', TOAST = '#cf7d2c', DARK = '#96481a', LIGHT = '#f0b050', CREAM = '#fff3cf'

const plates = (art, dx = 2, dy = -1.5) =>
  `<g class="ko">${art}</g><g class="col" transform="translate(${dx} ${dy})">${art}</g><g class="key">${art}</g>`

const plateCss = `
.o,.i{fill:none;stroke-linecap:round;stroke-linejoin:round}
.ko *{fill:#fff;stroke:none}.ko .o{fill:none;stroke:#fff}.ko .i,.ko .n{display:none}
.col *{stroke:none}.col .o,.col .k{display:none}.col .i,.col .n[stroke]{stroke:var(--c)}
.key{mix-blend-mode:multiply}.key *{fill:#fff;stroke:${INK};stroke-width:var(--k,7);stroke-linejoin:round;stroke-linecap:round}
.key .o{fill:none}.key .i{fill:none;stroke:#fff}.key .n{display:none}.key .k{fill:${INK}}
.key .l{fill:none;stroke-width:calc(var(--k,7)*.65)}.col .l,.ko .l{display:none}`

// A tube: thick black line, thinner coloured line on top. Several paths merge into one outlined shape.
const tube = (paths, w, colour, k = 7) =>
  paths.map(d => `<path class="o" d="${d}" style="stroke-width:${w + k * 2}px"/>`).join('') +
  paths.map(d => `<path class="i" d="${d}" style="--c:${colour};stroke-width:${w}px"/>`).join('')

const at = (x, y, r, s, art) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${art}</g>`

// Glove points up from the wrist at 0,0. Three fingers and a thumb. flip = -1 swaps the thumb side.
const glove = (flip = 1) => `<g transform="scale(${flip} 1)">` +
  tube(['M0,-24L-25,-62', 'M0,-24L1,-76', 'M2,-24L27,-61', 'M4,-16L43,-30', 'M-7,-22L8,-22', 'M-6,-13L6,-13'], 21, RED) +
  `<rect x="-21" y="-9" width="42" height="17" rx="8" fill="${CREAM}"/><path class="l" d="M-9,-4v7M1,-4v7M11,-4v7"/></g>`
// The same glove closed round a stick.
const fist = () => tube(['M-9,-22L11,-22', 'M-9,-12L11,-12', 'M-9,-32L9,-32'], 19, RED) + `<path class="l" d="M-6,-27h20M-6,-17h20"/>`

const slipper = () => `<path d="M-30,12C-37,0 -30,-15 -14,-16C10,-20 40,-12 47,4C49,11 46,14 40,14L-22,15C-27,15 -29,14 -30,12Z" fill="${CREAM}"/>
<path d="M-8,-16C2,-8 5,2 2,14L40,14C46,14 49,11 47,4C40,-12 12,-19 -8,-16Z" fill="${RED}"/><path class="l" d="M-30,14H44"/>`

const RING = 'M-4,-101C42,-105 88,-74 100,-24C111,24 84,80 38,96C-8,110 -66,96 -90,52C-113,10 -101,-46 -64,-78C-46,-93 -26,-100 -4,-101Z'
const HOLE = 'M2,-50C30,-51 50,-28 50,0C50,30 28,49 0,49C-28,49 -48,28 -48,-1C-48,-29 -26,-49 2,-50Z'
const ring = (tilt = 0) => `<path d="${RING}" transform="translate(10 9)" fill="${DARK}"/>
<path d="${RING}" fill="${TOAST}"/>
<path class="n" d="M-88,54C-60,98 -6,110 38,96C80,80 106,34 101,-18C92,30 70,62 28,76C-14,88 -60,82 -88,54Z" fill="${DARK}"/>
<path class="n" stroke="x" style="--c:${LIGHT};fill:none;stroke-width:15px;stroke-linecap:round" d="M-79,-22C-72,-54 -46,-76 -12,-82"/>
<path class="n" stroke="x" style="--c:${LIGHT};fill:none;stroke-width:13px;stroke-linecap:round" d="M10,-82L14,-81"/>
<g class="n" fill="${DARK}"><ellipse cx="66" cy="-46" rx="8" ry="4" transform="rotate(40 66 -46)"/><ellipse cx="76" cy="8" rx="7" ry="4" transform="rotate(80 76 8)"/><ellipse cx="42" cy="-70" rx="6" ry="3.5" transform="rotate(20 42 -70)"/><ellipse cx="-74" cy="22" rx="8" ry="4" transform="rotate(70 -74 22)"/></g>
<g class="n" fill="${CREAM}"><circle cx="-62" cy="40" r="4"/><circle cx="-26" cy="70" r="4"/><circle cx="58" cy="52" r="4"/><circle cx="82" cy="-18" r="3.5"/><circle cx="30" cy="-64" r="3.5"/><circle cx="-60" cy="0" r="3"/></g>
<path d="${HOLE}" fill="#38190f"/>
<path class="n" d="M-46,-14C-42,-38 -22,-50 2,-50C28,-50 48,-30 50,-6C40,-26 24,-38 2,-39C-20,-39 -36,-30 -46,-14Z" fill="${DARK}"/>
<g class="n" transform="rotate(${tilt})"><rect x="-15" y="-27" width="33" height="56" fill="${CREAM}"/></g>`

const drop = (x, y, r, s = 1, c = '#fff') => at(x, y, r, s, `<path d="M0,-17C8,-4 11,1 11,7A11,11 0 0 1 -11,7C-11,1 -8,-4 0,-17Z" fill="${c}"/>`)

// The leap. About 330 wide and 380 tall.
const loopLeaping = () =>
  tube(['M-34,86C-40,116 -66,132 -96,116'], 21, TOAST) + tube(['M-84,122L-100,116', 'M-100,116L-120,84'], 25, CREAM) + `<circle class="n" cx="-121" cy="82" r="12" fill="${RED}"/><path class="l" d="M-88,110l-3,24"/>` +
  at(-150, 98, -62, 1.05, slipper()) + `<path class="l" d="M-166,150l-6,24M-140,152l-4,30M-116,146l0,20"/>` +
  tube(['M40,82C64,92 88,96 90,130'], 21, TOAST) + at(98, 143, 14, 1.1, slipper()) +
  tube(['M-78,-34C-104,-44 -120,-34 -134,-22'], 21, TOAST) + at(-137, -20, -112, 1.12, glove(1)) +
  tube(['M74,-54C106,-62 122,-88 122,-116'], 21, TOAST) +
  ring(7) + at(122, -116, 12, 1.22, glove(-1)) +
  drop(-84, -98, -48, 1.05) + drop(-112, -80, -60, .75) + drop(-56, -122, -30, .8)
