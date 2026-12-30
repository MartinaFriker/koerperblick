import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bloodMap, placeOn, LIVER, HEART } from '../js/blood.js';
import { figureAt } from '../tools/figure.mjs';

const path = JSON.parse(readFileSync(new URL('../assets/verdauung-path.json', import.meta.url), 'utf8'));
const { nodes, gathers, leaves, start, end } = bloodMap(path);
const gap = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

test('the lines start in the small bowel, spread over its whole length', () => {
  const bowel = path.points.slice(path.marks.duenndarm, path.marks.dickdarm + 1);
  const at = gathers.map(g => { const d = bowel.map(p => gap(p, nodes[g[0]].p)); return d.indexOf(Math.min(...d)) / bowel.length; });
  for (const g of gathers) assert.ok(Math.min(...bowel.map(p => gap(p, nodes[g[0]].p))) < 0.001);
  assert.ok(Math.min(...at) < 0.2 && Math.max(...at) > 0.8);
});
test('all blood passes the liver, then the heart, and reaches head, hands and feet', () => {
  for (const l of leaves) {
    const liver = l.findIndex(i => gap(nodes[i].p, LIVER) < 0.001), heart = l.findIndex(i => gap(nodes[i].p, HEART) < 0.001);
    assert.ok(liver >= 0 && heart > liver);
  }
  const ends = leaves.map(l => nodes[l.at(-1)].p);
  assert.ok(ends.some(p => p[1] > 1.6));
  for (const side of [-1, 1]) {
    assert.ok(ends.some(p => p[0] * side > 0.25 && p[1] < 0.88 && p[1] > 0.75), 'hand');
    assert.ok(ends.some(p => p[0] * side > 0.05 && p[1] < 0.1), 'foot');
  }
});
test('every line stays inside the body', () => {
  for (const { p } of nodes) assert.ok(figureAt(p) < -0.004, `${p} ${figureAt(p)}`);
});
test('distances grow evenly along every line, 0 is where the bowel lines meet', () => {
  for (const line of [...gathers, ...leaves]) {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [nodes[line[i - 1]], nodes[line[i]]];
      assert.ok(Math.abs(b.along - a.along - gap(a.p, b.p)) < 1e-6 && gap(a.p, b.p) < 0.03);
    }
  }
  for (const g of gathers) assert.equal(g.at(-1), leaves[0][0]);
  assert.equal(nodes[leaves[0][0]].along, 0);
  assert.equal(start, Math.min(...nodes.map(n => n.along)));
  assert.equal(end, Math.max(...nodes.map(n => n.along)));
});
test('zoom takes only the bowel end along; arms and legs are marked as limbs', () => {
  for (const g of gathers) assert.equal(nodes[g[0]].own, 1);
  for (const l of leaves) {
    assert.equal(nodes[l.at(-1)].own, 0);
    assert.equal(nodes[l[0]].limb, 0);
    const p = nodes[l.at(-1)].p;
    assert.equal(nodes[l.at(-1)].limb, p[1] < 1 ? 1 : 0);
  }
});
test('a place on a line lies between its neighbours', () => {
  const list = [{ along: 0 }, { along: 1 }, { along: 3 }];
  assert.deepEqual(placeOn(list, [0, 1, 2], 2), { a: 1, b: 2, f: 0.5 });
  assert.deepEqual(placeOn(list, [0, 1, 2], 9), { a: 1, b: 2, f: 1 });
  assert.deepEqual(placeOn(list, [0, 1, 2], -1), { a: 0, b: 1, f: 0 });
});
