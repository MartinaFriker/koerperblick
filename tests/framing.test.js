import test from 'node:test';
import assert from 'node:assert/strict';
import { frameBody, isTap } from '../js/framing.js';

const SLOPE = 2 * Math.tan((14 * Math.PI) / 180);
const BODY = { top: 1.76, bottom: 0.72, width: 1.5 };
// Where a height in metres lands on the screen, in pixels from the top.
const pixel = (f, h, y) => h / 2 - (y - f.y) * f.perMetre - f.offset[1];

test('the body fits into the free part of the screen, whatever covers the rest', () => {
  for (const [w, h, free] of [[1280, 800, [0, 0, 1280, 560]], [375, 812, [0, 0, 375, 480]], [812, 375, [250, 0, 620, 375]]]) {
    const f = frameBody({ w, h, free, slope: SLOPE, ...BODY });
    assert.ok(pixel(f, h, BODY.top) >= free[1] - 0.5 && pixel(f, h, BODY.bottom) <= free[3] + 0.5, `${w}x${h}`);
    assert.ok(BODY.width * f.perMetre <= free[2] - free[0] + 0.5);
    assert.ok(Math.abs(w / 2 - f.offset[0] - (free[0] + free[2]) / 2) < 0.5, 'in the middle of the free part');
    assert.ok(Math.abs(f.perMetre - h / (f.distance * SLOPE)) < 1e-6);
  }
});
test('an enlarged part moves to the middle of the free part, a normal one leaves the view alone', () => {
  const free = [0, 0, 375, 480], at = { w: 375, h: 812, free, slope: SLOPE, ...BODY };
  const normal = frameBody(at);
  assert.deepEqual(frameBody({ ...at, focus: { y: 1.6, scale: 1 } }), normal);
  const near = frameBody({ ...at, focus: { y: 1.6, scale: 2.2 } });
  assert.ok(Math.abs(pixel(near, 812, 1.6) - 240) < 1);
});
test('a shaky finger still taps, a real drag does not', () => {
  assert.equal(isTap(10, 'touch'), true);
  assert.equal(isTap(20, 'touch'), false);
  assert.equal(isTap(10, 'mouse'), false);
});
