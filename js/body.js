// The body as seen on screen and in the headset: figure, organs, labels, food.
// It is placed and stretched by a Fit and knows nothing about where that comes from.
import * as THREE from 'three';
import { warpPoint, bendStart, MODEL } from './fit.js';
import { layoutLabels, labelCentre } from './labels.js';
import { foodAt, grainLook, createDrift } from './food.js';
import { createBloodView } from './blood-view.js';
import { smoothDirections } from './smooth.js';
import { partsFor } from './content.js';

const COLORS = {
  zaehne: '#fffaf0', zahnfleisch: '#e8868f', zunge: '#ff8fa3', speicheldruesen: '#ffd166', speiseroehre: '#ff9f5a', magen: '#ff6f91',
  leber: '#c4664e', gallenblase: '#5fbf60', bauchspeicheldruese: '#f2d14b', zwoelffingerdarm: '#ffab6b',
  duenndarm: '#ffc48c', blinddarm: '#a56fd0', dickdarm: '#c98bdb', enddarm: '#9d7be0',
};
// Colour of the inner wall, for organs that can be opened.
const INNER = {
  speiseroehre: '#ffc9b0', magen: '#e0567a', zwoelffingerdarm: '#ffb59a', duenndarm: '#ff9f97',
  blinddarm: '#e6b3d6', dickdarm: '#f3b8cf', enddarm: '#dca6d8',
};
// Meshes that open together with the part of a step, if they are parts of their own.
const ALONG = { duenndarm: ['zwoelffingerdarm'], dickdarm: ['blinddarm'], enddarm: ['after'] };
// Where the label line ends, for parts whose middle is not on the part itself (model metres).
const POINTS = { dickdarm: [-0.1, 1.05, 0.035], enddarm: [0.004, 0.862, -0.02], magenschleimhaut: [0.075, 1.16, 0.045] };
const PALE = 0.12, COVERING = 0.2, WAITING = 0.3;
const LABEL_HEIGHT = 0.052, LABEL_GAP = 1.27, LABEL_SIDE = 0.36, NEAR_SIDE = 0.28;
const HEAD_FROM = bendStart([0, 0.2, 0]); // moving the head changes nothing below, model metres
const GRAINS = 28, SPARKS = 40, DRIFT = 5; // DRIFT: seconds a nutrient takes to leave the bowel

const ease = (from, to, dt, speed = 7) => from + (to - from) * (1 - Math.exp(-dt * speed));

function labelTexture(text) {
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d');
  const font = '600 60px system-ui, sans-serif';
  c.font = font;
  canvas.width = Math.ceil(c.measureText(text).width) + 72;
  canvas.height = 96;
  c.font = font;
  c.fillStyle = '#fff';
  c.beginPath();
  c.roundRect(3, 3, canvas.width - 6, 90, 45);
  c.fill();
  c.fillStyle = '#1b2440';
  c.textBaseline = 'middle';
  c.fillText(text, 36, 51);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { texture, aspect: canvas.width / canvas.height };
}

// Organ surface that can glow, turn transparent, move in waves (digestion) and
// be cut open: whatever faces the direction uCut disappears. The inner wall is
// a second mesh with the same shape, which shares the uniforms.
function organMaterial(color, side = THREE.FrontSide, outer = null) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: outer ? 0.4 : 0.55, transparent: true, side });
  if (outer) { m.defines.INNER = ''; m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -1; }
  const u = m.userData.uniforms = outer?.userData.uniforms
    ?? { uWave: { value: 0 }, uTime: { value: 0 }, uOpen: { value: 0 }, uCut: { value: new THREE.Vector3(0, 0, 1) } };
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = 'attribute vec3 facing; uniform float uWave; uniform float uTime; varying vec3 vFacing; varying vec3 vPlace;\n'
      + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vFacing = facing; vPlace = position;
        transformed += objectNormal * uWave * sin(position.y * 90.0 + position.x * 40.0 + uTime * 3.0);`);
    shader.fragmentShader = 'uniform float uOpen; uniform vec3 uCut; varying vec3 vFacing; varying vec3 vPlace;\n'
      + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float front = dot(normalize(vFacing), uCut), edge = mix(1.02, 0.3, uOpen);
        if (uOpen > 0.0 && front > edge) discard;
        #ifdef INNER
          float folds = sin(vPlace.y * 420.0 + sin(vPlace.x * 160.0) * 2.0 + sin(vPlace.z * 130.0) * 2.0);
          diffuseColor.rgb *= 0.9 + 0.12 * folds;
        #else
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.9, 0.86), step(0.001, uOpen) * smoothstep(edge - 0.16, edge - 0.1, front));
        #endif`);
  };
  return m;
}

// look 'glas': a light glass figure. look 'fenster': only a soft dark window in
// the trunk and head of a real person, so the organs seem to be inside.
export function figureMaterial(look) {
  const glass = look === 'glas';
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uFull: { value: glass ? 1 : 0 } },
    vertexShader: `attribute float inside; attribute float between; attribute float head; varying float vFar; varying float vInside; varying float vRim; varying vec3 vN; varying vec3 vV;
      void main() { vInside = inside; vRim = 1.0 - 0.8 * between; vec4 p = modelViewMatrix * vec4(position, 1.0);
        vec2 eye = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xz; vFar = head * dot(normalize(position.xz + vec2(0.0, 0.03)), normalize(eye)); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }`,
    fragmentShader: glass
      ? `varying float vFar; varying float vRim; varying vec3 vN; varying vec3 vV; void main() { if (vFar < -0.22) discard; // the far ear does not shine through
          float f = 1.0 - (1.0 - abs(dot(normalize(vN), normalize(vV)))) * vRim;
          gl_FragColor = vec4(mix(vec3(0.75, 0.9, 1.0), vec3(0.42, 0.6, 0.85), f), mix(0.6, 0.16, f)); }`
      : `uniform float uFull; varying float vInside; varying float vRim; varying vec3 vN; varying vec3 vV; void main() { float f = abs(dot(normalize(vN), normalize(vV)));
          float window = vInside * smoothstep(0.1, 0.75, f) * 0.62;
          float outline = (1.0 - f) * (1.0 - f) * 0.7 * vRim * uFull;
          gl_FragColor = vec4(mix(vec3(0.05, 0.07, 0.16), vec3(0.5, 0.85, 1.0), clamp(outline / (window + outline + 0.001), 0.0, 1.0)), max(window, outline)); }`,
  });
}

// near: labels closer to the body, because buttons stand beside them.
// calm: the device asks for less motion, so nothing pulses or ripples.
// clearFace: no dark window over the eyes and forehead of a real person.
export function createBodyView({ organs, figure, path, theme, level, look, calm = false, near = false, clearFace = false }) {
  const parts = partsFor(theme, level);
  const group = new THREE.Group();
  const disposables = [];
  const keep = x => { disposables.push(x); return x; };

  const figureSource = figure.getObjectByName('figur').geometry;

  // --- meshes, each remembering its unstretched shape ---
  const shapes = []; // { geometry, base }
  const shape = source => {
    const geometry = keep(source.clone());
    if (geometry.index && geometry.attributes.normal && source !== figureSource) {
      const facing = smoothDirections(geometry.attributes.normal.array, geometry.index.array, 8);
      geometry.setAttribute('facing', new THREE.BufferAttribute(facing, 3));
    }
    const points = geometry.attributes.position.array.slice(), upper = [];
    for (let i = 0; i < points.length; i += 3) if (points[i + 1] > HEAD_FROM) upper.push(i);
    shapes.push({ geometry, base: points, upper }); // upper: what moves with the head
    return geometry;
  };
  const figureGeometry = shape(figureSource);
  const base = shapes[0].base;
  const inside = new Float32Array(base.length / 3).map((_, i) => {
    const x = Math.abs(base[i * 3]), y = base[i * 3 + 1];
    return (clearFace ? 1 - 0.95 * THREE.MathUtils.smoothstep(y, 1.5, 1.6) : 1) * THREE.MathUtils.smoothstep(y, 0.72, 0.95) * (1 - (y > 1.5 ? THREE.MathUtils.smoothstep(x, 0.064, 0.076) : THREE.MathUtils.smoothstep(x, 0.11, 0.19))); // without the ears
  });
  figureGeometry.setAttribute('inside', new THREE.BufferAttribute(inside, 1));
  // Between the legs many edges meet, which would light up as a bright patch.
  const between = new Float32Array(base.length / 3).map((_, i) => {
    const x = Math.abs(base[i * 3]), y = base[i * 3 + 1];
    return THREE.MathUtils.smoothstep(y, 0.5, 0.72) * (1 - THREE.MathUtils.smoothstep(y, 0.82, 0.9)) * (1 - THREE.MathUtils.smoothstep(x, 0.02, 0.07));
  });
  figureGeometry.setAttribute('between', new THREE.BufferAttribute(between, 1));
  figureGeometry.setAttribute('head', new THREE.BufferAttribute(new Float32Array(base.length / 3).map((_, i) => (base[i * 3 + 1] > 1.57 && base[i * 3 + 1] < 1.66 ? 1 : 0)), 1));
  const figureMesh = new THREE.Mesh(figureGeometry, keep(figureMaterial(look)));
  figureMesh.renderOrder = 0;
  group.add(figureMesh);

  const meshes = new Map(); // part id -> [mesh]
  for (const p of parts) {
    meshes.set(p.id, p.meshes.map(name => {
      const mesh = new THREE.Mesh(shape(organs.getObjectByName(name).geometry), keep(organMaterial(COLORS[name], name === 'speiseroehre' ? THREE.DoubleSide : THREE.FrontSide)));
      mesh.userData = { part: p.id, name };
      group.add(mesh);
      if (INNER[name]) {
        const inner = new THREE.Mesh(mesh.geometry, keep(organMaterial(INNER[name], THREE.BackSide, mesh.material)));
        inner.visible = false;
        mesh.add(inner); // moves and grows with the organ
        mesh.userData.inner = inner;
      }
      return mesh;
    }));
  }
  const organ = name => [...meshes.values()].flat().find(m => m.userData.name === name);

  // Two parts are not in the source model: the stomach lining (an inner shell)
  // and the exit of the bowel (a ring).
  let lining = null, ring = null;
  if (meshes.has('magenschleimhaut')) {
    lining = new THREE.Mesh(shape(organ('magen').geometry), keep(new THREE.MeshStandardMaterial({ color: '#d93d63', roughness: 0.35, side: THREE.DoubleSide, transparent: true })));
    lining.userData = { part: 'magenschleimhaut', inset: 0.004 };
    lining.visible = false;
    group.add(lining);
    meshes.get('magenschleimhaut').push(lining);
  }
  if (meshes.has('after')) {
    ring = new THREE.Mesh(keep(new THREE.TorusGeometry(0.011, 0.005, 10, 24).rotateX(Math.PI / 2)), keep(organMaterial('#6f55c4')));
    ring.geometry.setAttribute('facing', ring.geometry.attributes.normal.clone());
    ring.userData = { part: 'after' };
    group.add(ring);
    meshes.get('after').push(ring);
  }
  const pickable = [...meshes.values()].flat();

  // --- food ---
  const grain = keep(new THREE.IcosahedronGeometry(0.0075, 1));
  const makeDots = (count, opacity) => {
    const m = new THREE.InstancedMesh(grain, keep(new THREE.MeshBasicMaterial({ transparent: true, opacity, depthTest: false })), count);
    m.renderOrder = 5;
    m.frustumCulled = false;
    m.visible = false;
    group.add(m);
    return m;
  };
  const food = makeDots(GRAINS, 0.95), sparks = makeDots(SPARKS, 0.85);
  const blood = createBloodView({ path, grain, onPerson: look === 'fenster' });
  group.add(...blood.objects);
  let spread = 0; // how far the nutrients have come through the body, 0 to 1
  const drift = createDrift(SPARKS, DRIFT);
  const jitter = Array.from({ length: SPARKS }, (_, i) => new THREE.Vector3(Math.sin(i * 12.9), Math.sin(i * 78.2 + 1), Math.sin(i * 37.7 + 2)).normalize());

  // --- labels ---
  const labels = new Map();
  const plane = keep(new THREE.PlaneGeometry(1, 1));
  for (const p of parts) {
    const { texture, aspect } = labelTexture(p.name);
    keep(texture);
    const mesh = new THREE.Mesh(plane, keep(new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthTest: false, toneMapped: false })));
    mesh.userData = { part: p.id, label: true };
    mesh.renderOrder = 9;
    group.add(mesh);
    labels.set(p.id, { mesh, aspect, anchor: new THREE.Vector3(), target: new THREE.Vector3() });
  }
  const lineGeometry = keep(new THREE.BufferGeometry());
  lineGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(parts.length * 6), 3));
  const lines = new THREE.LineSegments(lineGeometry, keep(new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthTest: false })));
  lines.renderOrder = 8;
  lines.frustumCulled = false;
  group.add(lines);

  // --- state ---
  let fit = null, warpedPath = path, selected = null, opened = null, meal = null, step = null, stepTime = 0, time = 0;
  let zoomState = { id: null, scale: 1, group: new Set(), pale: new Set() };
  let scale = 1, scaledGroup = new Set(), covering = new Set(), nextCheck = 0, layoutAngle = null, layoutKey = '';
  const centres = new Map(), points = new Map();
  const pivot = new THREE.Vector3(), pivotGoal = new THREE.Vector3(); // what stays in place while zooming
  const everything = new Set(parts.map(p => p.id));
  const v = new THREE.Vector3(), w = new THREE.Vector3(), matrix = new THREE.Matrix4(), color = new THREE.Color();
  const ray = new THREE.Raycaster();
  let shapeKey = '', headKey = '';
  let turnCut = false; // choose the side of the opening again
  const cut = new THREE.Vector3(0, 0, 1);

  let mirrored = false;
  let labelLimit = Infinity, labelHeight = LABEL_HEIGHT;
  const GROW = near ? 1.12 : 1.25; // the label of the selected part
  const labelSide = () => (near ? NEAR_SIDE : LABEL_SIDE) * Math.max(0.7, fit?.widthScale ?? 1);

  // Only the head has moved: this happens all the time with a camera, so leave
  // the rest as it is. The surfaces hardly turn and keep their directions.
  function moveHead() {
    for (const { geometry, base: source, upper } of shapes) {
      if (!upper.length) continue;
      const out = geometry.attributes.position.array;
      for (const i of upper) {
        const p = warpPoint(fit, [source[i], source[i + 1], source[i + 2]]);
        out[i] = p[0]; out[i + 1] = p[1]; out[i + 2] = p[2];
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.computeBoundingSphere();
      geometry.computeBoundingBox();
    }
    blood.stretch(p => warpPoint(fit, p));
    findPlaces();
  }

  function stretch() {
    for (const { geometry, base: source } of shapes) {
      const out = geometry.attributes.position.array;
      for (let i = 0; i < source.length; i += 3) {
        const p = warpPoint(fit, [source[i], source[i + 1], source[i + 2]]);
        out[i] = p[0]; out[i + 1] = p[1]; out[i + 2] = p[2];
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.computeVertexNormals();
    }
    if (lining) { // move the shell a little inwards
      const { position, normal } = lining.geometry.attributes;
      for (let i = 0; i < position.array.length; i++) position.array[i] -= normal.array[i] * lining.userData.inset;
    }
    if (ring) {
      const end = organ('enddarm').geometry.attributes.position;
      let low = 0;
      for (let i = 1; i < end.count; i++) if (end.getY(i) < end.getY(low)) low = i;
      ring.geometry.computeBoundingBox();
      ring.userData.home = new THREE.Vector3(end.getX(low), end.getY(low) + 0.004, end.getZ(low));
    }
    for (const { geometry } of shapes) { geometry.computeBoundingSphere(); geometry.computeBoundingBox(); }
    blood.stretch(p => warpPoint(fit, p));
    findPlaces();
  }

  // The way of the food, the middles of the parts and the ends of the label lines.
  function findPlaces() {
    warpedPath = { marks: path.marks, points: path.points.map(p => warpPoint(fit, p)) };
    for (const p of parts) {
      const box = new THREE.Box3();
      for (const m of meshes.get(p.id)) if (m === ring) box.expandByPoint(ring.userData.home); else box.union(m.geometry.boundingBox);
      centres.set(p.id, box.getCenter(new THREE.Vector3()));
    }
    for (const p of parts) points.set(p.id, POINTS[p.id] ? new THREE.Vector3(...warpPoint(fit, POINTS[p.id])) : centres.get(p.id));
    layoutKey = '';
  }

  const isWorking = id => !!step && (step.part[level] === id || (ALONG[step.part[level]] ?? []).includes(id));
  const isOpen = id => id === opened || (isWorking(id) && hollow.has(id));
  const hollow = new Set(parts.filter(p => p.hollow).map(p => p.id));
  const onTheWay = new Set(['mund', 'zaehne', 'zunge', ...hollow]);

  const opacityOf = id => {
    if (zoomState.pale.has(id)) return PALE;
    if (covering.has(id)) return COVERING;
    if (id === opened) return 1;
    if (id === 'magen' && selected === 'magenschleimhaut') return COVERING;
    if (step) return isWorking(id) ? (isOpen(id) ? 1 : 0.55) : onTheWay.has(id) ? WAITING : 0.08;
    return 1;
  };

  // Parts between the viewer and the selected part turn transparent.
  function findCovering(eye) {
    covering = new Set();
    if (!selected) return;
    const target = group.localToWorld(v.copy(points.get(selected)));
    ray.set(eye, w.copy(target).sub(eye).normalize());
    ray.far = eye.distanceTo(target);
    for (const hit of ray.intersectObjects(pickable.filter(m => m.visible), false)) {
      if (hit.object.userData.part !== selected) covering.add(hit.object.userData.part);
    }
    ray.far = Infinity;
  }

  // The last step names the exit too, because its text does.
  const isExit = id => step?.id === 'ausscheiden' && id === 'after';

  function placeLabels(eye) {
    const right = new THREE.Vector3(eye.z, 0, -eye.x).normalize(); // viewer's right in body space
    const shown = parts.filter(p => (zoomState.scale > 1 ? zoomState.group.has(p.id) : true) && (!step || step.part[level] === p.id || isExit(p.id)));
    const angle = Math.atan2(eye.x, eye.z);
    const key = shown.map(p => p.id).join() + zoomState.scale.toFixed(1);
    if (key !== layoutKey || layoutAngle === null || Math.abs(Math.atan2(Math.sin(angle - layoutAngle), Math.cos(angle - layoutAngle))) > 0.4) {
      layoutKey = key;
      layoutAngle = angle;
      const placed = layoutLabels(shown.map(p => ({ id: p.id, x: points.get(p.id).dot(right), y: anchorOf(p.id, v, zoomState.scale).y })), labelHeight * LABEL_GAP);
      for (const l of labels.values()) l.mesh.visible = false;
      for (const q of placed) {
        const l = labels.get(q.id);
        l.mesh.visible = true;
        l.side = q.side;
        l.y = q.y;
      }
    }
    const array = lineGeometry.attributes.position.array;
    let n = 0;
    const extra = zoomState.scale > 1 ? 0.12 * (scale - 1) / 3 : 0;
    for (const [id, l] of labels) {
      if (!l.mesh.visible) continue;
      const width = labelHeight * l.aspect, on = id === selected;
      const grow = on ? GROW : 1;
      l.target.copy(right).multiplyScalar(l.side * labelCentre(labelSide() + extra, width * grow, labelLimit));
      l.target.y = step && zoomState.scale > 1 ? pivot.y - (isExit(id) ? labelHeight * LABEL_GAP : 0) : l.y;
      l.mesh.position.copy(l.target);
      l.mesh.scale.set(width * grow * (mirrored ? -1 : 1), labelHeight * grow, 1);
      l.mesh.lookAt(group.localToWorld(w.copy(eye)));
      l.mesh.material.color.set(on ? '#ffe46b' : '#ffffff');
      l.mesh.material.opacity = selected && !on ? 0.6 : 1;
      anchorOf(id, v, scale);
      w.copy(l.target).addScaledVector(right, (-l.side * width * grow) / 2);
      array.set([v.x, v.y, v.z, w.x, w.y, w.z], n);
      n += 6;
    }
    lineGeometry.setDrawRange(0, n / 3);
    lineGeometry.attributes.position.needsUpdate = true;
  }

  // Where a part's centre is right now, including the zoom.
  // On an enlarged journey the label points at the food instead.
  function anchorOf(id, out, s) {
    if (step && zoomState.scale > 1 && !isExit(id)) return out.copy(pivotGoal).sub(pivot).multiplyScalar(s).add(pivot);
    out.copy(points.get(id));
    if (scaledGroup.has(id)) out.sub(pivot).multiplyScalar(s).add(pivot);
    return out;
  }

  function moveFood(told, toldTime) {
    // An organ that was opened by hand also shows what happens in it, again and again.
    const step = told ?? theme.steps.find(s => s.part[level] === opened || (ALONG[s.part[level]] ?? []).includes(opened));
    const stepTime = told ? toldTime : (time * 0.1) % 1;
    food.visible = !!step;
    sparks.visible = !!step && ['duenndarm', 'dickdarm'].includes(step.id);
    if (!step) return;
    const grow = scaledGroup.size ? scale : 1;
    const place = (size, i, mesh) => {
      if (grow !== 1) v.sub(pivot).multiplyScalar(grow).add(pivot);
      matrix.makeScale(...Array(3).fill(size * grow)).setPosition(v);
      mesh.setMatrixAt(i, matrix);
    };
    const chew = step.id === 'kauen', roomy = chew || step.id === 'magen';
    for (let i = 0; i < GRAINS; i++) {
      const p = foodAt(warpedPath, step.from, step.to, stepTime * 1.12 - i * 0.0045);
      v.set(...p);
      const { size, color: look } = grainLook(step.id, stepTime, i, GRAINS, meal);
      const loose = chew ? 0.006 + 0.008 * stepTime : step.id === 'magen' ? 0.022 : 0.005;
      v.addScaledVector(jitter[i], loose * (roomy ? Math.sin(time * 3 + i * 2) : 1));
      place(size * Math.min(1, fit.headScale + 0.1), i, food);
      food.setColorAt(i, color.set(look));
    }
    food.instanceMatrix.needsUpdate = true;
    food.instanceColor.needsUpdate = true;
    if (!sparks.visible) return;
    // Nutrients (green) or water (blue) leave through the bowel wall.
    color.set(step.id === 'duenndarm' ? '#7dff8a' : '#6fc8ff');
    drift(Math.min(1, stepTime * 1.12), time).forEach((d, i) => {
      v.set(...foodAt(warpedPath, step.from, step.to, d?.at ?? 0)).addScaledVector(jitter[i], 0.008 + (d?.life ?? 0) * 0.03);
      place(0.5 * (d?.size ?? 0), i, sparks);
      sparks.setColorAt(i, color);
    });
    sparks.instanceMatrix.needsUpdate = true;
    sparks.instanceColor.needsUpdate = true;
  }

  // Nutrients go from the small bowel into the blood and spread through the body.
  // They fade while the rest is in the large bowel. Without the journey they
  // show while the small bowel is open.
  function moveNutrients(dt) {
    const small = 'duenndarm', looking = !step && (opened === small || ALONG[small].includes(opened));
    if (step?.id === small) spread = Math.min(1, stepTime / 0.8);
    else if (looking) spread = Math.min(1, spread + dt / 9);
    const goal = step?.id === small || looking ? 1 : step?.id === 'dickdarm' && stepTime < 0.45 ? 0.8 : 0;
    blood.update({ dt, time, spread, goal, pivot, scale: scaledGroup.has(small) ? scale : 1 });
  }

  return {
    group,
    setFit(next) {
      fit = next;
      group.position.set(...fit.position);
      group.rotation.set(0, fit.yaw, 0);
      const key = [fit.height, fit.shoulderY, fit.hipY, fit.widthScale, fit.headScale].map(x => x.toFixed(4)).join();
      const head = (fit.headShift ?? [0, 0, 0]).map(x => Math.round(x / 0.003)).join(); // steps of 3 mm
      if (key !== shapeKey) { shapeKey = key; headKey = head; stretch(); } else if (head !== headKey) { headKey = head; moveHead(); }
    },
    // How far the widest label goes sideways from the middle of the body.
    get labelReach() { return labelSide() + Math.max(...[...labels.values()].map(l => l.aspect)) * labelHeight * GROW; },
    // Half of the width that can be seen, so that labels are not cut off.
    setLabelLimit(limit) { labelLimit = limit; },
    // The whole picture is shown mirrored: turn the writing round, so it can be read.
    setMirror(on) { mirrored = on; },
    // Smallest height of a label in metres, so that it stays readable on small screens.
    setLabelSize(least) { const next = Math.max(LABEL_HEIGHT, least); if (Math.abs(next - labelHeight) > 0.001) { labelHeight = next; layoutKey = ''; } },
    // Height and size of what is enlarged right now.
    get focus() { return { y: pivot.y, scale }; },
    select(id) {
      if (id === selected) return;
      selected = id;
      nextCheck = 0;
    },
    setZoom(state) {
      zoomState = state;
      if (state.scale > 1) {
        // On the journey the whole inside grows around the food, so nothing jumps from organ to organ.
        scaledGroup = step ? everything : state.group;
        if (!step) pivotGoal.copy(centres.get(state.id));
      }
    },
    setStep(next) { step = next; stepTime = 0; if (next) turnCut = true; },
    // Cut a hollow part open towards the viewer, or close it (null).
    setOpen(id) { if (id !== opened) { opened = id; turnCut = !!id; if (id && !step) spread = 0; } },
    // What was eaten: gives the pieces their colours.
    setFood(id) { meal = id; },
    // Where food goes in, in room coordinates.
    mouth: out => group.localToWorld(out.set(...warpedPath.points[0])),
    // Show the body's outline while fitting it to a person.
    setOutline(on) { if (look === 'fenster') figureMesh.material.uniforms.uFull.value = on ? 1 : 0; },
    pick(raycaster) {
      const boards = [...labels.values()].map(l => l.mesh).filter(m => m.visible);
      const label = raycaster.intersectObjects(boards, false)[0];
      if (label) return { id: label.object.userData.part, distance: label.distance };
      const hits = raycaster.intersectObjects(pickable.filter(m => m.visible && m !== lining), false);
      const hit = hits.find(h => opacityOf(h.object.userData.part) > PALE) ?? hits[0];
      return hit ? { id: hit.object.userData.part, distance: hit.distance } : null;
    },
    update(dt, camera, progress = 0) {
      if (!fit) return;
      time += dt;
      stepTime = progress;
      group.updateMatrixWorld();
      const eyeWorld = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
      const eye = group.worldToLocal(eyeWorld.clone());
      if (time >= nextCheck) { nextCheck = time + 0.5; findCovering(eyeWorld); }
      if (turnCut) { turnCut = false; cut.set(eye.x, 0, eye.z).normalize(); }
      if (step) pivotGoal.set(...foodAt(warpedPath, step.from, step.to, stepTime * 1.12));
      if (scale < 1.01) pivot.copy(pivotGoal); else pivot.lerp(pivotGoal, 1 - Math.exp(-dt * (step ? 0.9 : 7)));
      scale = ease(scale, zoomState.scale, dt);
      if (Math.abs(scale - 1) < 0.002 && zoomState.scale === 1) { scale = 1; scaledGroup = new Set(); }
      if (lining) lining.visible = selected === 'magenschleimhaut';
      for (const [id, list] of meshes) {
        const goal = opacityOf(id), working = isWorking(id);
        for (const m of list) {
          const s = scaledGroup.has(id) ? scale : 1;
          m.scale.setScalar(s);
          m.position.copy(m === ring ? ring.userData.home : w.set(0, 0, 0));
          if (s !== 1) m.position.sub(pivot).multiplyScalar(s).add(pivot);
          const mat = m.material;
          mat.opacity = ease(mat.opacity, goal, dt);
          m.renderOrder = goal > 0.5 ? 1 : 2; // see-through parts are drawn over the solid ones
          mat.emissive.set(id === selected ? mat.color : '#000000');
          mat.emissiveIntensity = id === selected ? 0.28 + (calm ? 0.06 : 0.12 * Math.sin(time * 4)) : 0;
          const u = mat.userData.uniforms, inner = m.userData.inner;
          if (u) {
            u.uWave.value = ease(u.uWave.value, working && !calm ? (id === 'magen' ? 0.006 : 0.0018) : 0, dt);
            u.uTime.value = time;
          }
          if (inner) {
            const open = isOpen(id);
            if (open && !inner.visible) u.uCut.value.copy(cut);
            u.uOpen.value = ease(u.uOpen.value, open ? 1 : 0, dt, 4);
            if (!open && u.uOpen.value < 0.01) u.uOpen.value = 0;
            inner.visible = u.uOpen.value > 0;
            inner.material.opacity = mat.opacity;
            inner.renderOrder = m.renderOrder + 0.5;
          }
        }
      }
      moveFood(step, stepTime);
      moveNutrients(dt);
      placeLabels(eye);
    },
    dispose() {
      group.removeFromParent();
      for (const d of disposables) d.dispose();
      blood.dispose();
      food.dispose();
      sparks.dispose();
    },
    top: MODEL.top,
  };
}
