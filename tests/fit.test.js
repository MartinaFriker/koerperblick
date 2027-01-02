import test from 'node:test';
import assert from 'node:assert/strict';
import { rayToFloor, rayToPlane, checkPoint, makeFit, defaultFit, adjustFit, warpPoint, transformFit, MODEL } from '../js/fit.js';

const near = (a, b, eps = 0.001) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) <= eps, `${a} vs ${b}`));
// A person at x = 1, z = -2, looking at a viewer who stands at the origin side.
const person = (height, shoulderY, width, at = [0, 0, -2]) => ({
  boden: at,
  kopf: [at[0], height, at[2]],
  schulter1: [at[0] - width / 2, shoulderY, at[2]],
  schulter2: [at[0] + width / 2, shoulderY, at[2]],
  viewer: [at[0], 1.5, at[2] + 2],
});

test('a person with the model\'s own proportions is not distorted', () => {
  const fit = makeFit(person(1.719, 1.438, 0.40));
  for (const p of [[0, 0, 0], [0.1, 0.878, 0.05], [0.2, 1.438, 0], [0.05, 1.6, 0.08], [0, 1.719, 0], [-0.1, 1.1, 0.12]]) near(warpPoint(fit, p), p);
});

test('a child: head top, shoulders and hip land exactly, heights never fold over', () => {
  const fit = makeFit(person(1.25, 1.01, 0.29));
  near([warpPoint(fit, [0, 1.719, 0])[1]], [1.25]);
  near(warpPoint(fit, [0.2, 1.438, 0]), [0.145, 1.01, 0]);
  near([warpPoint(fit, [0, 0.878, 0])[1]], [1.01 * 0.611]);
  let last = -1;
  for (let i = 0; i <= 100; i++) {
    const y = warpPoint(fit, [0, (1.719 * i) / 100, 0])[1];
    assert.ok(y > last);
    last = y;
  }
});

test('the order of the shoulders does not matter', () => {
  const p = person(1.5, 1.22, 0.33);
  assert.deepEqual(makeFit(p), makeFit({ ...p, schulter1: p.schulter2, schulter2: p.schulter1 }));
});

test('the body faces the viewer', () => {
  near([makeFit(person(1.6, 1.3, 0.36)).yaw], [0]);
  const side = makeFit({ boden: [0, 0, 0], kopf: [0, 1.6, 0], schulter1: [0, 1.3, -0.18], schulter2: [0, 1.3, 0.18], viewer: [2, 1.5, 0] });
  near([side.yaw], [Math.PI / 2]);
  near(side.position, [0, 0, 0]);
  near([side.widthScale], [0.9]);
});

test('rays: floor and upright plane', () => {
  near(rayToFloor({ origin: [0, 1, 0], direction: [0, -1, -1] }, 0), [0, 0, -1]);
  assert.equal(rayToFloor({ origin: [0, 1, 0], direction: [0, 0.2, -1] }, 0), null);
  assert.equal(rayToFloor({ origin: [0, 1, 0], direction: [0, 0, -1] }, 0), null);
  near(rayToPlane({ origin: [0, 1.5, 0], direction: [0.1, 0, -1] }, [0, 0, -2], [0, 1.5, 0]), [0.2, 1.5, -2]);
  assert.equal(rayToPlane({ origin: [0, 1.5, 0], direction: [0, 0, 1] }, [0, 0, -2], [0, 1.5, 0]), null);
});

test('implausible points are refused, good ones accepted', () => {
  const p = person(1.5, 1.22, 0.33);
  const v = { viewer: p.viewer };
  assert.equal(checkPoint('boden', p.boden, v), null);
  assert.equal(checkPoint('kopf', p.kopf, { ...v, boden: p.boden }), null);
  assert.equal(checkPoint('schulter1', p.schulter1, { ...v, boden: p.boden, kopf: p.kopf }), null);
  assert.equal(checkPoint('schulter2', p.schulter2, { ...v, ...p }), null);
  const body = { ...v, boden: p.boden, kopf: p.kopf }, all = { ...v, ...p };
  const why = (kind, point, known) => checkPoint(kind, point, known);
  assert.equal(why('boden', null, v), 'punkt-boden');
  assert.equal(why('boden', [0, 0, -9], v), 'punkt-weit');
  assert.equal(why('boden', [0, 0, -0.3], v), 'punkt-nah');
  assert.equal(why('kopf', [0, 0.4, -2], body), 'punkt-tief');
  assert.equal(why('kopf', [0, 2.6, -2], body), 'punkt-hoch');
  assert.equal(why('kopf', [0.7, 1.5, -2], body), 'punkt-daneben');
  assert.equal(why('kopf', null, body), 'punkt-daneben');
  assert.equal(why('schulter1', [0.2, 1.6, -2], body), 'punkt-hoch');
  assert.equal(why('schulter1', [0.2, 0.8, -2], body), 'punkt-tief');
  assert.equal(why('schulter2', p.schulter1, all), 'punkt-gleich');
  assert.equal(why('schulter2', [0.165, 1.08, -2], all), 'punkt-tief', 'lower than the first shoulder');
  assert.equal(why('schulter2', [NaN, 1, 0], all), 'punkt-daneben');
});

test('fine adjustment moves, turns and resizes within limits', () => {
  const fit = defaultFit([0, 0, -1.8], 0);
  near([fit.height], [1.7]);
  const moved = adjustFit(fit, { dx: 0.1, dz: -0.05, turn: 0.2, width: 0.1, torso: 0.03 });
  near(moved.position, [0.1, 0, -1.85]);
  near([moved.yaw, moved.widthScale - fit.widthScale, moved.hipY - fit.hipY], [0.2, 0.1, -0.03]);
  let f = fit;
  for (let i = 0; i < 200; i++) f = adjustFit(f, { width: 0.1, torso: 0.1 });
  assert.ok(f.widthScale <= 1.6 && f.hipY >= f.shoulderY * 0.5);
});

test('moving the reference space there and back restores the fit', () => {
  const fit = makeFit(person(1.6, 1.3, 0.36, [0.4, 0, -1.7]));
  const a = 0.7, c = Math.cos(a), s = Math.sin(a);
  // column-major, rotation about Y plus a shift, and its inverse
  const m = [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0.3, 0.1, -0.2, 1];
  const inv = [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, -(c * 0.3 - s * -0.2), -0.1, -(s * 0.3 + c * -0.2), 1];
  const back = transformFit(transformFit(fit, m), inv);
  near(back.position, fit.position);
  near([back.yaw], [fit.yaw]);
});

test('the head can be moved to where the mouth is, the trunk stays', () => {
  const plain = defaultFit([0, 0, 0], 0, MODEL.top);
  for (const shift of [[0, -0.12, 0], [0.05, -0.06, 0.02], [0, 0.1, 0]]) {
    const fit = { ...plain, headShift: shift };
    for (const p of [[0.03, MODEL.mouth, 0.08], [0, 1.65, 0]]) warpPoint(fit, p).forEach((v, i) => assert.ok(Math.abs(v - warpPoint(plain, p)[i] - shift[i]) < 1e-9));
    assert.deepEqual(warpPoint(fit, [0.1, 1.15, 0.05]), warpPoint(plain, [0.1, 1.15, 0.05]));
    let last = -1;
    for (let y = 1; y < 1.7; y += 0.005) { const h = warpPoint(fit, [0, y, 0])[1]; assert.ok(h > last, `throat folds at ${y}`); last = h; }
  }
});

test('the organs of the belly stay where they are, however far the head moves', () => {
  const plain = defaultFit([0, 0, 0], 0, MODEL.top), fit = { ...plain, headShift: [0, -0.45, 0] };
  for (const y of [0.9, 1.1, 1.26]) assert.deepEqual(warpPoint(fit, [0.05, y, 0.05]), warpPoint(plain, [0.05, y, 0.05]));
});
