// Floating board for the headset: a text and big buttons, used with the ray.
import * as THREE from 'three';
import { drawPicto } from '../pictos.js';

const WIDTH = 0.62, PIXELS = 1000; // metres, texture pixels across
const PX = WIDTH / PIXELS;
const ROW = 190; // height of a button, texture pixels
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

export function createPanel() {
  const group = new THREE.Group();
  // value: { title?, text, note? }
  const text = board(PIXELS, 470, (c, value) => {
    if (!value?.text) return;
    let size = 58, rows, h;
    const line = (words, weight, color, scale = 1) => {
      c.font = `${weight} ${size * scale}px ${FONT}`;
      return wrap(c, words, PIXELS - 90).map(l => ({ l, weight, color, size: size * scale }));
    };
    do {
      size -= 4;
      rows = [...(value.title ? line(value.title, 700, '#1d6b84') : []), ...line(value.text, 500, '#14263a'), ...(value.note ? line(value.note, 500, '#4a6072', 0.75) : [])];
      h = rows.reduce((sum, r) => sum + r.size * 1.3, 60);
    } while (h > 466);
    c.fillStyle = 'rgba(255,255,255,0.95)';
    c.beginPath(); c.roundRect(0, 470 - h, PIXELS, h, 40); c.fill();
    c.textBaseline = 'middle';
    let y = 470 - h + 30;
    for (const r of rows) {
      c.font = `${r.weight} ${r.size}px ${FONT}`;
      c.fillStyle = r.color;
      c.fillText(r.l, 45, y + r.size * 0.65);
      y += r.size * 1.3;
    }
  });
  text.position.y = 235 * PX + 0.02;
  text.userData.redraw(null);
  group.add(text);
  let buttons = [], shown = '', key = '';

  return {
    group,
    setText(value) { const next = JSON.stringify(value); if (next !== shown) { shown = next; text.userData.redraw(value); } },
    // rows: [[{ do, label, picto?, number?, on, main }]]; the picto is named like the button.
    // null leaves a gap, so that buttons keep their places.
    setButtons(rows) {
      const next = JSON.stringify(rows);
      if (next === key) return;
      key = next;
      for (const b of buttons) b.userData.free();
      buttons = rows.flatMap((row, r) => {
        const w = (PIXELS - (row.length - 1) * 20) / row.length;
        return row.flatMap((spec, i) => {
          if (!spec) return [];
          const b = board(Math.round(w), ROW, (c, hover) => {
            c.globalAlpha = spec.on === false ? 0.4 : 1;
            c.fillStyle = hover && spec.on !== false ? '#a9e6f5' : spec.main ? '#ffd54d' : '#ffffff';
            c.beginPath(); c.roundRect(4, 4, w - 8, ROW - 8, 40); c.fill();
            if (!spec.number) drawPicto(c, spec.picto ?? spec.do, w / 2 - 56, 14, 112);
            c.fillStyle = '#14263a';
            c.textAlign = 'center'; c.textBaseline = 'middle';
            // Six steps in a row: a name would be too small to read, it stands above the text.
            if (spec.number) { c.font = `700 100px ${FONT}`; c.fillText(spec.number, w / 2, ROW / 2 + 4); return; }
            let size = 48;
            do { size -= 2; c.font = `700 ${size}px ${FONT}`; } while (c.measureText(spec.label).width > w - 24 && size > 20);
            c.fillText(spec.label, w / 2, 153);
          });
          b.userData.spec = spec;
          b.userData.redraw(false);
          b.position.set((-PIXELS / 2 + i * (w + 20) + w / 2) * PX, -(r * (ROW + 16) + ROW / 2) * PX - 0.01, 0);
          group.add(b);
          return b;
        });
      });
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
