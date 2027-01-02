import test from 'node:test';
import assert from 'node:assert/strict';
import { foodAt, createDrift } from '../js/food.js';

const path = { points: [[0, 3, 0], [0, 2, 0], [0, 1, 0], [1, 1, 0]], marks: { mund: 0, magen: 2, ende: 3 } };
test('starts and ends at the marks and moves evenly in between', () => {
  assert.deepEqual(foodAt(path, 'mund', 'magen', 0), [0, 3, 0]);
  assert.deepEqual(foodAt(path, 'mund', 'magen', 0.25), [0, 2.5, 0]);
  assert.deepEqual(foodAt(path, 'mund', 'magen', 1), [0, 1, 0]);
  assert.deepEqual(foodAt(path, 'magen', 'ende', 1), [1, 1, 0]);
});
test('stays on the path outside 0 to 1 and where start and end are the same', () => {
  assert.deepEqual(foodAt(path, 'mund', 'magen', -1), [0, 3, 0]);
  assert.deepEqual(foodAt(path, 'mund', 'magen', 5), [0, 1, 0]);
  assert.deepEqual(foodAt(path, 'mund', 'mund', 0.7), [0, 3, 0]);
});

test('nutrients leave calmly: each keeps its starting place and fades in and out', () => {
  const drift = createDrift(10, 4);
  const seen = new Map();
  let biggest = 0;
  for (let time = 50; time < 62; time += 0.05) {
    drift((time - 50) / 12, time).forEach((d, i) => {
      if (!d) return;
      const last = seen.get(i);
      if (last && d.life > last.life) {
        assert.equal(d.at, last.at, 'does not run along with the food');
        assert.ok(Math.abs(d.size - last.size) < 0.06, 'no sudden change of size');
      } else assert.ok(d.size < 0.06, 'starts small');
      biggest = Math.max(biggest, d.size);
      seen.set(i, d);
    });
  }
  assert.ok(seen.size === 10 && biggest > 0.95);
});
test('nutrients of an earlier journey are gone when it starts again', () => {
  const drift = createDrift(10, 4);
  for (let time = 0; time < 8; time += 0.1) drift(0.9, time);
  const again = drift(0.01, 8.1).filter(Boolean);
  assert.ok(again.every(d => d.at <= 0.01), JSON.stringify(again));
});
