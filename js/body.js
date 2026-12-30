// The body as seen on screen and in the headset: figure, organs, labels, food.
// It is placed and stretched by a Fit and knows nothing about where that comes from.
import * as THREE from 'three';
import { warpPoint, MODEL } from './fit.js';
import { layoutLabels, labelCentre } from './labels.js';
import { foodAt } from './food.js';
import { partsFor } from './content.js';

const COLORS = {
  zaehne: '#fffdf5', zunge: '#ff8fa3', speicheldruesen: '#ffd166', speiseroehre: '#ff9f5a', magen: '#ff6f91',
  leber: '#c4664e', gallenblase: '#5fbf60', bauchspeicheldruese: '#f2d14b', zwoelffingerdarm: '#ffab6b',
  duenndarm: '#ffc48c', blinddarm: '#a56fd0', dickdarm: '#c98bdb', enddarm: '#9d7be0',
};
const FOOD = { kauen: '#ff9d2e', schlucken: '#f0912a', magen: '#e0b04a', duenndarm: '#cfa545', dickdarm: '#a8743a', ausscheiden: '#7d5230' };
// Where the label line ends, for parts whose middle is not on the part itself (model metres).
const POINTS = { dickdarm: [-0.1, 1.05, 0.035], enddarm: [0.004, 0.862, -0.02], magenschleimhaut: [0.075, 1.16, 0.045] };
const PALE = 0.12, COVERING = 0.2, WORKING = 0.55;
const LABEL_HEIGHT = 0.052, LABEL_STEP = 0.066, LABEL_SIDE = 0.36;
const GRAINS = 16, SPARKS = 48;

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

// Organ surface that can glow, turn transparent and move in waves (digestion).
function organMaterial(color, side = THREE.FrontSide) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.55, transparent: true, side });
  m.userData.wave = { value: 0 };
  m.userData.time = { value: 0 };
  m.onBeforeCompile = shader => {
    shader.uniforms.uWave = m.userData.wave;
    shader.uniforms.uTime = m.userData.time;
    shader.vertexShader = 'uniform float uWave;\nuniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed += objectNormal * uWave * sin(position.y * 90.0 + position.x * 40.0 + uTime * 3.0);');
  };
  return m;
}

// look 'glas': a light glass figure. look 'fenster': only a soft dark window in
// the trunk and head of a real person, so the organs seem to be inside.
function figureMaterial(look) {
  const glass = look === 'glas';
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uFull: { value: glass ? 1 : 0 } },
    vertexShader: `attribute float inside; varying float vInside; varying vec3 vN; varying vec3 vV;
      void main() { vInside = inside; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }`,
    fragmentShader: glass
      ? `varying vec3 vN; varying vec3 vV; void main() { float f = abs(dot(normalize(vN), normalize(vV)));
          gl_FragColor = vec4(mix(vec3(0.75, 0.9, 1.0), vec3(0.42, 0.6, 0.85), f), mix(0.6, 0.16, f)); }`
      : `uniform float uFull; varying float vInside; varying vec3 vN; varying vec3 vV; void main() { float f = abs(dot(normalize(vN), normalize(vV)));
          float window = vInside * smoothstep(0.1, 0.75, f) * 0.62;
          float outline = (1.0 - f) * (1.0 - f) * 0.7 * uFull;
          gl_FragColor = vec4(mix(vec3(0.05, 0.07, 0.16), vec3(0.5, 0.85, 1.0), clamp(outline / (window + outline + 0.001), 0.0, 1.0)), max(window, outline)); }`,
  });
}

export function createBodyView({ organs, figure, path, theme, level, look }) {
  const parts = partsFor(theme, level);
  const group = new THREE.Group();
  const disposables = [];
  const keep = x => { disposables.push(x); return x; };

  // --- meshes, each remembering its unstretched shape ---
  const shapes = []; // { geometry, base }
  const shape = source => {
    const geometry = keep(source.clone());
    shapes.push({ geometry, base: geometry.attributes.position.array.slice() });
    return geometry;
  };
  const figureGeometry = shape(figure.getObjectByName('figur').geometry);
  const base = shapes[0].base;
  const inside = new Float32Array(base.length / 3).map((_, i) => {
    const x = Math.abs(base[i * 3]), y = base[i * 3 + 1];
    return THREE.MathUtils.smoothstep(y, 0.72, 0.95) * (1 - THREE.MathUtils.smoothstep(x, 0.11, 0.19));
  });
  figureGeometry.setAttribute('inside', new THREE.BufferAttribute(inside, 1));
  const figureMesh = new THREE.Mesh(figureGeometry, keep(figureMaterial(look)));
  figureMesh.renderOrder = 0;
  group.add(figureMesh);

  const meshes = new Map(); // part id -> [mesh]
  for (const p of parts) {
    meshes.set(p.id, p.meshes.map(name => {
      const mesh = new THREE.Mesh(shape(organs.getObjectByName(name).geometry), keep(organMaterial(COLORS[name], name === 'speiseroehre' ? THREE.DoubleSide : THREE.FrontSide)));
      mesh.userData = { part: p.id, name };
      group.add(mesh);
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
  let fit = null, warpedPath = path, selected = null, step = null, stepTime = 0, time = 0;
  let zoomState = { id: null, scale: 1, group: new Set(), pale: new Set() };
  let scale = 1, scaledGroup = new Set(), covering = new Set(), nextCheck = 0, layoutAngle = null, layoutKey = '';
  const centres = new Map(), points = new Map(), pivot = new THREE.Vector3();
  const v = new THREE.Vector3(), w = new THREE.Vector3(), matrix = new THREE.Matrix4(), color = new THREE.Color();
  const ray = new THREE.Raycaster();
  let shapeKey = '';

  let labelLimit = Infinity;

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
    warpedPath = { marks: path.marks, points: path.points.map(p => warpPoint(fit, p)) };
    for (const p of parts) {
      const box = new THREE.Box3();
      for (const m of meshes.get(p.id)) if (m === ring) box.expandByPoint(ring.userData.home); else box.union(m.geometry.boundingBox);
      centres.set(p.id, box.getCenter(new THREE.Vector3()));
    }
    for (const p of parts) points.set(p.id, POINTS[p.id] ? new THREE.Vector3(...warpPoint(fit, POINTS[p.id])) : centres.get(p.id));
    layoutKey = '';
  }

  const opacityOf = id => {
    if (zoomState.pale.has(id)) return PALE;
    if (covering.has(id)) return COVERING;
    if (id === 'magen' && selected === 'magenschleimhaut') return COVERING;
    if (step) return step.part[level] === id ? WORKING : 0.1;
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

  function placeLabels(eye) {
    const right = new THREE.Vector3(eye.z, 0, -eye.x).normalize(); // viewer's right in body space
    const shown = parts.filter(p => (zoomState.scale > 1 ? zoomState.group.has(p.id) : true) && !(step && step.part[level] !== p.id));
    const angle = Math.atan2(eye.x, eye.z);
    const key = shown.map(p => p.id).join() + zoomState.scale.toFixed(1);
    if (key !== layoutKey || layoutAngle === null || Math.abs(Math.atan2(Math.sin(angle - layoutAngle), Math.cos(angle - layoutAngle))) > 0.4) {
      layoutKey = key;
      layoutAngle = angle;
      const placed = layoutLabels(shown.map(p => ({ id: p.id, x: points.get(p.id).dot(right), y: anchorOf(p.id, v, zoomState.scale).y })), LABEL_STEP);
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
      const width = LABEL_HEIGHT * l.aspect, on = id === selected;
      const grow = on ? 1.25 : 1;
      l.target.copy(right).multiplyScalar(l.side * labelCentre(LABEL_SIDE * Math.max(0.7, fit.widthScale) + extra, width * grow, labelLimit));
      l.target.y = l.y;
      l.mesh.position.copy(l.target);
      l.mesh.scale.set(width * grow, LABEL_HEIGHT * grow, 1);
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
  function anchorOf(id, out, s) {
    out.copy(points.get(id));
    if (scaledGroup.has(id)) out.sub(pivot).multiplyScalar(s).add(pivot);
    return out;
  }

  function moveFood(dt) {
    food.visible = !!step;
    sparks.visible = !!step && ['duenndarm', 'dickdarm'].includes(step.id);
    if (!step) return;
    color.set(FOOD[step.id]);
    const chew = step.id === 'kauen';
    for (let i = 0; i < GRAINS; i++) {
      const p = foodAt(warpedPath, step.from, step.to, stepTime * 1.12 - i * 0.008);
      v.set(...p);
      const loose = chew ? 0.012 : step.id === 'magen' ? 0.02 : 0.005;
      v.addScaledVector(jitter[i], loose * (chew || step.id === 'magen' ? Math.sin(time * 3 + i * 2) : 1));
      const size = (chew ? 1.1 - stepTime * 0.5 : 0.8) * Math.min(1, fit.headScale + 0.1);
      matrix.makeScale(size, size, size).setPosition(v);
      food.setMatrixAt(i, matrix);
      food.setColorAt(i, color);
    }
    food.instanceMatrix.needsUpdate = true;
    food.instanceColor.needsUpdate = true;
    if (!sparks.visible) return;
    // Nutrients (green) or water (blue) leave through the bowel wall.
    color.set(step.id === 'duenndarm' ? '#7dff8a' : '#6fc8ff');
    for (let i = 0; i < SPARKS; i++) {
      const life = (time * 0.6 + i / SPARKS) % 1;
      const p = foodAt(warpedPath, step.from, step.to, Math.max(0, stepTime * 1.12 - (i % 12) * 0.012 - life * 0.05));
      v.set(...p).addScaledVector(jitter[i], 0.01 + life * 0.05);
      const size = 0.55 * (1 - life);
      matrix.makeScale(size, size, size).setPosition(v);
      sparks.setMatrixAt(i, matrix);
      sparks.setColorAt(i, color);
    }
    sparks.instanceMatrix.needsUpdate = true;
    sparks.instanceColor.needsUpdate = true;
  }

  return {
    group,
    setFit(next) {
      fit = next;
      group.position.set(...fit.position);
      group.rotation.set(0, fit.yaw, 0);
      const key = [fit.height, fit.shoulderY, fit.hipY, fit.widthScale, fit.headScale].map(x => x.toFixed(4)).join();
      if (key !== shapeKey) { shapeKey = key; stretch(); }
    },
    // Half of the width that can be seen, so that labels are not cut off.
    setLabelLimit(limit) { labelLimit = limit; },
    select(id) {
      if (id === selected) return;
      selected = id;
      nextCheck = 0;
    },
    setZoom(state) {
      zoomState = state;
      if (state.scale > 1) { scaledGroup = state.group; pivot.copy(centres.get(state.id)); }
    },
    setStep(next) { step = next; stepTime = 0; },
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
      scale = ease(scale, zoomState.scale, dt);
      if (Math.abs(scale - 1) < 0.002 && zoomState.scale === 1) { scale = 1; scaledGroup = new Set(); }
      if (lining) lining.visible = selected === 'magenschleimhaut';
      for (const [id, list] of meshes) {
        const goal = opacityOf(id), working = step?.part[level] === id;
        for (const m of list) {
          const s = scaledGroup.has(id) ? scale : 1;
          m.scale.setScalar(s);
          m.position.copy(m === ring ? ring.userData.home : w.set(0, 0, 0));
          if (s !== 1) m.position.sub(pivot).multiplyScalar(s).add(pivot);
          const mat = m.material;
          mat.opacity = ease(mat.opacity, goal, dt);
          m.renderOrder = goal > 0.5 ? 1 : 2; // see-through parts are drawn over the solid ones
          mat.emissive.set(id === selected ? mat.color : '#000000');
          mat.emissiveIntensity = id === selected ? 0.28 + 0.12 * Math.sin(time * 4) : 0;
          if (mat.userData.wave) {
            mat.userData.wave.value = ease(mat.userData.wave.value, working ? (id === 'magen' ? 0.006 : 0.0018) : 0, dt);
            mat.userData.time.value = time;
          }
        }
      }
      moveFood(dt);
      placeLabels(eye);
    },
    dispose() {
      group.removeFromParent();
      for (const d of disposables) d.dispose();
      food.dispose();
      sparks.dispose();
    },
    top: MODEL.top,
  };
}
