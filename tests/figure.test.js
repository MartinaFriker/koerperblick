import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { figureAt } from '../tools/figure.mjs';

function positions(file, name) {
  const b = readFileSync(new URL(`../assets/${file}`, import.meta.url));
  const jl = b.readUInt32LE(12), g = JSON.parse(b.toString('utf8', 20, 20 + jl));
  const acc = g.accessors[g.meshes[g.nodes.find(n => n.name === name).mesh].primitives[0].attributes.POSITION];
  const at = 28 + jl + g.bufferViews[acc.bufferView].byteOffset;
  return Array.from({ length: acc.count }, (_, i) => [0, 4, 8].map(o => b.readFloatLE(at + i * 12 + o)));
}

test('the figure stands on the floor, is as tall as the model and symmetric', () => {
  const p = positions('figur.glb', 'figur');
  const range = k => [Math.min(...p.map(v => v[k])), Math.max(...p.map(v => v[k]))];
  const [lo, hi] = range(1), [left, right] = range(0);
  assert.ok(Math.abs(lo) < 0.015 && Math.abs(hi - 1.719) < 0.015, `${lo} ${hi}`);
  assert.ok(Math.abs(left + right) < 0.01);
});

// Half width (left-right) of the surface near the middle, at a height.
const halfWidth = (p, y) => Math.max(...p.filter(v => Math.abs(v[1] - y) < 0.006 && Math.abs(v[0]) < 0.12).map(v => Math.abs(v[0])));

test('the neck is clearly narrower than the head, and the throat still fits in', () => {
  const p = positions('figur.glb', 'figur');
  const head = Math.max(...[1.58, 1.6, 1.62, 1.64].map(y => halfWidth(p, y)));
  const neck = Math.min(...[1.47, 1.48, 1.49, 1.5].map(y => halfWidth(p, y)));
  assert.ok(neck < head * 0.75, `neck ${neck}, head ${head}`);
  for (const name of ['speiseroehre', 'zunge', 'zaehne', 'speicheldruesen']) {
    for (const v of positions('verdauung.glb', name)) if (v[1] > 1.4) assert.ok(figureAt(v) < 0, `${name} ${v}`);
  }
});

test('the hands have separate fingers and stay in the picture', () => {
  const p = positions('figur.glb', 'figur').filter(v => v[0] > 0.2 && v[1] > 0.6);
  assert.ok(Math.min(...p.filter(v => v[1] < 0.9).map(v => v[1])) > 0.715);
  // Cut through the hand at the middle of the fingers: count separate pieces.
  const inside = [];
  for (let x = 0.2; x < 0.36; x += 0.002) for (let z = -0.08; z < 0.12; z += 0.002) if (figureAt([x, 0.775, z]) < 0) inside.push([x, z]);
  let pieces = 0;
  while (inside.length) {
    pieces++;
    const open = [inside.pop()];
    while (open.length) {
      const q = open.pop();
      for (let i = inside.length - 1; i >= 0; i--) if (Math.hypot(inside[i][0] - q[0], inside[i][1] - q[1]) < 0.0029) open.push(...inside.splice(i, 1));
    }
  }
  assert.ok(pieces >= 4 && pieces <= 5, `${pieces} fingers`);
});

test('the trunk organs fit inside the figure', () => {
  const fig = positions('figur.glb', 'figur').filter(v => Math.abs(v[0]) < 0.19);
  for (const name of ['magen', 'leber', 'duenndarm', 'dickdarm', 'enddarm']) {
    for (const v of positions('verdauung.glb', name).filter((_, i) => i % 40 === 0)) {
      // Compare with the figure's surface in the same direction at the same height.
      const ring = fig.filter(f => Math.abs(f[1] - v[1]) < 0.02);
      const a = Math.atan2(v[2], v[0]);
      const same = ring.filter(f => Math.abs(Math.atan2(Math.sin(Math.atan2(f[2], f[0]) - a), Math.cos(Math.atan2(f[2], f[0]) - a))) < 0.25);
      if (!same.length) continue;
      assert.ok(Math.hypot(v[0], v[2]) < Math.max(...same.map(f => Math.hypot(f[0], f[2]))) + 0.004, `${name} ${v}`);
    }
  }
});

test('the tube between throat and gullet is closed and its surface points outwards', () => {
  const b = readFileSync(new URL('../assets/verdauung.glb', import.meta.url));
  const jl = b.readUInt32LE(12), g = JSON.parse(b.toString('utf8', 20, 20 + jl));
  const prim = g.meshes[g.nodes.find(n => n.name === 'speiseroehre').mesh].primitives[0];
  const start = k => 28 + jl + g.bufferViews[g.accessors[k].bufferView].byteOffset;
  const p = positions('verdauung.glb', 'speiseroehre');
  const index = Array.from({ length: g.accessors[prim.indices].count }, (_, i) => b.readUInt32LE(start(prim.indices) + i * 4));
  let front = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [q, r, s] = [0, 1, 2].map(k => p[index[i + k]]);
    if (Math.max(q[1], r[1], s[1]) - Math.min(q[1], r[1], s[1]) < 0.018 || q[1] < 1.46) continue; // only the long tube sides
    const u = r.map((v, k) => v - q[k]), w = s.map((v, k) => v - q[k]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const others = [q, r, s].filter(v => v[1] < 1.475); // compare with the lower ring's middle
    const c = [others.reduce((a, v) => a + v[0], 0) / others.length - 0, others.reduce((a, v) => a + v[2], 0) / others.length - 0.0043];
    assert.ok(n[0] * c[0] + n[2] * c[1] > 0);
    front++;
  }
  assert.ok(front >= 20, `${front} tube triangles`);
});

// Edges of the figure in one direction along x, at a height and depth.
function cuts(y, z, from, to) {
  const out = [];
  for (let x = from, was = figureAt([from, y, z]) < 0; x <= to; x += 0.0005) {
    const is = figureAt([x, y, z]) < 0;
    if (is !== was) out.push(x);
    was = is;
  }
  return out;
}

test('the arm gets thinner without a knob at the elbow', () => {
  const width = (y, z = -0.008) => { const c = cuts(y, z, 0.13, 0.34).slice(-2); return c[1] - c[0]; };
  const upper = width(1.2), elbow = width(1.12), fore = width(1.07), wrist = width(0.93, 0.013);
  assert.ok(upper > elbow && elbow > wrist * 1.3, `${upper} ${elbow} ${wrist}`);
  assert.ok(fore - elbow < 0.005, `forearm ${fore}, elbow ${elbow}`);
});

test('hip and thigh form one even outline', () => {
  const edge = y => cuts(y, -0.005, 0.06, 0.2)[0];
  const line = []; for (let y = 0.6; y <= 1.0; y += 0.02) line.push(edge(y));
  for (let i = 1; i < line.length - 1; i++) assert.ok(Math.abs(line[i - 1] + line[i + 1] - 2 * line[i]) < 0.0025, `bend at ${0.6 + i * 0.02}: ${line}`);
  assert.ok(Math.max(...line) < 0.17);
});

test('only the crowns of the teeth show, set in gums', () => {
  const teeth = positions('verdauung.glb', 'zaehne'), gums = positions('verdauung.glb', 'zahnfleisch');
  const span = Math.max(...teeth.map(v => v[1])) - Math.min(...teeth.map(v => v[1]));
  assert.ok(span < 0.036, `teeth ${span} m high`);
  assert.ok(Math.max(...gums.map(v => v[1])) > Math.max(...teeth.map(v => v[1])), 'upper teeth end in the gum');
  assert.ok(Math.min(...gums.map(v => v[1])) < Math.min(...teeth.map(v => v[1])), 'lower teeth end in the gum');
  for (const v of gums) assert.ok(figureAt(v) < 0, `gum ${v}`);
});

test('the ears stand out softly and do not hang down like flaps', () => {
  // The outline from the front: the outermost point of head and ear at a height.
  const edge = y => { let out = 0; for (let z = -0.05; z < 0.02; z += 0.002) out = Math.max(out, cuts(y, z, 0.03, 0.11).at(-1) ?? 0); return out; };
  const line = []; for (let y = 1.54; y <= 1.66; y += 0.002) line.push(edge(y));
  const widest = 1.54 + line.indexOf(Math.max(...line)) * 0.002;
  assert.ok(widest > 1.595 && widest < 1.63, `widest at ${widest}`);
  assert.ok(Math.max(...line) - edge(1.66) > 0.006, 'there are ears');
  for (let i = 1; i < line.length; i++) assert.ok(Math.abs(line[i] - line[i - 1]) < 0.0035, `step of ${line[i] - line[i - 1]} at ${1.54 + i * 0.002}`);
});
