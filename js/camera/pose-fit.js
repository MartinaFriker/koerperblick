// From the detected joints of a person in the camera picture to the place and
// shape of the body model. Pure maths, no DOM, no Three.js.
import { warpPoint, MODEL } from '../fit.js';

// Where the detected joints are in the model, metres. The joints lie lower than
// the top of the shoulders and higher than the crotch.
export const JOINTS = { shoulderY: 1.395, hipY: 0.91, shoulderHalf: 0.165, mouthY: MODEL.mouth };
const FACE = { earsWide: 0.145, eyesUp: 0.068 }; // between the ears; from the mouth up to the eyes
const EYES = [3, 6], EARS = [7, 8]; // left, right; outer corners of the eyes
export const MIDDLE = (JOINTS.shoulderY + JOINTS.hipY) / 2;
const TRUNK = JOINTS.shoulderY - JOINTS.hipY;
const MOUTH = [9, 10], SHOULDERS = [11, 12], HIPS = [23, 24]; // left, right
const SURE = 0.5, EDGE = 0.03; // EDGE: a joint may be this much outside of the picture

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const middle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

// video, stage: { w, h }. The video covers the stage, its edges may be cut off;
// with stage.whole all of it is shown.
// Gives null if the trunk is not visible, otherwise
// { x, y }: middle of the trunk on the stage, pixels; ppm: pixels per metre;
// yaw, roll; widthScale, headScale: see fit.js, null if it cannot be measured;
// mouthSide, mouthUp: the mouth seen from the middle of the trunk, metres,
// measured along the trunk. Null if the mouth is not visible.
export function poseToPlace(landmarks, world, video, stage) {
  if (!landmarks?.length || !world?.length || !video.w || !video.h) return null; // no size while the camera changes
  const visible = i => {
    const p = landmarks[i];
    return (p.visibility ?? 1) >= SURE && p.x > -EDGE && p.x < 1 + EDGE && p.y > -EDGE && p.y < 1 + EDGE;
  };
  if (![...SHOULDERS, ...HIPS].every(visible)) return null;
  const grow = Math[stage.whole ? 'min' : 'max'](stage.w / video.w, stage.h / video.h);
  const at = i => [(landmarks[i].x - 0.5) * video.w * grow + stage.w / 2, (landmarks[i].y - 0.5) * video.h * grow + stage.h / 2];

  const shoulders = middle(...SHOULDERS.map(at)), hips = middle(...HIPS.map(at));
  const up = [shoulders[0] - hips[0], hips[1] - shoulders[1]]; // y upwards
  const length = Math.hypot(...up);
  if (length < 10) return null;
  const ppm = length / TRUNK, roll = Math.atan2(-up[0], up[1]);

  // Turn: shoulders and hips together tremble less than the shoulders alone.
  let side = 0, depth = 0;
  for (const [l, r] of [SHOULDERS, HIPS]) {
    const dx = world[l].x - world[r].x, dy = world[r].y - world[l].y;
    side += dx * Math.cos(roll) + dy * Math.sin(roll);
    depth += world[l].z - world[r].z;
  }
  const yaw = Math.atan2(depth, side);

  const [l, r] = SHOULDERS.map(at), seen = Math.abs(Math.cos(yaw));
  const widthScale = seen < 0.6 ? null : clamp(Math.hypot(l[0] - r[0], l[1] - r[1]) / ppm / seen / (2 * JOINTS.shoulderHalf), 0.75, 1.4);
  const [x, y] = middle(shoulders, hips);
  if (!MOUTH.every(visible)) return { x, y, ppm, yaw, roll, widthScale, headScale: null, mouthSide: null, mouthUp: null };

  // The mouth goes where it is seen: a head bent over a phone is much lower
  // than one could tell from the trunk.
  const mouth = middle(...MOUTH.map(at)), dx = (mouth[0] - x) / ppm, dy = (y - mouth[1]) / ppm;
  const mouthSide = dx * Math.cos(roll) + dy * Math.sin(roll), mouthUp = dy * Math.cos(roll) - dx * Math.sin(roll);
  // Turning the head makes it narrow, nodding makes it low: the larger one counts.
  const eyes = middle(...EYES.map(at)), [left, right] = EARS.map(at);
  const headScale = clamp(Math.max(Math.hypot(left[0] - right[0], left[1] - right[1]) / FACE.earsWide, Math.hypot(eyes[0] - mouth[0], eyes[1] - mouth[1]) / FACE.eyesUp) / ppm, 0.75, 2.2); // a face close to the camera is large
  return { x, y, ppm, yaw, roll, widthScale, headScale, mouthSide, mouthUp };
}

const LIPS = [0, MODEL.mouth, 0.085]; // between the lips, in the model
const FAR = 0.6; // metres; only against nonsense. A phone held high sees the mouth far below the shoulders.
const limit = v => Math.min(FAR, Math.max(-FAR, v));

// How far the head must be moved, so that the mouth is seen where the person has it.
// away: distance of the middle of the body from the camera. place.offX, offY:
// that middle, seen from the middle of the picture, metres.
export function headShift(fit, place, away) {
  if (place.mouthUp === null) return undefined;
  const [x, y, z] = warpPoint(fit, LIPS), cos = Math.cos(fit.yaw), sin = Math.sin(fit.yaw);
  // What is closer to the camera looks larger and further from the middle of
  // the picture: where must it be at the depth of the mouth?
  const near = 1 - (z * cos - x * sin) / away;
  const turn = [Math.cos(place.roll), Math.sin(place.roll)];
  const px = place.offX + place.mouthSide * turn[0] - place.mouthUp * turn[1], py = place.offY + place.mouthSide * turn[1] + place.mouthUp * turn[0];
  const dx = px * near - place.offX, dy = py * near - place.offY;
  const side = limit(dx * turn[0] + dy * turn[1] - (x * cos + z * sin)), up = limit(dy * turn[0] - dx * turn[1] - (y - MIDDLE));
  return [side * cos, up, side * sin];
}

const KEEP = 0.7; // seconds without a detection until the person counts as gone
const STEP = 0.07; // the shape only changes by at least this much
const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

// Calms the detection: small trembling is filtered, large movements are followed
// quickly. The result is the same object as from poseToPlace, without gaps.
export function createTracker() {
  let now = null, missing = 0;
  const calm = { widthScale: null, headScale: null };
  const reset = () => { now = null; calm.widthScale = calm.headScale = null; };
  return {
    reset,
    update(dt, place) {
      if (!place) {
        missing += dt;
        if (missing > KEEP) reset();
        return now;
      }
      missing = 0;
      if (!now) {
        calm.widthScale = place.widthScale ?? 1;
        calm.headScale = place.headScale ?? 1;
        now = { ...place, ...calm };
        return now;
      }
      // how far it moved, in metres on the person: near 0 is trembling
      const far = Math.hypot(place.x - now.x, place.y - now.y) / now.ppm;
      const follow = speed => 1 - Math.exp(-dt * speed);
      const move = follow(3 + Math.min(1, Math.max(0, far - 0.012) / 0.02) * 60);
      const next = { ...now };
      next.x += (place.x - now.x) * move;
      next.y += (place.y - now.y) * move;
      next.ppm += (place.ppm - now.ppm) * follow(5);
      next.roll += turnTo(now.roll, place.roll) * follow(14);
      next.yaw = turnTo(0, now.yaw + turnTo(now.yaw, place.yaw) * follow(5));
      for (const k of ['mouthSide', 'mouthUp']) if (place[k] !== null) next[k] = now[k] === null ? place[k] : now[k] + (place[k] - now[k]) * follow(8);
      for (const k of ['widthScale', 'headScale']) {
        if (place[k] !== null) calm[k] += (place[k] - calm[k]) * follow(1.5);
        if (Math.abs(calm[k] - now[k]) > STEP) next[k] = calm[k];
      }
      now = next;
      return now;
    },
  };
}
