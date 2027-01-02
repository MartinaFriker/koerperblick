// Fitting the body model to a real person: pure maths, no DOM, no Three.js.
// A Fit says where a person stands and how the model is stretched to match.
// Anything that can produce a Fit (today: four aimed points) can drive the view.

// Landmarks of the model in metres.
export const MODEL = { hip: 0.878, shoulder: 1.438, chin: 1.503, mouth: 1.533, top: 1.719, shoulderWidth: 0.4 };
const HEAD = MODEL.top - MODEL.shoulder;
const HIP_RATIO = 0.611; // hip height as a share of the shoulder height

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const flatDist = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const isPoint = p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);

export function rayToFloor({ origin, direction }, floorY) {
  if (direction[1] >= -1e-3) return null;
  const t = (floorY - origin[1]) / direction[1];
  return t > 0 ? origin.map((o, i) => o + direction[i] * t) : null;
}

// Hit an upright plane through floorPoint that faces the viewer.
export function rayToPlane({ origin, direction }, floorPoint, viewer) {
  const n = [viewer[0] - floorPoint[0], 0, viewer[2] - floorPoint[2]];
  const speed = direction[0] * n[0] + direction[2] * n[2];
  if (speed > -1e-4) return null;
  const t = ((floorPoint[0] - origin[0]) * n[0] + (floorPoint[2] - origin[2]) * n[2]) / speed;
  return t > 0 ? origin.map((o, i) => o + direction[i] * t) : null;
}

// Null if the point is plausible, otherwise the key of the line that says what is wrong.
export function checkPoint(kind, point, { viewer, boden, kopf, schulter1 }) {
  if (kind === 'boden') {
    if (!isPoint(point)) return 'punkt-boden';
    const d = flatDist(point, viewer);
    return d < 0.5 ? 'punkt-nah' : d > 5 ? 'punkt-weit' : null;
  }
  if (!isPoint(point)) return 'punkt-daneben';
  const within = (v, low, high) => (v < low ? 'punkt-tief' : v > high ? 'punkt-hoch' : null);
  const aside = reach => (flatDist(point, boden) > reach ? 'punkt-daneben' : null);
  const height = point[1] - boden[1];
  if (kind === 'kopf') return within(height, 0.9, 2.1) ?? aside(0.4);
  const problem = within(height / (kopf[1] - boden[1]), 0.7, 0.9) ?? aside(0.5);
  if (problem || kind === 'schulter1') return problem;
  const width = flatDist(point, schulter1);
  if (width < 0.2) return 'punkt-gleich';
  return width > 0.6 ? 'punkt-daneben' : within(point[1] - schulter1[1], -0.12, 0.12);
}

// A rough figure while the points are still being aimed at, so that one sees what
// is meant: { position, yaw, height, width }, or null if there is nothing to show.
export function guessFit(kind, point, { viewer, boden, kopf, schulter1 }) {
  const p = isPoint(point) ? point : null;
  if (kind === 'boden' && (!p || checkPoint(kind, p, { viewer }))) return null;
  const feet = boden ?? p;
  const top = kopf ?? (kind === 'kopf' ? p : null);
  const height = top ? clamp(top[1] - feet[1], 0.9, 2.1) : 1.7;
  let width = height / MODEL.top, position = feet;
  if (p && kind === 'schulter1') width = clamp((2 * flatDist(p, feet)) / MODEL.shoulderWidth, width * 0.6, width * 1.4);
  if (kind === 'schulter2') {
    const half = flatDist(schulter1, feet);
    width = clamp((p ? flatDist(p, schulter1) : 2 * half) / MODEL.shoulderWidth, width * 0.6, width * 1.4);
    if (p) position = [(p[0] + schulter1[0]) / 2, feet[1], (p[2] + schulter1[2]) / 2];
  }
  return { position, yaw: Math.atan2(viewer[0] - feet[0], viewer[2] - feet[2]), height, width };
}

export function makeFit({ boden, kopf, schulter1, schulter2, viewer }) {
  const height = kopf[1] - boden[1];
  const shoulderY = (schulter1[1] + schulter2[1]) / 2 - boden[1];
  return {
    position: [(schulter1[0] + schulter2[0]) / 2, boden[1], (schulter1[2] + schulter2[2]) / 2],
    yaw: Math.atan2(viewer[0] - boden[0], viewer[2] - boden[2]),
    height,
    shoulderY,
    hipY: shoulderY * HIP_RATIO,
    widthScale: flatDist(schulter1, schulter2) / MODEL.shoulderWidth,
    headScale: (height - shoulderY) / HEAD,
  };
}

export function defaultFit(position, yaw, height = 1.7) {
  const s = height / MODEL.top;
  return { position, yaw, height, shoulderY: MODEL.shoulder * s, hipY: MODEL.hip * s, widthScale: s, headScale: s };
}

// dx/dz in metres (room directions), turn in radians, torso: longer (+) or shorter (-).
export function adjustFit(fit, { dx = 0, dz = 0, turn = 0, width = 0, torso = 0 }) {
  const [x, y, z] = fit.position;
  return {
    ...fit,
    position: [x + dx, y, z + dz],
    yaw: fit.yaw + turn,
    widthScale: clamp(fit.widthScale + width, 0.4, 1.6),
    hipY: clamp(fit.hipY - torso, fit.shoulderY * 0.5, fit.shoulderY * 0.7),
  };
}

const lerp = (v, a, b, c, d) => c + ((v - a) / (b - a)) * (d - c);

// From this height of the model on, a shift of the head bends the throat. A long
// way needs a long bend, so that nothing folds over. But it never reaches down
// to the liver and the stomach.
export const BEND_LOWEST = 1.265;
export const bendStart = shift => Math.max(BEND_LOWEST, 1.505 - Math.max(0.16, 2 * Math.abs(shift[1])));

// Model point -> point in the person's own space (feet at 0, facing +Z).
// fit.headShift [x, y, z], optional: moves the head, in metres.
export function warpPoint(fit, [x, y, z]) {
  let h;
  if (y <= MODEL.hip) h = lerp(y, 0, MODEL.hip, 0, fit.hipY);
  else if (y <= MODEL.shoulder) h = lerp(y, MODEL.hip, MODEL.shoulder, fit.hipY, fit.shoulderY);
  else h = fit.shoulderY + (y - MODEL.shoulder) * fit.headScale;
  const t = clamp((y - MODEL.shoulder) / (MODEL.chin - MODEL.shoulder), 0, 1);
  const s = fit.widthScale + (fit.headScale - fit.widthScale) * t * t * (3 - 2 * t);
  const shift = fit.headShift;
  if (!shift || y <= bendStart(shift)) return [x * s, h, z * s];
  const b = clamp((y - bendStart(shift)) / (1.505 - bendStart(shift)), 0, 1), k = b * b * (3 - 2 * b);
  return [x * s + k * shift[0], h + k * shift[1], z * s + k * shift[2]];
}

// Move a fit into another coordinate system (4x4 matrix, column-major, upright).
export function transformFit(fit, m) {
  const [x, y, z] = fit.position;
  return {
    ...fit,
    position: [0, 1, 2].map(i => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i]),
    yaw: fit.yaw + Math.atan2(m[8], m[10]),
  };
}
