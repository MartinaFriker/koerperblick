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

export const PICTOS = {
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
  // start page
  einfach: [area(circle(24, 24, 7), SEA)],
  mittel: [area(circle(14, 24, 7), SEA), area(circle(34, 24, 7), SEA)],
  genau: [area(circle(24, 13, 7), SEA), area(circle(13, 33, 7), SEA), area(circle(35, 33, 7), SEA)],
  person: [...person(24, 1.1), area('M20 20h8v5h-8z', PINK), line('M24 25q-6 4 0 7t0 6', 3, PINK)],
  figur: [...person(24, 0.95), line('M7 43h34', 4)],
  bildschirm: [area('M4 7h40v28H4z', '#dff2f7'), line('M4 7h40v28H4zM16 43h16M24 35v8', 4), ...person(24, 0.55).map(s => ({ ...s, d: s.d }))],
};

export function pictoSvg(name) {
  const paths = PICTOS[name].map(s => (s.fill ? `<path fill="${s.fill}" d="${s.d}"/>`
    : `<path fill="none" stroke="${s.color}" stroke-width="${s.line}" stroke-linecap="round" stroke-linejoin="round" d="${s.d}"/>`));
  return `<svg viewBox="0 0 48 48" aria-hidden="true">${paths.join('')}</svg>`;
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
