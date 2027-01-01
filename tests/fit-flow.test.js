import test from 'node:test';
import assert from 'node:assert/strict';
import { createFitFlow, createGather, lineAfter } from '../js/xr/fit-flow.js';

const VIEWER = [0, 1.6, 0];
// A ray from the viewer's hand to a point in the room.
const to = p => { const o = [0.2, 1.2, -0.1]; return { origin: o, direction: p.map((v, i) => v - o[i]) }; };
const GOOD = [[0, 0, -2], [0, 1.6, -2], [-0.18, 1.3, -2], [0.18, 1.3, -2]];
function setup() {
  const said = [];
  return { said, flow: createFitFlow(key => said.push(key)) };
}

test('four aimed points lead to fine tuning, confirming finishes', () => {
  const { flow, said } = setup();
  flow.begin({ intro: true });
  assert.equal(flow.state, 'start');
  flow.go();
  const states = [flow.state];
  for (const p of GOOD) { flow.point(to(p), VIEWER); states.push(flow.state); }
  assert.deepEqual(states, ['boden', 'kopf', 'schulter1', 'schulter2', 'fein']);
  assert.ok(Math.abs(flow.fit.height - 1.6) < 1e-6 && Math.abs(flow.fit.widthScale - 0.9) < 1e-6);
  flow.adjust({ dx: 0.05 });
  assert.ok(Math.abs(flow.fit.position[0] - 0.05) < 1e-6);
  flow.confirm();
  assert.equal(flow.state, 'fertig');
  assert.deepEqual(said, ['start', 'boden', 'kopf', 'schulter1', 'schulter2', 'fein', 'bereit-brille']);
});

test('an implausible point keeps the step and says so', () => {
  const { flow, said } = setup();
  flow.begin();
  flow.point(to(GOOD[0]), VIEWER);
  flow.point(to([0, 0.3, -2]), VIEWER);
  assert.deepEqual([flow.state, said.at(-1)], ['kopf', 'punkt-tief']);
  flow.point(to(GOOD[1]), VIEWER);
  assert.equal(flow.state, 'schulter1');
});

test('aiming at the ceiling or away from the person changes nothing', () => {
  const { flow, said } = setup();
  flow.begin();
  flow.point({ origin: [0, 1.2, 0], direction: [0, 1, 0] }, VIEWER);
  assert.deepEqual([flow.state, said.at(-1)], ['boden', 'punkt-boden']);
  flow.point(to(GOOD[0]), VIEWER);
  flow.point({ origin: [0, 1.2, 0], direction: [0, 0, 1] }, VIEWER);
  assert.equal(flow.state, 'kopf');
});

test('walking while aiming: the plane stays where it was when the floor was marked', () => {
  const { flow } = setup();
  flow.begin();
  flow.point(to(GOOD[0]), VIEWER);
  for (const p of GOOD.slice(1)) flow.point(to(p), [1.2, 1.6, -0.8]);
  assert.equal(flow.state, 'fein');
  assert.ok(Math.abs(flow.fit.yaw) < 1e-6);
});

test('starting over forgets everything; confirming too early does nothing', () => {
  const { flow } = setup();
  flow.begin();
  flow.point(to(GOOD[0]), VIEWER);
  flow.confirm();
  assert.equal(flow.state, 'kopf');
  flow.begin();
  assert.deepEqual([flow.state, flow.fit, flow.marks.length], ['boden', null, 0]);
  flow.adjust({ dx: 1 });
  assert.equal(flow.fit, null);
});

test('small changes are collected, so the costly reshaping runs only now and then', () => {
  const g = createGather(0.2);
  assert.equal(g.add({ width: 0.01 }, 0.1), null);
  const sum = g.add({ width: 0.02, torso: 0.005 }, 0.11);
  assert.ok(Math.abs(sum.width - 0.03) < 1e-9 && sum.torso === 0.005);
  assert.equal(g.flush(), null);
  g.add({ torso: 0.01 }, 0.05);
  assert.deepEqual(g.flush(), { torso: 0.01 });
  assert.equal(g.flush(), null);
});

test('the floor instruction follows the "moved" message; the introduction waits for the viewer', () => {
  assert.equal(lineAfter('start', 'start'), null);
  assert.equal(lineAfter('verrutscht', 'boden'), 'boden');
  assert.equal(lineAfter('boden', 'boden'), null);
});
test('after an error the instruction for the same point comes again', () => {
  assert.equal(lineAfter('punkt-hoch', 'kopf'), 'kopf');
  assert.equal(lineAfter('punkt-gleich', 'schulter2'), 'schulter2');
});

test('pressing during the introduction goes on, but marks nothing; starting over skips it', () => {
  const { flow, said } = setup();
  flow.begin({ intro: true });
  assert.equal(flow.preview(to(GOOD[0]), VIEWER), null);
  flow.point(to(GOOD[0]), VIEWER);
  assert.deepEqual([flow.state, flow.marks.length, said], ['boden', 0, ['start', 'boden']]);
  flow.begin();
  assert.deepEqual([flow.state, said.at(-1)], ['boden', 'boden']);
});

test('the helper figure stands where one aims and grows with the points', () => {
  const { flow } = setup();
  flow.begin();
  assert.equal(flow.guess(null), null, 'nothing to show before the floor is aimed at');
  assert.equal(flow.guess([0, 0, -0.2], VIEWER), null, 'too close to be a person');
  const first = flow.guess([0.5, 0, -2], VIEWER);
  assert.deepEqual(first.position, [0.5, 0, -2]);
  assert.ok(first.height > 1.5 && Math.abs(first.yaw - Math.atan2(-0.5, 2)) < 1e-9, 'looks at the viewer');
  flow.point(to(GOOD[0]), VIEWER);
  assert.ok(Math.abs(flow.guess([0, 1.3, -2], VIEWER).height - 1.3) < 1e-9);
  assert.ok(flow.guess([0, 0.1, -2], VIEWER).height >= 0.9);
  flow.point(to(GOOD[1]), VIEWER);
  const wide = flow.guess([-0.24, 1.3, -2], VIEWER), slim = flow.guess([-0.15, 1.3, -2], VIEWER);
  assert.ok(wide.width > slim.width && Math.abs(wide.height - 1.6) < 1e-9);
  flow.point(to(GOOD[2]), VIEWER);
  assert.ok(Math.abs(flow.guess([0.18, 1.3, -2], VIEWER).width - 0.9) < 1e-6);
  flow.point(to(GOOD[3]), VIEWER);
  assert.equal(flow.guess(null, VIEWER), null);
});
