// Fitting the body model to a real person: pure maths, no DOM, no Three.js.
// A Fit says where a person stands and how the model is stretched to match.
// Anything that can produce a Fit (today: four aimed points) can drive the view.

// Landmarks of the model in metres.
export const MODEL = { hip: 0.878, shoulder: 1.438, chin: 1.503, top: 1.719, shoulderWidth: 0.4 };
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

// Model point -> point in the person's own space (feet at 0, facing +Z).
export function warpPoint(fit, [x, y, z]) {
  let h;
  if (y <= MODEL.hip) h = lerp(y, 0, MODEL.hip, 0, fit.hipY);
  else if (y <= MODEL.shoulder) h = lerp(y, MODEL.hip, MODEL.shoulder, fit.hipY, fit.shoulderY);
  else h = fit.shoulderY + (y - MODEL.shoulder) * fit.headScale;
  const t = clamp((y - MODEL.shoulder) / (MODEL.chin - MODEL.shoulder), 0, 1);
  const s = fit.widthScale + (fit.headScale - fit.widthScale) * t * t * (3 - 2 * t);
  return [x * s, h, z * s];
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
