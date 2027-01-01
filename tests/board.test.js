import test from 'node:test';
import assert from 'node:assert/strict';
import { createLock, turnedAway, createRepeat, createTwist, boardPlaces } from '../js/xr/board.js';

test('after the board changed its kind, presses are ignored for half a second', () => {
  const lock = createLock(500);
  lock.show('fein', 0);
  assert.equal(lock.closed(499), true);
  assert.equal(lock.closed(501), false);
  lock.show('fein', 1000);
  assert.equal(lock.closed(1001), false, 'the same board again: quick presses count');
  lock.show('ansehen', 2000);
  assert.equal(lock.closed(2100), true);
});
test('the board is turned away once the viewer walked about 45 degrees around', () => {
  const at = deg => [Math.sin((deg * Math.PI) / 180) * 2, 1.6, Math.cos((deg * Math.PI) / 180) * 2];
  assert.equal(turnedAway([0, 0, 1], [0, 1.2, 0], at(0)), false);
  assert.equal(turnedAway([0, 0, 1], [0, 1.2, 0], at(40)), false);
  assert.equal(turnedAway([0, 0, 1], [0, 1.2, 0], at(50)), true);
  assert.equal(turnedAway([0, 0, 1], [0, 1.2, 0], at(180)), true);
});
test('holding a button repeats it, a short press does not', () => {
  const r = createRepeat(0.45, 0.2);
  let count = 0;
  for (let i = 0; i < 4; i++) if (r.hold('links', 0.1)) count++;
  assert.deepEqual([count, r.used], [0, false]);
  for (let i = 0; i < 6; i++) if (r.hold('links', 0.1)) count++;
  assert.ok(count >= 2 && count <= 4 && r.used, String(count));
  r.hold('rechts', 0.1);
  assert.equal(r.hold('rechts', 0.1), false, 'another button starts over');
  r.release();
  assert.equal(r.used, false);
});

test('the buttons stand left and right of the body, close to its labels, the text above the head', () => {
  for (const height of [1.1, 1.7, 2]) for (const reach of [0.5, 0.7]) {
    const p = boardPlaces({ height, reach, width: 0.26, tall: 0.65 });
    assert.equal(p.left, -p.right);
    assert.ok(p.right - 0.13 >= reach && p.right < reach + 0.2, 'beside the labels, but not far away');
    assert.ok(p.text > height, 'the face stays free');
    assert.ok(p.top - 0.65 > 0.2 && p.top < 1.75, `within reach of the eyes: ${p.top}`);
  }
});

test('two hands turn the figure like a steering wheel lying flat', () => {
  const t = createTwist();
  const hands = deg => { const a = (deg * Math.PI) / 180; return [[-0.2 * Math.cos(a), 1.2, 0.2 * Math.sin(a)], [0.2 * Math.cos(a), 1.2, -0.2 * Math.sin(a)]]; };
  assert.equal(t.turn(...hands(0)), 0, 'taking hold turns nothing');
  assert.ok(Math.abs(t.turn(...hands(10)) - (10 * Math.PI) / 180) < 1e-9);
  assert.ok(Math.abs(t.turn(...hands(0)) + (10 * Math.PI) / 180) < 1e-9);
  t.turn(...hands(175));
  assert.ok(Math.abs(t.turn(...hands(185)) - (10 * Math.PI) / 180) < 1e-9, 'no jump at half a turn');
  t.release();
  assert.equal(t.turn(...hands(60)), 0, 'a new grip starts over');
  assert.equal(createTwist().turn([0, 1, 0], [0.01, 1, 0]), 0);
});
