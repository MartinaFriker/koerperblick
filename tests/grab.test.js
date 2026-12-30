import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPointers } from '../js/xr/pointer.js';
import { createMeal } from '../js/xr/meal.js';

function setup() {
  const hands = [new THREE.Group(), new THREE.Group()], scene = new THREE.Scene(), log = [];
  const meal = createMeal({ scene, ids: ['apfel', 'brot', 'banane'], onTake: () => log.push('take'), onEat: id => log.push(`eat ${id}`) });
  const { pointers } = createPointers({ xr: { getController: i => hands[i] } }, scene, {
    onGrab: p => meal.grab(p), onRelease: p => meal.release(p, p.aim()), onSelect: () => log.push('tap'),
  });
  const hand = hands[0];
  const move = (x, y, z) => hand.position.set(x, y, z);
  const press = () => hand.dispatchEvent({ type: 'selectstart' });
  const letGo = () => { hand.dispatchEvent({ type: 'select' }); hand.dispatchEvent({ type: 'selectend' }); };
  const run = seconds => { for (let t = 0; t < seconds; t += 0.02) { hand.updateMatrixWorld(true); scene.updateMatrixWorld(true); for (const p of pointers) p.aim(); meal.update(0.02); } };
  meal.show(new THREE.Vector3(0, 1.1, -0.8), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1.5, -1.8));
  run(0.02);
  return { log, meal, move, press, letGo, run };
}

test('food carried to the mouth is eaten, and letting go afterwards is not a tap', () => {
  const { log, move, press, letGo, run } = setup();
  move(0, 1.1, 0);
  press();
  move(0, 1.5, -1.45);
  run(2);
  assert.deepEqual(log, ['take', 'eat brot']);
  letGo();
  assert.deepEqual(log, ['take', 'eat brot'], 'a tap would stop the journey');
  press(); letGo();
  assert.equal(log.at(-1), 'tap', 'the next press works normally again');
});
test('food let go elsewhere flies back and can be taken again', () => {
  const { log, meal, move, press, letGo, run } = setup();
  move(0, 1.1, 0);
  press();
  move(1, 1.1, -0.5);
  run(1);
  letGo();
  run(2);
  assert.deepEqual([log, meal.visible], [['take'], true]);
  move(0, 1.1, 0);
  run(0.02);
  press();
  assert.deepEqual(log, ['take', 'take']);
});
