import test from 'node:test';
import assert from 'node:assert/strict';
import { foodAt } from '../js/food.js';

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
