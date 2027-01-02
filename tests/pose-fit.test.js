import test from 'node:test';
import assert from 'node:assert/strict';
import { poseToPlace, createTracker, headShift, JOINTS, MIDDLE } from '../js/camera/pose-fit.js';
import { warpPoint, defaultFit, MODEL } from '../js/fit.js';

const video = { w: 1280, h: 720 }, stage = { w: 1280, h: 720 };
const near = (a, b, d, what) => assert.ok(Math.abs(a - b) <= d, `${what}: ${a} instead of ${b}`);

// What the detection would return for a person: x, y in pixels of the video is
// the middle of the trunk, ppm pixels per metre.
function pose({ x = 640, y = 360, ppm = 400, yaw = 0, roll = 0, wide = 1, head = 1, seen = 0.99, size = video, mouthAt = null } = {}) {
  const middle = (JOINTS.shoulderY + JOINTS.hipY) / 2;
  const points = Array.from({ length: 33 }, () => [0, 1, 0]);
  const put = (i, px, py, pz = 0) => { points[i] = [px, py, pz]; };
  put(11, JOINTS.shoulderHalf * wide, JOINTS.shoulderY); put(12, -JOINTS.shoulderHalf * wide, JOINTS.shoulderY);
  put(23, 0.1, JOINTS.hipY); put(24, -0.1, JOINTS.hipY);
  const mouth = warpPoint({ hipY: 0.878, shoulderY: 1.438, widthScale: 1, headScale: head }, [0, JOINTS.mouthY, 0])[1];
  const [mx, my] = mouthAt ?? [0, mouth]; // the face around it: outer corners of the eyes, ears
  put(9, mx + 0.025 * head, my); put(10, mx - 0.025 * head, my);
  put(3, mx + 0.045 * head, my + 0.068 * head); put(6, mx - 0.045 * head, my + 0.068 * head);
  put(7, mx + 0.0725 * head, my + 0.05 * head); put(8, mx - 0.0725 * head, my + 0.05 * head);
  const world = points.map(([a, b, c]) => {
    const tx = a * Math.cos(yaw) + c * Math.sin(yaw), tz = -a * Math.sin(yaw) + c * Math.cos(yaw), ty = b - middle;
    return [tx * Math.cos(roll) - ty * Math.sin(roll), tx * Math.sin(roll) + ty * Math.cos(roll), tz];
  });
  return {
    landmarks: world.map(([a, b]) => ({ x: (x + a * ppm) / size.w, y: (y - b * ppm) / size.h, visibility: seen })),
    world: world.map(([a, b, c]) => ({ x: a, y: -b, z: -c, visibility: seen })),
  };
}
const place = (p, v = video, s = stage) => poseToPlace(p.landmarks, p.world, v, s);

test('a person from the front: place, size and shape', () => {
  const p = place(pose({ x: 500, y: 300 }));
  near(p.x, 500, 0.5, 'x'); near(p.y, 300, 0.5, 'y'); near(p.ppm, 400, 1, 'size');
  near(p.yaw, 0, 0.01, 'yaw'); near(p.roll, 0, 0.01, 'roll');
  near(p.widthScale, 1, 0.01, 'width'); near(p.headScale, 1, 0.02, 'head');
});
test('broad or narrow shoulders and a large head, as children have it', () => {
  near(place(pose({ wide: 1.2 })).widthScale, 1.2, 0.01, 'broad');
  near(place(pose({ wide: 0.85 })).widthScale, 0.85, 0.01, 'narrow');
  near(place(pose({ head: 1.25 })).headScale, 1.25, 0.03, 'head');
});
test('turning and leaning to both sides', () => {
  for (const yaw of [-0.7, 0.5]) { const p = place(pose({ yaw })); near(p.yaw, yaw, 0.02, 'yaw'); near(p.widthScale, 1, 0.03, 'width while turned'); }
  for (const roll of [-0.3, 0.3]) { const p = place(pose({ roll })); near(p.roll, roll, 0.02, 'roll'); near(p.ppm, 400, 2, 'size'); near(p.yaw, 0, 0.05, 'yaw while leaning'); }
  near(Math.abs(place(pose({ yaw: Math.PI })).yaw), Math.PI, 0.05, 'from behind');
});
test('seen from the side the shoulder width cannot be measured', () => {
  assert.equal(place(pose({ yaw: 1.4 })).widthScale, null);
});
test('the video fills the screen, its edges may be cut off', () => {
  const p = place(pose(), video, { w: 400, h: 800 }); // upright phone, video sideways
  near(p.x, 200, 0.5, 'x'); near(p.y, 400, 0.5, 'y'); near(p.ppm, 400 * 800 / 720, 1, 'size');
});
test('nothing without shoulders and hips in the picture', () => {
  assert.equal(poseToPlace(undefined, undefined, video, stage), null);
  assert.equal(place(pose({ seen: 0.2 })), null);
  const hips = pose();
  hips.landmarks[23].visibility = hips.landmarks[24].visibility = 0.1;
  assert.equal(place(hips), null);
  assert.equal(place(pose({ y: 680 })), null, 'hips below the edge of the picture');
});
test('the tracker is calm with a trembling detection, but follows a walking person', () => {
  const t = createTracker();
  let low = Infinity, high = -Infinity;
  for (let i = 0; i < 90; i++) {
    const s = t.update(1 / 30, place(pose({ x: 640 + (i % 2 ? 4 : -4) })));
    if (i > 30) { low = Math.min(low, s.x); high = Math.max(high, s.x); }
  }
  assert.ok(high - low < 2.5, `trembles by ${high - low}`);
  let s;
  for (let i = 0; i < 60; i++) s = t.update(1 / 30, place(pose({ x: 640 + i * 6 })));
  near(s.x, 640 + 59 * 6, 9, 'lag');
});
test('the shortest way is taken when the turn passes half a circle', () => {
  const t = createTracker();
  for (let i = 0; i < 60; i++) t.update(1 / 30, place(pose({ yaw: 3.1 })));
  for (let i = 0; i < 5; i++) near(Math.abs(t.update(1 / 30, place(pose({ yaw: -3.1 }))).yaw), Math.PI, 0.1, 'yaw');
});
test('the shape changes rarely, because that is costly', () => {
  const t = createTracker(), shapes = new Set();
  for (let i = 0; i < 300; i++) { const s = t.update(1 / 30, place(pose({ wide: 1.1 + 0.03 * Math.sin(i), head: 1.1 + 0.03 * Math.cos(i * 1.7) }))); shapes.add([s.widthScale, s.headScale].join()); }
  assert.ok(shapes.size <= 4, `${shapes.size} shapes`);
  near(Number([...shapes].at(-1).split(',')[0]), 1.1, 0.05, 'width');
});
test('a short gap in the detection does not matter, a longer one ends it', () => {
  const t = createTracker();
  for (let i = 0; i < 10; i++) t.update(1 / 30, place(pose()));
  assert.ok(t.update(0.3, null));
  assert.equal(t.update(0.8, null), null);
  assert.ok(Math.abs(t.update(1 / 30, place(pose({ x: 200 }))).x - 200) < 1, 'starts at the new place at once');
});

test('the mouth is taken from the picture, wherever the head is', () => {
  const middle = (JOINTS.shoulderY + JOINTS.hipY) / 2;
  // bent over a phone: the mouth is hardly higher than the shoulders
  for (const roll of [0, 0.3]) {
    const p = place(pose({ mouthAt: [0.05, 1.43], head: 1.3, roll }));
    near(p.mouthUp, 1.43 - middle, 0.002, 'height'); near(p.mouthSide, 0.05, 0.002, 'sideways'); near(p.headScale, 1.3, 0.03, 'size of the head');
  }
  const t = createTracker();
  let s;
  for (let i = 0; i < 40; i++) s = t.update(1 / 30, place(pose({ mouthAt: [0, i < 10 ? 1.53 : 1.43] })));
  near(s.mouthUp, 1.43 - middle, 0.005, 'followed');
});

test('on an upright phone the whole picture is shown, with edges beside it', () => {
  const upright = { w: 480, h: 640 }, p = place(pose({ x: 240, y: 320, size: upright }), upright, { w: 390, h: 480, whole: true });
  near(p.x, 195, 0.5, 'x'); near(p.y, 240, 0.5, 'y'); near(p.ppm, 400 * 480 / 640, 1, 'size');
});

test('nothing while the camera changes and the video has no size', () => {
  assert.equal(place(pose(), { w: 0, h: 0 }), null);
  assert.equal(place(pose(), video, { w: 0, h: 0 }), null);
});

test('the drawn mouth lies on the seen mouth, also far down when a phone looks from above', () => {
  for (const [height, head, yaw, roll] of [[1.55, 1, 0, 0], [1.4, 1.5, 0.4, 0.2], [1.25, 1.8, 0, -0.2], [1.12, 2, -0.3, 0]]) {
    const p = place(pose({ mouthAt: [0.03, height], head, roll })), away = 1.5, offX = 0.1, offY = -0.1;
    near(p.headScale, head, 0.05, 'size of the head');
    const fit = { ...defaultFit([0, -MIDDLE, 0], yaw, MODEL.top), widthScale: 1, headScale: p.headScale };
    const [x, y, z] = warpPoint({ ...fit, headShift: headShift(fit, { ...p, offX, offY }, away) }, [0, MODEL.mouth, 0.085]);
    // through the camera, as the holder draws it
    const tx = x * Math.cos(yaw) + z * Math.sin(yaw), tz = -x * Math.sin(yaw) + z * Math.cos(yaw), ty = y - MIDDLE;
    const k = away / (away - tz), seen = [(offX + tx * Math.cos(roll) - ty * Math.sin(roll)) * k - offX, (offY + tx * Math.sin(roll) + ty * Math.cos(roll)) * k - offY];
    near(seen[0], 0.03 * Math.cos(roll) - (height - MIDDLE) * Math.sin(roll), 0.004, `sideways at ${height}`);
    near(seen[1], 0.03 * Math.sin(roll) + (height - MIDDLE) * Math.cos(roll), 0.004, `height at ${height}`);
  }
});
