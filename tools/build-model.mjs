// Builds assets/verdauung.glb and assets/verdauung-path.json from the
// BodyParts3D meshes in tools/source (see README, "3D model").
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';

const SOURCE = new URL('source/', import.meta.url);
const ASSETS = new URL('../assets/', import.meta.url);
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

// Small bowel pieces in anatomical order (the file numbers are shuffled).
const BOWEL = [2606, 2617, 2622, 2623, 2625, 2624, ...range(2626, 2628), ...range(2607, 2611), 2613, 2612,
  ...range(2614, 2616), ...range(2618, 2621), 2574, 2585, 2596, ...range(2600, 2605), ...range(2575, 2584),
  ...range(2586, 2595), 2597, 2598];

// part id -> source files and the most triangles it may keep
const PARTS = {
  zaehne: [range(1254, 1281), 16000],
  zunge: [[2761], 2000],
  speicheldruesen: [range(2765, 2768), 2000],
  speiseroehre: [[2563, 2770], 4000],
  magen: [[2564], 4000],
  leber: [[2816, ...range(2818, 2824)], 9000],
  gallenblase: [[2817], 2400],
  bauchspeicheldruese: [[1895], 5000],
  zwoelffingerdarm: [[2573], 2400],
  duenndarm: [BOWEL, 16000],
  blinddarm: [[2599, 2565], 2000],
  dickdarm: [[2566, 2567, 2572, 2568, 2569, 2570], 26000],
  enddarm: [[2571], 2400],
};

// Source: millimetres, Z up, front is -Y. App: metres, Y up, front is +Z, floor at 0,
// z = 0 is the middle of the body (the source has it behind the back).
const FLOOR = 78, DEPTH = 0.09;
const toApp = ([x, y, z]) => [x / 1000, (z + FLOOR) / 1000, -y / 1000 - DEPTH];

const sub = (a, b) => a.map((v, k) => v - b[k]);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mean = ps => [0, 1, 2].map(k => ps.reduce((s, p) => s + p[k], 0) / ps.length);

// Read one file as welded { points, tris }.
function readObj(id) {
  const raw = [], tris = [];
  for (const line of readFileSync(new URL(`FJ${id}.obj`, SOURCE), 'latin1').split('\n')) {
    if (line.startsWith('v ')) raw.push(toApp(line.trim().split(/\s+/).slice(1, 4).map(Number)));
    else if (line.startsWith('f ')) {
      const f = line.trim().split(/\s+/).slice(1).map(s => parseInt(s, 10) - 1);
      for (let i = 2; i < f.length; i++) tris.push([f[0], f[i - 1], f[i]]);
    }
  }
  const points = [], index = new Map();
  const map = raw.map(p => {
    const key = p.map(v => Math.round(v * 1e5)).join();
    if (!index.has(key)) { index.set(key, points.length); points.push(p); }
    return index.get(key);
  });
  return { points, tris: tris.map(t => t.map(i => map[i])).filter(([a, b, c]) => a !== b && b !== c && a !== c) };
}

function merge(meshes) {
  const points = [], tris = [];
  for (const m of meshes) {
    const base = points.length;
    points.push(...m.points);
    for (const t of m.tris) tris.push(t.map(i => i + base));
  }
  return { points, tris };
}

// A short tube that closes the gap between throat and gullet.
function tube(from, to, radius, sides = 14) {
  const points = [], tris = [];
  for (const c of [from, to]) for (let i = 0; i < sides; i++) {
    const a = (i / sides) * 2 * Math.PI;
    points.push([c[0] + Math.cos(a) * radius, c[1], c[2] + Math.sin(a) * radius]);
  }
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    tris.push([i, i + sides, j], [j, i + sides, j + sides]);
  }
  return { points, tris };
}

function simplify({ points, tris }, maxTriangles) {
  const positions = new Float32Array(points.flat());
  const indices = new Uint32Array(tris.flat());
  const target = Math.min(indices.length, maxTriangles * 3);
  const [kept] = MeshoptSimplifier.simplify(indices, positions, 3, target, 0.01);
  // Drop unused vertices and compute smooth normals.
  const used = new Map(), out = [], idx = new Uint32Array(kept.length);
  kept.forEach((v, i) => {
    if (!used.has(v)) { used.set(v, out.length); out.push(points[v]); }
    idx[i] = used.get(v);
  });
  const normals = out.map(() => [0, 0, 0]);
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]];
    const u = sub(out[b], out[a]), v = sub(out[c], out[a]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const k of [a, b, c]) for (let d = 0; d < 3; d++) normals[k][d] += n[d];
  }
  return {
    positions: new Float32Array(out.flat()),
    normals: new Float32Array(normals.flatMap(n => { const l = Math.hypot(...n) || 1; return n.map(v => v / l); })),
    indices: idx,
  };
}

function writeGlb(meshes, url, credit) {
  const gltf = {
    asset: { version: '2.0', generator: 'koerperblick build-model', copyright: credit ??
      'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International (simplified, merged, converted)' },
    scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [],
  };
  const chunks = [];
  let length = 0;
  const add = (array, target, accessor) => {
    gltf.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: array.byteLength, target });
    chunks.push(Buffer.from(array.buffer, array.byteOffset, array.byteLength));
    length += array.byteLength;
    gltf.accessors.push({ bufferView: gltf.bufferViews.length - 1, ...accessor });
    return gltf.accessors.length - 1;
  };
  for (const [name, m] of Object.entries(meshes)) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    m.positions.forEach((v, i) => { min[i % 3] = Math.min(min[i % 3], v); max[i % 3] = Math.max(max[i % 3], v); });
    const count = m.positions.length / 3;
    const POSITION = add(m.positions, 34962, { componentType: 5126, count, type: 'VEC3', min, max });
    const NORMAL = add(m.normals, 34962, { componentType: 5126, count, type: 'VEC3' });
    const indices = add(m.indices, 34963, { componentType: 5125, count: m.indices.length, type: 'SCALAR' });
    gltf.meshes.push({ name, primitives: [{ attributes: { POSITION, NORMAL }, indices }] });
    gltf.nodes.push({ name, mesh: gltf.meshes.length - 1 });
    gltf.scenes[0].nodes.push(gltf.nodes.length - 1);
  }
  gltf.buffers.push({ byteLength: length });
  let json = Buffer.from(JSON.stringify(gltf));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(20), binHead = Buffer.alloc(8);
  head.write('glTF', 0, 'latin1'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + length, 8);
  head.writeUInt32LE(json.length, 12); head.write('JSON', 16, 'latin1');
  binHead.writeUInt32LE(length, 0); binHead.write('BIN\0', 4, 'latin1');
  writeFileSync(url, Buffer.concat([head, json, binHead, ...chunks]));
}

// Centre line of a bent tube: walk over the surface from the end nearest to
// `entry` and average the points at equal walking distance.
function centreLine(mesh, entry, exit, step = 0.008) {
  const { points, tris } = mesh;
  const near = points.map(() => []);
  for (const [a, b, c] of tris) for (const [p, q] of [[a, b], [b, c], [c, a]]) { near[p].push(q); near[q].push(p); }
  const byEntry = points.map((p, i) => [dist(p, entry), i]).sort((a, b) => a[0] - b[0]);
  const cost = new Float64Array(points.length).fill(Infinity);
  const queue = [];
  for (const [d, i] of byEntry) if (d <= byEntry[0][0] + 0.012) { cost[i] = 0; queue.push(i); }
  while (queue.length) {
    let best = 0;
    for (let i = 1; i < queue.length; i++) if (cost[queue[i]] < cost[queue[best]]) best = i;
    const v = queue.splice(best, 1)[0];
    for (const w of near[v]) {
      const c = cost[v] + dist(points[v], points[w]);
      if (c < cost[w] - 1e-9) { if (cost[w] === Infinity || !queue.includes(w)) queue.push(w); cost[w] = c; }
    }
  }
  // Stop where the tube reaches its exit.
  const end = points.reduce((b, p, i) => (cost[i] < Infinity && dist(p, exit) < dist(points[b], exit) ? i : b), byEntry[0][1]);
  const slices = [];
  points.forEach((p, i) => { if (cost[i] <= cost[end] + step) (slices[Math.floor(cost[i] / step)] ??= []).push(p); });
  return slices.filter(s => s?.length >= 3).map(mean);
}

// The point where two pieces meet: middle of the vertices closest to each other.
function joint(a, b) {
  const pairs = a.points.map(p => [Math.min(...b.points.map(q => dist(p, q))), p]).sort((x, y) => x[0] - y[0]);
  return mean(pairs.slice(0, Math.max(6, pairs.filter(([d]) => d < 0.002).length)).map(([, p]) => p));
}

function smooth(points, rounds) {
  for (let r = 0; r < rounds; r++) {
    points = points.map((p, i) => (i === 0 || i === points.length - 1 ? p
      : p.map((v, k) => (points[i - 1][k] + 2 * v + points[i + 1][k]) / 4)));
  }
  return points;
}

function resample(points, step) {
  const out = [points[0]];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], l = dist(a, b);
    let t = step - carry;
    for (; t <= l; t += step) out.push(a.map((v, k) => v + ((b[k] - v) * t) / l));
    carry = l - (t - step);
  }
  if (dist(out.at(-1), points.at(-1)) > 1e-6) out.push(points.at(-1));
  return out;
}

const STOMACH = [[0.035, 1.205, 0.025], [0.062, 1.195, 0.035], [0.072, 1.175, 0.045], [0.055, 1.155, 0.06], [0.025, 1.145, 0.07], [0, 1.148, 0.065]];

function foodPath(mesh) {
  const chain = [2563, 2564, 2573, ...BOWEL, 2599, 2566, 2572, 2567, 2571];
  const throat = mean(mesh(2770).points);
  const exit = mesh(2571).points.reduce((b, p) => (p[1] < b[1] ? p : b));
  const joints = [throat];
  for (let i = 1; i < chain.length; i++) joints.push(joint(mesh(chain[i - 1]), mesh(chain[i])));
  joints.push(exit);
  // The stomach is a bag, not a tube, and also touches the far end of the
  // duodenum: use its real exit (right end) and a hand-made way through it.
  const right = Math.min(...mesh(2564).points.map(p => p[0]));
  joints[2] = mean(mesh(2564).points.filter(p => p[0] < right + 0.006));
  const sections = { mund: [[0, 1.55, 0.076], [0, 1.552, 0.06], [0, 1.545, 0.038], throat] };
  const startsAt = { 2563: 'mund', 2564: 'magen', 2573: 'duenndarm', 2599: 'dickdarm', 2571: 'enddarm' };
  let current = 'mund';
  chain.forEach((id, i) => {
    current = startsAt[id] ?? current;
    const line = id === 2564 ? resample([joints[1], ...STOMACH, joints[2]], 0.01) : centreLine(mesh(id), joints[i], joints[i + 1]);
    (sections[current] ??= []).push(...line);
  });
  sections.enddarm.push([exit[0], exit[1] - 0.004, exit[2]]);
  const points = [], marks = {};
  let last = null;
  for (const [name, line] of Object.entries(sections)) {
    const part = resample(smooth(last ? [last, ...line] : line, 3), 0.01);
    marks[name] = Math.max(0, points.length - 1);
    points.push(...(last ? part.slice(1) : part));
    last = points.at(-1);
  }
  marks.ende = points.length - 1;
  return { points: points.map(p => p.map(v => Math.round(v * 1e4) / 1e4)), marks };
}

// --- the neutral figure -------------------------------------------------------------
// Own design from soft basic shapes: no face, no sexual features. Described as
// a distance function (negative inside) and turned into one smooth surface.
const TRUNK = [ // height, half width, half depth, middle in depth
  [0.79, 0.15, 0.1, -0.005], [0.88, 0.165, 0.112, -0.005], [1.0, 0.156, 0.113, 0.012], [1.12, 0.154, 0.116, 0.015],
  [1.24, 0.165, 0.12, 0.008], [1.36, 0.172, 0.108, -0.005], [1.43, 0.13, 0.08, -0.018], [1.47, 0.065, 0.06, -0.018], [1.54, 0.055, 0.055, -0.008]];

function figure([x, y, z]) {
  x = Math.abs(x);
  const ellipsoid = (c, r) => {
    const k = Math.hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]);
    return (k - 1) * Math.min(...r);
  };
  const limb = (a, b, ra, rb) => {
    const ab = sub(b, a), ap = sub([x, y, z], a);
    const t = Math.min(1, Math.max(0, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2)));
    return dist([x, y, z], a.map((v, k) => v + ab[k] * t)) - (ra + (rb - ra) * t);
  };
  const join = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - (h * h * k) / 4; };
  const yy = Math.min(TRUNK.at(-1)[0], Math.max(TRUNK[0][0], y));
  const i = Math.max(1, TRUNK.findIndex(s => s[0] >= yy));
  let t = (yy - TRUNK[i - 1][0]) / (TRUNK[i][0] - TRUNK[i - 1][0]);
  t = t * t * (3 - 2 * t);
  const [, a, b, c] = TRUNK[i].map((v, k) => TRUNK[i - 1][k] + (v - TRUNK[i - 1][k]) * t);
  const round = (Math.hypot(x / a, (z - c) / b) - 1) * Math.min(a, b);
  const trunk = Math.max(round, y - TRUNK.at(-1)[0], TRUNK[0][0] - y);
  const arm = join(join(limb([0.178, 1.385, -0.01], [0.232, 1.13, -0.01], 0.052, 0.04), limb([0.232, 1.13, -0.01], [0.272, 0.88, 0.02], 0.04, 0.028), 0.02),
    ellipsoid([0.284, 0.8, 0.03], [0.024, 0.075, 0.04]), 0.03);
  const leg = join(join(limb([0.088, 0.84, -0.005], [0.09, 0.48, 0], 0.08, 0.056), limb([0.09, 0.48, 0], [0.092, 0.09, -0.02], 0.056, 0.038), 0.03),
    ellipsoid([0.095, 0.04, 0.025], [0.044, 0.04, 0.115]), 0.04);
  let d = join(trunk, ellipsoid([0, 1.601, 0.005], [0.077, 0.118, 0.096]), 0.05);
  d = join(d, arm, 0.045);
  return join(d, leg, 0.05);
}

// Surface nets: one point per crossed cell, joined to squares.
function surface(f, min, max, step) {
  const n = min.map((v, k) => Math.ceil((max[k] - v) / step) + 1);
  const at = (i, j, k) => i + n[0] * (j + n[1] * k);
  const value = new Float32Array(n[0] * n[1] * n[2]);
  const pos = (i, j, k) => [min[0] + i * step, min[1] + j * step, min[2] + k * step];
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) value[at(i, j, k)] = f(pos(i, j, k));
  const points = [], tris = [], cell = new Map();
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(c => [c & 1, (c >> 1) & 1, c >> 2]);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const v = corners.map(([a, b, c]) => value[at(i + a, j + b, k + c)]);
    if (v.every(q => q < 0) || v.every(q => q >= 0)) continue;
    const cut = [];
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
      const b = a | bit;
      if (a === b || (v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      const pa = pos(i + corners[a][0], j + corners[a][1], k + corners[a][2]), pb = pos(i + corners[b][0], j + corners[b][1], k + corners[b][2]);
      cut.push(pa.map((q, d) => q + (pb[d] - q) * t));
    }
    cell.set(at(i, j, k), points.length);
    points.push(mean(cut));
  }
  const stride = [1, n[0], n[0] * n[1]];
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const here = at(i, j, k), inside = value[here] < 0;
    for (let d = 0; d < 3; d++) {
      if (inside === value[here + stride[d]] < 0) continue;
      const u = stride[(d + 1) % 3], w = stride[(d + 2) % 3];
      const q = [here - u - w, here - w, here, here - u].map(c => cell.get(c));
      if (!inside) q.reverse();
      tris.push([q[0], q[1], q[2]], [q[0], q[2], q[3]]);
    }
  }
  return { points, tris };
}

await MeshoptSimplifier.ready;
if (new Set(BOWEL).size !== 54) throw new Error('bowel pieces: ' + new Set(BOWEL).size);
const cache = new Map();
const mesh = id => cache.get(id) ?? cache.set(id, readObj(id)).get(id);
const out = {};
for (const [name, [ids, max]] of Object.entries(PARTS)) {
  const pieces = ids.map(mesh);
  if (name === 'speiseroehre') {
    const top = mesh(2563).points.filter(p => p[1] > 1.46), low = mesh(2770).points.filter(p => p[1] < 1.5);
    pieces.push(tube(mean(top), mean(low), 0.008));
  }
  out[name] = simplify(merge(pieces), max);
  console.log(name.padEnd(20), merge(pieces).tris.length, '->', out[name].indices.length / 3);
}
writeGlb(out, new URL('verdauung.glb', ASSETS));
const path = foodPath(mesh);
writeFileSync(new URL('verdauung-path.json', ASSETS), JSON.stringify(path) + '\n');
console.log('path', path.points.length, 'points', path.marks);
writeGlb({ figur: simplify(surface(figure, [-0.36, -0.03, -0.2], [0.36, 1.76, 0.2], 0.01), 14000) }, new URL('figur.glb', ASSETS), 'Körperblick');
