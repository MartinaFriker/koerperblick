// The boards in the headset: a text above the body and big buttons in two
// columns beside it, used with the ray.
import * as THREE from 'three';
import { drawPicto } from '../pictos.js';
import { boardPlaces } from './board.js';

const PX = 0.00062; // metres per texture pixel
const TEXT = 1300, TEXT_TALL = 620, COLUMN = 420, WIDE = 560; // texture pixels
const ROW = 190, GAP = 24, ROWS = 5; // height of a button, space below it, buttons in a column
const TALL = ROWS * ROW + (ROWS - 1) * GAP;
const FONT = 'system-ui, sans-serif';

function board(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w * PX, h * PX),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, depthTest: false }));
  mesh.renderOrder = 20;
  mesh.userData.redraw = value => {
    const c = canvas.getContext('2d');
    c.clearRect(0, 0, w, h);
    draw(c, value);
    texture.needsUpdate = true;
  };
  mesh.userData.free = () => { mesh.geometry.dispose(); mesh.material.dispose(); texture.dispose(); mesh.removeFromParent(); };
  return mesh;
}

function wrap(c, text, width) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const longer = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (c.measureText(longer).width > width && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = longer;
  }
  return lines;
}

// The four places to aim at while fitting; step: 0 to 3, the one to aim at now,
// or null to show all of them.
function drawGuide(c, step, x, y, size) {
  c.save();
  c.translate(x, y);
  c.scale(size / 100, size / 100);
  c.fillStyle = c.strokeStyle = '#8fc1de';
  c.lineCap = c.lineJoin = 'round';
  const line = (width, ...p) => { c.lineWidth = width; c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
  c.beginPath(); c.ellipse(30, 13, 7.5, 9.5, 0, 0, 7); c.fill();
  line(5, 30, 20, 30, 28);
  line(7, 18, 32, 42, 32); line(5, 17, 32, 13, 56); line(5, 43, 32, 47, 56);
  c.beginPath(); c.roundRect(19, 29, 22, 30, 5); c.fill();
  line(8, 24, 56, 24, 92); line(8, 36, 56, 36, 92);
  [[30, 94], [30, 5], [18, 31], [42, 31]].forEach(([px, py], i) => {
    const now = step === null || i === step, done = step !== null && i < step;
    c.fillStyle = now ? '#ffd54d' : done ? '#6fd08c' : '#dbe6ec';
    c.strokeStyle = '#14263a'; c.lineWidth = now ? 1.6 : 0.6;
    c.beginPath(); c.arc(px, py, now ? 6.2 : 4.6, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#14263a'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `700 ${now ? 8.5 : 6.5}px ${FONT}`;
    c.fillText(i + 1, px, py + 0.5);
  });
  c.restore();
}

export function createPanel() {
  const group = new THREE.Group();
  // value: { title?, text, note?, guide? (step or null), steps }
  const text = board(TEXT, TEXT_TALL, (c, value) => {
    if (!value?.text) return;
    const left = value.guide === undefined ? 45 : 300;
    let size = 62, rows, h;
    const line = (words, weight, color, scale = 1) => {
      c.font = `${weight} ${size * scale}px ${FONT}`;
      return wrap(c, words, TEXT - 45 - left).map(l => ({ l, weight, color, size: size * scale }));
    };
    do {
      size -= 4;
      rows = [...(value.title ? line(value.title, 700, '#1d6b84') : []), ...line(value.text, 500, '#14263a'), ...(value.note ? line(value.note, 500, '#4a6072', 0.8) : [])];
      h = rows.reduce((sum, r) => sum + r.size * 1.3, 60);
    } while (h > TEXT_TALL - 4);
    if (value.guide !== undefined) h = Math.max(h, 420);
    const top = TEXT_TALL - h;
    c.textAlign = 'left';
    c.fillStyle = 'rgba(255,255,255,0.95)';
    c.beginPath(); c.roundRect(0, top, TEXT, h, 40); c.fill();
    if (value.guide !== undefined) drawGuide(c, value.guide, 40, top + h / 2 - 190, 380);
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    let y = top + 30 + (h - 60 - rows.reduce((sum, r) => sum + r.size * 1.3, 0)) / 2;
    for (const r of rows) {
      c.font = `${r.weight} ${r.size}px ${FONT}`;
      c.fillStyle = r.color;
      c.fillText(r.l, left, y + r.size * 0.65);
      y += r.size * 1.3;
    }
  });
  text.userData.redraw(null);
  const sides = { left: new THREE.Group(), right: new THREE.Group(), under: new THREE.Group() };
  group.add(text, sides.left, sides.right, sides.under);
  sides.left.rotation.y = 0.2; // both columns turn a little towards the viewer
  sides.right.rotation.y = -0.2;
  let buttons = [], shown = '', key = '', body = { height: 1.7, reach: 0.6 }, wide = false, under = 0;

  function arrange() {
    const p = boardPlaces({ ...body, width: (wide ? WIDE : COLUMN) * PX, tall: TALL * PX });
    sides.left.position.set(p.left, p.top, 0);
    sides.right.position.set(p.right, p.top, 0);
    // low: the introduction stands in front of the eyes instead of above a head.
    const at = body.low ?? p.text;
    sides.under.position.set(0, at + (ROW + GAP) * PX, 0); // its buttons hang down from here
    text.position.y = at + under + (TEXT_TALL / 2) * PX;
  }

  function makeButton(spec, w) {
    const b = board(Math.round(w), ROW, (c, hover) => {
      c.globalAlpha = spec.on === false ? 0.4 : 1;
      c.fillStyle = hover && spec.on !== false ? '#a9e6f5' : spec.main ? '#ffd54d' : '#ffffff';
      c.beginPath(); c.roundRect(4, 4, w - 8, ROW - 8, 40); c.fill();
      if (!spec.number) drawPicto(c, spec.picto ?? spec.do, w / 2 - 54, 12, 108);
      c.fillStyle = '#14263a';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      // Six steps in a row: a name would be too small to read, it stands in the text.
      if (spec.number) { c.font = `700 100px ${FONT}`; c.fillText(spec.number, w / 2, ROW / 2 + 4); return; }
      let size = 54;
      do { size -= 2; c.font = `700 ${size}px ${FONT}`; } while (c.measureText(spec.label).width > w - 30 && size > 20);
      c.fillText(spec.label, w / 2, 150);
    });
    b.userData.spec = spec;
    b.userData.redraw(false);
    return b;
  }

  return {
    group,
    setText(value) { const next = JSON.stringify(value); if (next !== shown) { shown = next; text.userData.redraw(value); } },
    // height: of the person, reach: how far the labels go sideways, low: see arrange().
    setBody(next) { body = next; arrange(); },
    // left, right: rows from top to bottom, each a button, a list of buttons or null for a gap,
    // so that buttons keep their places. under: one row below the text.
    // A button: { do, label, picto?, number?, on, main }; the picto is named like the button.
    setButtons(next) {
      const now = JSON.stringify(next);
      if (now === key) return;
      key = now;
      for (const b of buttons) b.userData.free();
      buttons = [];
      wide = !!next.wide;
      const put = (side, row, y, width) => {
        const list = [row ?? []].flat(), w = (width - (list.length - 1) * 16) / list.length;
        list.forEach((spec, i) => {
          const b = makeButton(spec, w);
          b.position.set((-width / 2 + i * (w + 16) + w / 2) * PX, -(y + ROW / 2) * PX, 0);
          sides[side].add(b);
          buttons.push(b);
        });
      };
      for (const side of ['left', 'right']) next[side].forEach((row, i) => put(side, row, i * (ROW + GAP), wide ? WIDE : COLUMN));
      under = next.under ? (ROW + 2 * GAP) * PX : 0;
      if (next.under) put('under', next.under, 0, next.under.length > 1 ? TEXT : COLUMN);
      arrange();
    },
    // The button under the ray, or null.
    pick(raycaster) {
      const hit = raycaster.intersectObjects(buttons, false)[0];
      return hit ? { do: hit.object.userData.spec.on === false ? null : hit.object.userData.spec.do, distance: hit.distance } : null;
    },
    hover(name) {
      for (const b of buttons) {
        const on = b.userData.spec.do === name;
        if (b.userData.hover !== on) { b.userData.hover = on; b.userData.redraw(on); }
      }
    },
    dispose() { for (const b of buttons) b.userData.free(); text.userData.free(); group.removeFromParent(); },
  };
}
