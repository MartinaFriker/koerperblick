import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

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
