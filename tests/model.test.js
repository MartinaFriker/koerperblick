import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const GLB = new URL('../assets/verdauung.glb', import.meta.url);
const PATH = new URL('../assets/verdauung-path.json', import.meta.url);
const MESHES = ['zaehne', 'zahnfleisch', 'zunge', 'speicheldruesen', 'speiseroehre', 'magen', 'leber', 'gallenblase',
  'bauchspeicheldruese', 'zwoelffingerdarm', 'duenndarm', 'blinddarm', 'dickdarm', 'enddarm'];

function readGlb() {
  const b = readFileSync(GLB);
  assert.equal(b.toString('latin1', 0, 4), 'glTF');
  return JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
}

test('one mesh per part, within the triangle and size budget', () => {
  const g = readGlb();
  assert.deepEqual(g.nodes.map(n => n.name).sort(), [...MESHES].sort());
  const triangles = g.meshes.reduce((s, m) => s + g.accessors[m.primitives[0].indices].count / 3, 0);
  assert.ok(triangles > 20000 && triangles <= 120000, `${triangles} triangles`);
  assert.ok(statSync(GLB).size <= 4e6);
});

test('the organs lie inside the body in app coordinates', () => {
  const g = readGlb();
  for (const m of g.meshes) {
    const { min, max } = g.accessors[m.primitives[0].attributes.POSITION];
    assert.ok(min[0] >= -0.35 && max[0] <= 0.35 && min[1] >= 0 && max[1] <= 1.75 && min[2] >= -0.3 && max[2] <= 0.3, m.name);
  }
});

test('the food path runs without gaps from the mouth to the exit', () => {
  const { points, marks } = JSON.parse(readFileSync(PATH, 'utf8'));
  const order = ['mund', 'magen', 'duenndarm', 'dickdarm', 'enddarm', 'ende'].map(k => marks[k]);
  assert.equal(order[0], 0);
  assert.equal(order.at(-1), points.length - 1);
  for (let i = 1; i < order.length; i++) assert.ok(order[i] > order[i - 1]);
  for (let i = 1; i < points.length; i++) {
    assert.ok(Math.hypot(...points[i].map((v, k) => v - points[i - 1][k])) <= 0.03, `gap at ${i}`);
  }
  assert.ok(points[0][1] > 1.45);
  assert.ok(points.at(-1)[1] < 0.85);
});

test('the food crosses the whole stomach and leaves it at its lower right end', () => {
  const { points, marks } = JSON.parse(readFileSync(PATH, 'utf8'));
  const inside = points.slice(marks.magen, marks.duenndarm + 1);
  assert.ok(Math.max(...inside.map(p => p[0])) > 0.055, 'reaches the wide left part');
  assert.ok(points[marks.duenndarm][0] < -0.015, 'leaves on the right side of the body');
  assert.ok(inside.length > 18);
});
