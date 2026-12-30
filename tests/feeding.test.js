import test from 'node:test';
import assert from 'node:assert/strict';
import { reachesMouth, grainLook, FOOD_COLORS } from '../js/food.js';

const mouth = [0, 1.5, -1.8];
test('food counts as eaten when it is held at the mouth', () => {
  const away = { origin: [0, 1.4, -1.2], direction: [1, 0, 0] };
  assert.equal(reachesMouth(away, [0.05, 1.45, -1.75], mouth), true);
  assert.equal(reachesMouth(away, [0.3, 1.4, -1.5], mouth), false);
});
test('from further away, aiming at the mouth is enough; aiming past or backwards is not', () => {
  const from = [0.3, 1.2, 0], at = p => ({ origin: from, direction: p.map((v, i) => v - from[i]) });
  const held = [0.3, 1.2, -0.3];
  assert.equal(reachesMouth(at(mouth), held, mouth), true);
  assert.equal(reachesMouth(at([0.6, 1.5, -1.8]), held, mouth), false);
  assert.equal(reachesMouth({ origin: from, direction: at(mouth).direction.map(v => -v) }, held, mouth), false);
});
test('food starts as few big pieces and is chewed into many small ones', () => {
  const visible = t => Array.from({ length: 28 }, (_, i) => grainLook('kauen', t, i, 28)).filter(g => g.size > 0.05);
  assert.ok(visible(0).length <= 4);
  assert.equal(visible(1).length, 28);
  assert.ok(Math.max(...visible(0).map(g => g.size)) > 2 * Math.max(...visible(1).map(g => g.size)));
});
test('colours: the food can be recognised first, at the end everything is brown', () => {
  const color = (food, step, t) => grainLook(step, t, 1, 28, food).color;
  assert.notEqual(color('apfel', 'kauen', 0), color('banane', 'kauen', 0));
  assert.ok(FOOD_COLORS.apfel.includes(color('apfel', 'kauen', 0)));
  assert.equal(color('apfel', 'ausscheiden', 1), color('banane', 'ausscheiden', 1));
  for (const step of ['kauen', 'schlucken', 'magen', 'duenndarm', 'dickdarm', 'ausscheiden']) {
    for (const food of [null, 'apfel', 'brot', 'banane']) assert.match(color(food, step, 0.5), /^#[0-9a-f]{6}$/);
  }
});
