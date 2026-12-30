// The way of the nutrients: from the small bowel to the liver, on to the heart
// and from there to the whole body. Simplified, one direction only. Pure maths.
const MEET = [0.004, 1.062, 0.012];
export const LIVER = [-0.045, 1.185, 0.012];
export const HEART = [0.012, 1.3, 0.004];
const GATHERS = 9, STEP = 0.016;

const HEAD = side => [HEART, [0.012, 1.4, -0.006], [0.018 * side, 1.47, -0.008], [0.028 * side, 1.55, -0.012], [0.04 * side, 1.625, -0.006], [0.022 * side, 1.68, 0.008]];
const ARM = side => [HEART, [0.014, 1.375, -0.006], [0.085 * side, 1.395, -0.012], [0.168 * side, 1.375, -0.01], [0.2 * side, 1.26, -0.01],
  [0.228 * side, 1.135, -0.01], [0.248 * side, 1.01, 0.004], [0.267 * side, 0.898, 0.018], [0.272 * side, 0.825, 0.026]];
const LEG = side => [HEART, [0.02, 1.335, -0.02], [0.012, 1.25, -0.045], [0.004, 1.1, -0.045], [0.004, 0.99, -0.042], [0.05 * side, 0.91, -0.03],
  [0.085 * side, 0.8, -0.008], [0.088 * side, 0.64, 0], [0.09 * side, 0.48, -0.004], [0.091 * side, 0.3, -0.014], [0.092 * side, 0.1, -0.018], [0.095 * side, 0.032, 0.05]];
const CHEST = side => [HEART, [0.02 * side, 1.335, 0.02], [0.075 * side, 1.31, 0.045], [0.11 * side, 1.24, 0.045], [0.112 * side, 1.16, 0.045]];

const smoothstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// A soft curve through all given points, as many short pieces.
function curve(points) {
  const out = [points[0]];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [points[i - 1] ?? points[i], points[i], points[i + 1], points[i + 2] ?? points[i + 1]];
    const n = Math.max(1, Math.ceil(gap(b, c) / STEP));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      out.push(k === n ? c : b.map((v, j) => 0.5 * (2 * v + (c[j] - a[j]) * t + (2 * a[j] - 5 * v + 4 * c[j] - d[j]) * t * t + (3 * v - a[j] - 3 * c[j] + d[j]) * t ** 3)));
    }
  }
  return out;
}

// nodes: { p, along, own, limb }. along: metres from the meeting point; own: how
// much a node moves with the enlarged bowel; limb: 1 in arms and legs.
// lines: every line once, for drawing. gathers and leaves: node numbers from the
// bowel to the meeting point and from there to the ends.
export function bloodMap(path) {
  const nodes = [], lines = [];
  const add = (points, first, ownAt, limbAt) => {
    const line = first === null ? [] : [first];
    for (const p of first === null ? points : points.slice(1)) {
      const before = nodes[line.at(-1)];
      line.push(nodes.push({ p, along: before ? before.along + gap(before.p, p) : 0, own: ownAt(p), limb: limbAt(p) }) - 1);
    }
    lines.push(line);
    return line;
  };
  const none = () => 0;
  const trunk = add(curve([MEET, [-0.012, 1.12, 0.004], LIVER, [-0.03, 1.245, -0.004], HEART]), null, p => 1 - smoothstep(MEET[1], HEART[1], p[1]), none);

  const { duenndarm: from, dickdarm: to } = path.marks;
  const gathers = Array.from({ length: GATHERS }, (_, i) => {
    const start = path.points[Math.round(from + (to - from) * (0.06 + (0.88 * i) / (GATHERS - 1)))];
    const bend = MEET.map((v, k) => v + (start[k] - v) * 0.45 - (k === 2 ? 0.012 : 0));
    const points = curve([start, bend, MEET]);
    const line = add(points.slice(0, -1), null, () => 1, none);
    let along = 0;
    const all = [...line, trunk[0]];
    lines[lines.length - 1] = all;
    for (let k = line.length - 1; k >= 0; k--) nodes[line[k]].along = along -= gap(nodes[all[k]].p, nodes[all[k + 1]].p);
    return all;
  });

  const leaves = [];
  const arm = p => smoothstep(0.17, 0.215, Math.abs(p[0])), leg = p => 1 - smoothstep(0.62, 0.84, p[1]);
  for (const side of [1, -1]) {
    for (const [points, limb] of [[HEAD(side), none], [ARM(side), arm], [LEG(side), leg], [CHEST(side), none]]) {
      leaves.push([...trunk, ...add(curve(points), trunk.at(-1), none, limb).slice(1)]);
    }
  }
  const along = nodes.map(n => n.along);
  return { nodes, lines, gathers, leaves, start: Math.min(...along), end: Math.max(...along) };
}

// The two nodes around a distance on a line, and how far it is between them.
export function placeOn(nodes, line, along) {
  let i = 1;
  while (i < line.length - 1 && nodes[line[i]].along < along) i++;
  const a = line[i - 1], b = line[i];
  return { a, b, f: Math.min(1, Math.max(0, (along - nodes[a].along) / (nodes[b].along - nodes[a].along))) };
}
