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
  const text = board(PIXELS, 470, (c, value) => {
    if (!value) return;
    let size = 58, lines;
    do { size -= 4; c.font = `500 ${size}px ${FONT}`; lines = wrap(c, value, PIXELS - 90); } while (lines.length * size * 1.3 > 400);
    const h = lines.length * size * 1.3 + 60, top = 470 - h;
    c.fillStyle = 'rgba(255,255,255,0.95)';
    c.beginPath(); c.roundRect(0, top, PIXELS, h, 40); c.fill();
    c.fillStyle = '#14263a';
    c.textBaseline = 'middle';
    lines.forEach((l, i) => c.fillText(l, 45, top + 30 + size * 1.3 * (i + 0.5)));
  });
  text.position.y = 235 * PX + 0.02;
  text.userData.redraw('');
  group.add(text);
  let buttons = [], shown = '', key = '';

  return {
    group,
    setText(value) { if (value !== shown) { shown = value; text.userData.redraw(value); } },
    // rows: [[{ do, label, picto?, on, main }]]; the picto is named like the button
    setButtons(rows) {
      const next = JSON.stringify(rows);
      if (next === key) return;
      key = next;
      for (const b of buttons) b.userData.free();
      buttons = rows.flatMap((row, r) => {
        const w = (PIXELS - (row.length - 1) * 20) / row.length;
        return row.map((spec, i) => {
          const b = board(Math.round(w), ROW, (c, hover) => {
            c.globalAlpha = spec.on === false ? 0.4 : 1;
            c.fillStyle = hover && spec.on !== false ? '#a9e6f5' : spec.main ? '#ffd54d' : '#ffffff';
            c.beginPath(); c.roundRect(4, 4, w - 8, ROW - 8, 40); c.fill();
            drawPicto(c, spec.picto ?? spec.do, w / 2 - 56, 14, 112);
            c.fillStyle = '#14263a';
            c.textAlign = 'center'; c.textBaseline = 'middle';
            let size = 48;
            do { size -= 2; c.font = `700 ${size}px ${FONT}`; } while (c.measureText(spec.label).width > w - 36 && size > 20);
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
