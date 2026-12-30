import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutLabels, labelCentre } from '../js/labels.js';

test('labels never overlap, keep the order of their anchors and stay near the body', () => {
  const anchors = Array.from({ length: 15 }, (_, i) => ({ id: 'p' + i, x: ((i * 7) % 5) - 2, y: 1.0 + ((i * 13) % 15) * 0.02 }));
  const placed = layoutLabels(anchors, 0.06);
  assert.equal(placed.length, 15);
  for (const side of [-1, 1]) {
    const column = placed.filter(p => p.side === side).sort((a, b) => a.y - b.y);
    assert.ok(column.length >= 7);
    for (let i = 1; i < column.length; i++) {
      assert.ok(column[i].y - column[i - 1].y >= 0.06 - 1e-9);
      const y = id => anchors.find(a => a.id === id).y;
      assert.ok(y(column[i].id) >= y(column[i - 1].id));
    }
    assert.ok(column[0].y > 0.7 && column.at(-1).y < 1.7);
  }
});
test('labels go to the side their part is on; one or none also work', () => {
  assert.deepEqual(layoutLabels([], 0.06), []);
  const two = layoutLabels([{ id: 'l', x: -1, y: 1 }, { id: 'r', x: 1, y: 1 }], 0.06);
  assert.equal(two.find(p => p.id === 'l').side, -1);
  assert.equal(two.find(p => p.id === 'r').side, 1);
  assert.equal(layoutLabels([{ id: 'a', x: 0, y: 1.2 }], 0.06)[0].y, 1.2);
});
test('a single label also goes to the side of its part', () => {
  assert.equal(layoutLabels([{ id: 'a', x: -0.1, y: 1 }], 0.06)[0].side, -1);
  assert.equal(layoutLabels([{ id: 'a', x: 0.1, y: 1 }], 0.06)[0].side, 1);
});
test('a label stays inside the visible width, but never moves past the middle', () => {
  assert.ok(Math.abs(labelCentre(0.36, 0.4, Infinity) - 0.56) < 1e-9);
  assert.ok(Math.abs(labelCentre(0.36, 0.4, 0.7) - 0.5) < 1e-9);
  assert.ok(Math.abs(labelCentre(0.36, 0.2, 0.7) - 0.46) < 1e-9);
  assert.equal(labelCentre(0.36, 0.4, 0.1), 0.2);
});
