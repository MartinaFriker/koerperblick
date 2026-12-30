import test from 'node:test';
import assert from 'node:assert/strict';
import { createZoom } from '../js/zoom.js';

const PARTS = [{ id: 'a', connected: ['b'] }, { id: 'b', connected: ['a', 'c'] }, { id: 'c', connected: ['b'] }, { id: 'd', connected: [] }];

test('nothing selected: no scale, nobody pale, zoom does nothing', () => {
  const z = createZoom(PARTS);
  z.by(2);
  assert.deepEqual(z.state, { id: null, scale: 1, group: new Set(), pale: new Set() });
});
test('zooming takes direct neighbours along and makes the rest pale', () => {
  const z = createZoom(PARTS);
  z.select('a');
  assert.equal(z.state.pale.size, 0);
  z.by(2);
  assert.deepEqual(z.state, { id: 'a', scale: 2, group: new Set(['a', 'b']), pale: new Set(['c', 'd']) });
});
test('scale stays between 1 and 4', () => {
  const z = createZoom(PARTS);
  z.select('b');
  z.by(100);
  assert.equal(z.state.scale, 4);
  z.by(0.001);
  assert.equal(z.state.scale, 1);
  assert.equal(z.state.pale.size, 0);
  z.by(NaN);
  assert.equal(z.state.scale, 1);
});
test('another selection, no selection and reset all return to real size', () => {
  const z = createZoom(PARTS);
  for (const leave of [() => z.select('d'), () => z.select(null), () => z.reset()]) {
    z.select('a');
    z.by(3);
    leave();
    assert.equal(z.state.scale, 1);
    assert.equal(z.state.pale.size, 0);
  }
  assert.equal(z.state.id, 'a', 'reset keeps the selection');
});
test('selecting the same part again keeps the zoom', () => {
  const z = createZoom(PARTS);
  z.select('a');
  z.by(2);
  z.select('a');
  assert.equal(z.state.scale, 2);
});
test('following the food to the next organ keeps the size', () => {
  const z = createZoom(PARTS);
  z.follow('a');
  z.by(3);
  z.follow('c');
  assert.deepEqual(z.state, { id: 'c', scale: 3, group: new Set(['c', 'b']), pale: new Set(['a', 'd']) });
});
