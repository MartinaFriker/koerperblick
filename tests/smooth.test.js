import test from 'node:test';
import assert from 'node:assert/strict';
import { smoothDirections } from '../js/smooth.js';

// A tube along y with small bumps in its normals.
const N = 24, RINGS = 12, normals = [], index = [];
for (let r = 0; r < RINGS; r++) for (let i = 0; i < N; i++) {
  const a = (i / N) * 2 * Math.PI, bump = ((i + r) % 2 ? 1 : -1) * 0.8;
  const l = Math.hypot(1, bump);
  normals.push(Math.sin(a) / l, bump / l, Math.cos(a) / l);
  if (r) { const j = (i + 1) % N, p = (r - 1) * N, q = r * N; index.push(p + i, p + j, q + i, p + j, q + j, q + i); }
}
test('bumps disappear, the side a surface faces stays', () => {
  const out = smoothDirections(normals, index, 10);
  for (let r = 3; r < RINGS - 3; r++) for (let i = 0; i < N; i++) {
    const a = (i / N) * 2 * Math.PI, k = (r * N + i) * 3;
    assert.ok(out[k] * Math.sin(a) + out[k + 2] * Math.cos(a) > 0.95);
    assert.ok(Math.abs(Math.hypot(out[k], out[k + 1], out[k + 2]) - 1) < 1e-5);
  }
});
