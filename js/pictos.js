// Our own simple button symbols, 48 x 48. Used as SVG on the page and drawn
// on the board in the headset. fill: area colour, line: stroke width.
const INK = '#14263a', RED = '#e5484d', SEA = '#1d8fb0', PINK = '#ff8fab', SKIN = '#8fc1de';
const line = (d, width = 4, color = INK) => ({ d, line: width, color });
const area = (d, fill = INK) => ({ d, fill });
const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const person = (x, s = 1) => [
  area(circle(x, 24 - 13 * s, 5.5 * s), SKIN),
  area(`M${x - 8 * s} ${24 + 17 * s}V${24 + 1 * s}a${6 * s} ${6 * s} 0 0 1 ${6 * s} ${-6 * s}h${4 * s}a${6 * s} ${6 * s} 0 0 1 ${6 * s} ${6 * s}V${24 + 17 * s}z`, SKIN),
];
const lens = [area(circle(20, 20, 14), '#dff2f7'), line(circle(20, 20, 14)), line('M31 31L42 42', 6)];
const eye = [area('M4 24C12 11 36 11 44 24C36 37 12 37 4 24z', '#fff'), line('M4 24C12 11 36 11 44 24C36 37 12 37 4 24z'), area(circle(24, 24, 7), SEA), area(circle(24, 24, 3))];

const SCREEN = '#bfe3ee', VIEWER = '#4f7f9c';
const star = x => {
  const d = `M${Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 5.6 : 12.5, a = (i * Math.PI) / 5;
    return `${(x + r * Math.sin(a)).toFixed(1)} ${(25.5 - r * Math.cos(a)).toFixed(1)}`;
  }).join('L')}z`;
  return [area(d, '#ffc928'), line(d, 1.8, '#8a6100')];
};
// A headset seen from the front: strap over the head, visor with three cameras.
const goggles = x => {
  const visor = `M${x - 21} 24q0-7 7-7h28q7 0 7 7v8q0 8-8 8h-4q-4 0-6-4t-3-4-3 4-6 4h-4q-8 0-8-8z`;
  return [
    line(`M${x - 17} 18C${x - 15} 3 ${x + 15} 3 ${x + 17} 18`, 4), area(visor, '#fff'), line(visor, 4),
    ...[-10, 0, 10].map(d => line(`M${x + d} 23v5`, 5, SEA)),
  ];
};

const human = [area(circle(24, 13, 9.5), VIEWER), area('M5 46V38q0-13 13-13h12q13 0 13 13v8z', VIEWER)];
const crossed = [line('M6 6L42 42M42 6L6 42', 7, '#fff'), line('M6 6L42 42M42 6L6 42', 4, RED)];

export const PICTOS = {
  // headings of the start page: with and without headset or person
  brille: goggles(24), keinebrille: [...goggles(24), ...crossed], mensch: human, keinmensch: [...human, ...crossed],
  // speaking
  speak: [area('M5 18h8l11-9v30l-11-9H5z'), line('M30 17q5 7 0 14', 4, SEA), line('M36 11q10 13 0 26', 4, SEA)],
  togglePause: [area('M12 8h8v32h-8zM28 8h8v32h-8z')],
  weiterspielen: [area('M13 7L40 24L13 41z')],
  again: [line('M38 15A17 17 0 1 0 41 27', 5), area('M42 5v15H27z')],
  // looking
  plus: [...lens, line('M20 13v14M13 20h14', 4, SEA)],
  minus: [...lens, line('M13 20h14', 4, SEA)],
  back: [line('M22 9L8 23l14 14M9 23h22q10 0 10 14', 6)],
  toggleOpen: eye,
  close: [...eye, line('M9 41L39 7', 5, RED)],
  // food
  offer: [
    line('M10 5v11q0 5 4 5t4-5V5M14 5v37', 3.5), area('M33 5q-8 6-7 21h5v16h4V5z'),
  ],
  apfel: [area('M24 15C16 9 6 15 7 27c1 10 8 17 13 16 3-1 5-1 8 0 5 1 12-6 13-16C42 15 32 9 24 15z', RED), line('M24 15q0-7 4-11', 3, '#7a4a21'), area('M27 10q5-7 12-5-3 7-12 5z', '#4caf50')],
  brot: [area('M8 21C1 9 14 7 24 7s23 2 16 14v18q0 3-3 3H11q-3 0-3-3z', '#b9783a'), area('M12 20C7 12 16 11 24 11s17 1 12 9v18H12z', '#f6d9a4')],
  banane: [area('M9 7l5-2c1 15 11 25 28 26l1 5C24 46 5 32 9 7z', '#ffd43b'), line('M13 9c1 16 12 26 28 25', 2, '#c79a12'), area('M9 7l5-2 0-3h-5z', '#6b4a1c')],
  // leaving and fitting
  leave: [line('M12 12L36 36M36 12L12 36', 6, RED)],
  cancel: [line('M22 9L8 23l14 14M9 23h22q10 0 10 14', 6)],
  refit: [...person(24, 0.95), line('M4 15V4h11M44 15V4H33M4 33v11h11M44 33v11H33', 3.5)],
  los: [area('M13 7L40 24L13 41z', '#2e9e4f')],
  confirm: [line('M7 26l12 12L42 10', 7, '#2e9e4f')],
  links: [line('M22 10L8 24l14 14M9 24h32', 6)],
  rechts: [line('M26 10l14 14-14 14M39 24H7', 6)],
  naeher: [...person(17, 1.15), line('M38 8v24M31 26l7 8 7-8', 4)],
  weiter: [...person(15, 0.65), line('M36 40V14M29 21l7-8 7 8', 4)],
  schmaler: [...person(24), line('M2 24h9M7 19l5 5-5 5M46 24h-9M41 19l-5 5 5 5', 3.5)],
  breiter: [...person(24), line('M13 24H3M8 19l-5 5 5 5M35 24h10M40 19l5 5-5 5', 3.5)],
  laenger: [...person(17), area(circle(17, 31, 5), PINK), line('M38 10v26M31 30l7 8 7-8', 4)],
  kuerzer: [...person(17), area(circle(17, 26, 5), PINK), line('M38 38V12M31 18l7-8 7 8', 4)],
  drehenlinks: [line('M39 32C35 14 15 12 10 27', 5), area('M2 22l16 1-9 13z')],
  drehenrechts: [line('M9 32C13 14 33 12 38 27', 5), area('M46 22l-16 1 9 13z')],
  // camera
  freeze: [area('M9 15h7l3-5h10l3 5h7q3 0 3 3v17q0 3-3 3H9q-3 0-3-3V18q0-3 3-3z'), line('M20.5 20v12M27.5 20v12', 4, '#fff')],
  unfreeze: [area('M9 15h7l3-5h10l3 5h7q3 0 3 3v17q0 3-3 3H9q-3 0-3-3V18q0-3 3-3z'), area('M20 19l11 7-11 7z', '#ffd54d')],
  flip: [line('M10 22a14 14 0 0 1 25-7M38 26a14 14 0 0 1-25 7'), area('M37 6v11H26zM11 42V31h11z')],
  // start page: wider than high, see WIDE
  einfach: [...star(42)],
  mittel: [...star(28), ...star(56)],
  genau: [...star(14), ...star(42), ...star(70)],
  // someone with a headset looks at a person, whose organs show
  person: [
    area(circle(18, 12, 8), VIEWER), area('M5 47V32q0-9 9-9h7q9 0 9 9v15z', VIEWER),
    line('M10 11h12', 3), area('M21 5h9q4 0 4 4v5q0 4-4 4h-9q-2 0-2-2V7q0-2 2-2z'), line('M30 9v5', 3, SCREEN),
    line('M39 12h1M44.5 15h1M50 18h1', 3, SEA),
    area(circle(68, 8.5, 7), SKIN), area('M54 47V26q0-9 9-9h10q9 0 9 9v21z', SKIN),
    line('M68 17v6', 2.6, PINK), area('M60 24q9-4 15 1 1 7-7 7-7 0-8-8z', RED), line('M62 36h11q3 2.5 0 4.5H63q-3 2 0 4h9', 3, PINK),
  ],
  figur: goggles(42),
  // two hands hold a tablet, which shows a person with organs
  kamera: [
    area('M27 2h30q5 0 5 5v34q0 5-5 5H27q-5 0-5-5V7q0-5 5-5z'), area('M28 6h28q2 0 2 2v32q0 2-2 2H28q-2 0-2-2V8q0-2 2-2z', SCREEN),
    area(circle(42, 13.5, 5), SKIN), area('M31 42V27q0-7 7-7h8q7 0 7 7v15z', SKIN),
    area('M36 26q6-3 11 1 0 5-5 5-5 0-6-6z', RED), line('M38 35h8q2 2 0 3.5h-8', 2.4, PINK),
    line('M13 31q8-4 11 1M71 31q-8-4-11 1', 7, VIEWER),
  ],
  bildschirm: [
    area('M8 9h34v24H8z', SCREEN), line('M8 9h34v24H8z', 3.5), line('M3 38h44', 5),
    area('M53 13h16v25H53z', SCREEN), line('M53 13h16v25H53z', 3.5),
    area('M75 21h7v17h-7z', SCREEN), line('M75 21h7v17h-7z', 3),
  ],
};

const WIDE = ['einfach', 'mittel', 'genau', 'person', 'figur', 'kamera', 'bildschirm'];

export function pictoSvg(name) {
  const paths = PICTOS[name].map(s => (s.fill ? `<path fill="${s.fill}" d="${s.d}"/>`
    : `<path fill="none" stroke="${s.color}" stroke-width="${s.line}" stroke-linecap="round" stroke-linejoin="round" d="${s.d}"/>`));
  return `<svg viewBox="0 0 ${WIDE.includes(name) ? 84 : 48} 48" aria-hidden="true">${paths.join('')}</svg>`;
}

// Draw a picto on a canvas, its corner at x, y.
export function drawPicto(c, name, x, y, size) {
  c.save();
  c.translate(x, y);
  c.scale(size / 48, size / 48);
  c.lineCap = c.lineJoin = 'round';
  for (const s of PICTOS[name]) {
    const path = new Path2D(s.d);
    if (s.fill) { c.fillStyle = s.fill; c.fill(path); } else { c.strokeStyle = s.color; c.lineWidth = s.line; c.stroke(path); }
  }
  c.restore();
}

// Put the pictos on all elements with data-picto; the text stays below.
export function addPictos(root) {
  for (const e of root.querySelectorAll('[data-picto]')) setPicto(e, e.dataset.picto);
}
export function setPicto(element, name, label) {
  if (element.dataset.shown !== name) {
    element.querySelector(':scope > svg')?.remove();
    element.insertAdjacentHTML('afterbegin', pictoSvg(name));
    element.dataset.shown = name;
  }
  if (label) element.querySelector('em').textContent = label;
}
