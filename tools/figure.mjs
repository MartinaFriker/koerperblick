// The neutral figure. Own design from soft basic shapes: no face, no sexual
// features. Described as a distance function (negative inside), in model metres.
const TRUNK = [ // height, middle sideways, middle in depth, half width, half depth
  [0.772, 0, -0.008, 0.02, 0.02], [0.785, 0, -0.008, 0.07, 0.05], [0.81, 0, -0.008, 0.115, 0.08], [0.86, 0, -0.008, 0.146, 0.101], [0.93, 0, -0.003, 0.1525, 0.108], [1.02, 0, 0.01, 0.144, 0.109],
  [1.1, 0, 0.014, 0.141, 0.113], [1.2, 0, 0.01, 0.15, 0.118], [1.29, 0, 0.002, 0.157, 0.112], [1.36, 0, -0.007, 0.145, 0.095], [1.41, 0, -0.014, 0.1, 0.073],
  [1.45, 0, -0.014, 0.057, 0.057], [1.49, 0, -0.01, 0.0475, 0.0525], [1.54, 0, -0.005, 0.047, 0.053], [1.58, 0, -0.002, 0.047, 0.053]];
const ARM = [
  [0.88, 0.269, 0.019, 0.021, 0.021], [0.915, 0.263, 0.015, 0.0225, 0.021], [0.96, 0.254, 0.01, 0.027, 0.0265], [1.02, 0.243, 0.002, 0.034, 0.034],
  [1.07, 0.233, -0.005, 0.0365, 0.0375], [1.12, 0.223, -0.01, 0.0365, 0.0375], [1.18, 0.212, -0.012, 0.0385, 0.041], [1.25, 0.199, -0.012, 0.042, 0.047],
  [1.32, 0.186, -0.011, 0.045, 0.051], [1.36, 0.178, -0.011, 0.041, 0.047], [1.39, 0.17, -0.011, 0.026, 0.032], [1.402, 0.165, -0.011, 0.01, 0.012]];
const LEG = [
  [0.04, 0.096, -0.024, 0.029, 0.033], [0.09, 0.095, -0.024, 0.031, 0.037], [0.15, 0.094, -0.022, 0.0355, 0.042], [0.24, 0.093, -0.018, 0.047, 0.053], [0.33, 0.092, -0.014, 0.055, 0.061],
  [0.41, 0.091, -0.007, 0.0535, 0.058], [0.48, 0.09, 0.001, 0.0545, 0.0575], [0.55, 0.0885, 0.002, 0.06, 0.064], [0.64, 0.087, 0, 0.0685, 0.074], [0.73, 0.084, -0.003, 0.0745, 0.084], [0.8, 0.081, -0.006, 0.076, 0.09], [0.86, 0.077, -0.007, 0.07, 0.086], [0.91, 0.074, -0.006, 0.054, 0.068], [0.96, 0.074, -0.005, 0.02, 0.03]];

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

// A body part made of stacked ovals. The sizes between the rows follow a smooth
// curve without overshoot, so no row shows as a ring.
function column(rows) {
  const slope = rows.map((r, i) => r.map((v, k) => {
    if (i === 0 || i === rows.length - 1) return 0;
    const h0 = r[0] - rows[i - 1][0], h1 = rows[i + 1][0] - r[0], a = (v - rows[i - 1][k]) / h0, b = (rows[i + 1][k] - v) / h1;
    return a * b <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / a + (h1 + 2 * h0) / b);
  }));
  const low = rows[0][0], top = rows.at(-1)[0];
  return ([x, y, z]) => {
    const yy = Math.min(top, Math.max(low, y)), i = Math.max(1, rows.findIndex(r => r[0] >= yy));
    const r = rows[i - 1], s = rows[i], h = s[0] - r[0], t = (yy - r[0]) / h;
    const at = k => (1 + 2 * t) * (1 - t) ** 2 * r[k] + t * (1 - t) ** 2 * h * slope[i - 1][k] + t * t * (3 - 2 * t) * s[k] + t * t * (t - 1) * h * slope[i][k];
    const a = at(3), b = at(4);
    const side = (Math.hypot((x - at(1)) / a, (z - at(2)) / b) - 1) * Math.min(a, b), end = Math.max(y - top, low - y);
    return end > 0 ? Math.hypot(Math.max(side, 0), end) : side;
  };
}
const trunk = column(TRUNK), armAt = column(ARM), legAt = column(LEG);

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

// An ear: an egg-shaped shell, fixed at its front edge and its lobe. It leans
// back a little, stands off towards the back and has a shallow hollow.
const LEAN = 0.2, OFF = 0.5; // radians
function earAt(p) {
  const y = p[1] - 1.603, x = p[0] - 0.068 - 0.2 * y, z = p[2] + 0.002; // the lobe lies closer to the head
  const up = y * Math.cos(LEAN) - z * Math.sin(LEAN), back = -z * Math.cos(LEAN) - y * Math.sin(LEAN);
  const along = back * Math.cos(OFF) + x * Math.sin(OFF), out = x * Math.cos(OFF) - back * Math.sin(OFF);
  const wide = 0.0165 * (1 + 0.28 * Math.max(-1, Math.min(1, up / 0.03))); // narrower at the lobe
  const rim = (Math.hypot((along - 0.011) / wide, up / 0.03) - 1) * 0.0165;
  const shell = Math.hypot(Math.max(rim + 0.004, 0), out) - 0.004;
  const hollow = ellipsoid([along, up, out], [0.0095, 0.001, 0.006], [0.0085, 0.016, 0.0055]);
  return -join(-shell, hollow, 0.003);
}

// A head without a face: skull, cheeks and jaw, with only a hint of nose and ears.
function headAt(p) {
  let d = join(ellipsoid(p, [0, 1.63, -0.004], [0.0755, 0.089, 0.096]), ellipsoid(p, [0, 1.573, 0.032], [0.06, 0.073, 0.063]), 0.04);
  d = join(d, ellipsoid(p, [0, 1.531, 0.047], [0.045, 0.036, 0.054]), 0.035);
  d = join(d, limb(p, [0, 1.6, 0.09], [0, 1.571, 0.1], 0.006, 0.0095), 0.022);
  return join(d, earAt(p), 0.01);
}

function footAt(p) {
  let d = join(limb(p, [0.096, 0.034, -0.045], [0.103, 0.026, 0.075], 0.032, 0.026), limb(p, [0.095, 0.085, -0.02], [0.101, 0.035, 0.05], 0.03, 0.026), 0.03);
  d = join(d, ellipsoid(p, [0.105, 0.018, 0.098], [0.04, 0.017, 0.042]), 0.03);
  return Math.max(d, 0.002 - p[1]); // a flat sole
}

export function figureAt([x, y, z]) {
  const p = [Math.abs(x), y, z];
  const shoulder = ellipsoid(p, [0.17, 1.356, -0.011], [0.05, 0.053, 0.053]);
  let arm = join(armAt(p), shoulder, 0.02);
  if (y < 0.95 && p[0] > 0.17) arm = join(arm, handAt(p), 0.016);
  const leg = y < 0.2 ? join(legAt(p), footAt(p), 0.03) : legAt(p);
  const slope = limb(p, [0.025, 1.45, -0.024], [0.155, 1.385, -0.014], 0.022, 0.03); // from the neck to the shoulder
  let d = join(join(trunk(p), slope, 0.05), headAt(p), 0.014);
  d = join(d, ellipsoid(p, [0.058, 0.845, -0.06], [0.066, 0.08, 0.058]), 0.05); // seat
  d = join(d, arm, 0.035);
  return join(d, leg, 0.03);
}

// Gums: two soft arches around the necks of the teeth. Each arch is a list of
// [x, y, z, radius] from one side to the other, and flatter than it is deep.
export const GUM_FLAT = 1.5;
export const gumsAt = arches => ([x, y, z]) => arches.reduce((d, arch) => {
  const p = [x, y * GUM_FLAT, z];
  let one = Infinity;
  for (let i = 1; i < arch.length; i++) one = join(one, limb(p, arch[i - 1], arch[i], arch[i - 1][3], arch[i][3]), 0.002);
  return Math.min(d, one);
}, Infinity);
