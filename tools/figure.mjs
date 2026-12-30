// The neutral figure. Own design from soft basic shapes: no face, no sexual
// features. Described as a distance function (negative inside), in model metres.
const TRUNK = [ // height, half width, half depth, middle in depth
  [0.765, 0.085, 0.07, -0.005], [0.83, 0.146, 0.102, -0.005], [0.9, 0.158, 0.11, -0.005], [1.0, 0.15, 0.113, 0.012], [1.1, 0.143, 0.116, 0.015],
  [1.24, 0.157, 0.12, 0.008], [1.36, 0.165, 0.106, -0.005], [1.43, 0.1, 0.075, -0.016],
  [1.49, 0.051, 0.054, -0.01], [1.56, 0.05, 0.053, -0.004]];

const join = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - (h * h * k) / 4; };

function ellipsoid(p, c, r) {
  const k = Math.hypot((p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2]);
  return (k - 1) * Math.min(...r);
}

// A rounded stick from a to b with radius ra at a and rb at b.
function limb(p, a, b, ra, rb) {
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], u = p[0] - a[0], v = p[1] - a[1], w = p[2] - a[2];
  const t = Math.min(1, Math.max(0, (u * x + v * y + w * z) / (x * x + y * y + z * z)));
  return Math.hypot(u - x * t, v - y * t, w - z * t) - (ra + (rb - ra) * t);
}

function trunk([x, y, z]) {
  const top = TRUNK.at(-1)[0], low = TRUNK[0][0];
  const yy = Math.min(top, Math.max(low, y));
  const i = Math.max(1, TRUNK.findIndex(s => s[0] >= yy));
  let t = (yy - TRUNK[i - 1][0]) / (TRUNK[i][0] - TRUNK[i - 1][0]);
  t = t * t * (3 - 2 * t);
  const [, a, b, c] = TRUNK[i].map((v, k) => TRUNK[i - 1][k] + (v - TRUNK[i - 1][k]) * t);
  return Math.max((Math.hypot(x / a, (z - c) / b) - 1) * Math.min(a, b), y - top, low - y);
}

export const WRIST = [0.266, 0.898, 0.018];
const TURN = 0.75; // radians: how far the back of the hand is turned to the front
// Hand space: s towards the thumb, d down along the hand, n towards its back.
const hand = (s, d, n) => [
  WRIST[0] - s * Math.sin(TURN) + n * Math.cos(TURN) + d * 0.09, WRIST[1] - d, WRIST[2] + s * Math.cos(TURN) + n * Math.sin(TURN) + d * 0.08];
const FINGERS = [ // sideways at wrist, knuckle and tip; knuckle and tip downwards
  [0.012, 0.031, 0.041, 0.08, 0.147], [0.004, 0.0105, 0.0135, 0.084, 0.159], [-0.004, -0.0105, -0.0145, 0.081, 0.15], [-0.012, -0.03, -0.042, 0.073, 0.127],
].map(([s0, s1, s2, d1, d2]) => ({
  root: hand(s0, 0.005, 0), knuckle: hand(s1, d1, 0.002), middle: hand((s1 + s2) / 2, (d1 + d2) / 2, -0.001), tip: hand(s2, d2, -0.013),
}));
const THUMB = [hand(0.012, 0.015, -0.004), hand(0.044, 0.05, -0.012), hand(0.057, 0.08, -0.016), hand(0.06, 0.1, -0.02)];

function handAt(p) {
  let palm = Infinity, fingers = Infinity;
  for (const f of FINGERS) {
    palm = join(palm, limb(p, f.root, f.knuckle, 0.0145, 0.011), 0.016);
    fingers = Math.min(fingers, limb(p, f.knuckle, f.middle, 0.0088, 0.008), limb(p, f.middle, f.tip, 0.008, 0.0065));
  }
  const thumb = join(limb(p, THUMB[0], THUMB[1], 0.015, 0.0115), join(limb(p, THUMB[1], THUMB[2], 0.0105, 0.0095), limb(p, THUMB[2], THUMB[3], 0.0095, 0.0075), 0.004), 0.006);
  return join(join(palm, fingers, 0.006), thumb, 0.01);
}

export function figureAt([x, y, z]) {
  const p = [Math.abs(x), y, z];
  const elbow = [0.228, 1.135, -0.012], low = [0.24, 1.07, -0.004];
  let arm = join(limb(p, [0.17, 1.378, -0.01], elbow, 0.05, 0.036), limb(p, elbow, low, 0.036, 0.038), 0.02);
  arm = join(arm, limb(p, low, WRIST, 0.038, 0.022), 0.02);
  if (p[1] < 0.95 && p[0] > 0.17) arm = join(arm, handAt(p), 0.016);
  const knee = [0.09, 0.48, 0], calf = [0.091, 0.36, -0.012];
  let leg = join(limb(p, [0.084, 0.84, -0.005], knee, 0.078, 0.052), limb(p, knee, calf, 0.05, 0.053), 0.03);
  leg = join(leg, limb(p, calf, [0.092, 0.09, -0.02], 0.053, 0.034), 0.03);
  leg = join(leg, ellipsoid(p, [0.097, 0.036, 0.03], [0.043, 0.036, 0.115]), 0.045);
  // Skull and jaw, on a neck that belongs to the trunk.
  const head = join(ellipsoid(p, [0, 1.625, -0.004], [0.074, 0.094, 0.092]), ellipsoid(p, [0, 1.549, 0.036], [0.054, 0.057, 0.066]), 0.05);
  const slope = limb(p, [0.02, 1.447, -0.02], [0.165, 1.385, -0.012], 0.028, 0.041); // from the neck to the shoulder
  let d = join(join(trunk(p), slope, 0.04), head, 0.022);
  d = join(d, arm, 0.045);
  return join(d, leg, 0.05);
}
