// Draws the blood lines and the nutrients that travel along them (two draw calls).
import * as THREE from 'three';
import { bloodMap, placeOn } from './blood.js';

const SIDES = 6, RADIUS = 0.0026, SPACING = 0.105, SPEED = 0.08; // metres, metres per second
const hash = i => { const x = Math.sin(i * 91.7) * 43758.5; return x - Math.floor(x); };

// onPerson: arms and legs of a real person are not where the model has them,
// so the lines fade out there.
export function createBloodView({ path, grain, onPerson }) {
  const { nodes, lines, gathers, leaves, start, end } = bloodMap(path);
  const places = nodes.map(n => new THREE.Vector3(...n.p));
  const show = n => (onPerson ? 1 - n.limb : 1);

  // --- vessels: one thin tube per line, all in one mesh ---
  const rings = lines.reduce((s, l) => s + l.length, 0);
  const geometry = new THREE.BufferGeometry();
  const position = new Float32Array(rings * SIDES * 3), extra = new Float32Array(rings * SIDES * 3), index = [];
  let at = 0;
  for (const line of lines) {
    line.forEach((n, i) => {
      for (let k = 0; k < SIDES; k++, at++) {
        extra.set([nodes[n].along, nodes[n].own, show(nodes[n])], at * 3);
        const next = at - k + ((k + 1) % SIDES);
        if (i < line.length - 1) index.push(at, next, at + SIDES, next, next + SIDES, at + SIDES);
      }
    });
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('extra', new THREE.BufferAttribute(extra, 3));
  geometry.setIndex(index);
  const uniforms = { uPivot: { value: new THREE.Vector3() }, uScale: { value: 1 }, uReach: { value: start }, uLevel: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms,
    vertexShader: `attribute vec3 extra; uniform vec3 uPivot; uniform float uScale; varying float vAlong; varying float vShow;
      void main() { vAlong = extra.x; vShow = extra.z;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(uPivot + (position - uPivot) * mix(1.0, uScale, extra.y), 1.0); }`,
    fragmentShader: `uniform float uReach; uniform float uLevel; varying float vAlong; varying float vShow;
      void main() { float a = 0.5 * uLevel * vShow * (1.0 - smoothstep(uReach - 0.06, uReach, vAlong));
        if (a < 0.004) discard; gl_FragColor = vec4(1.0, 0.36, 0.42, a); }`,
  });
  const vessels = new THREE.Mesh(geometry, material);
  vessels.renderOrder = 4;

  // --- nutrients ---
  const beads = leaves.flatMap(leaf => {
    const length = nodes[leaf.at(-1)].along - start;
    return Array.from({ length: Math.round(length / SPACING) }, (_, i) => ({ leaf, length, shift: i * SPACING }));
  });
  const dots = new THREE.InstancedMesh(grain, new THREE.MeshBasicMaterial({ color: '#7dff8a', transparent: true, depthTest: false }), beads.length);
  dots.renderOrder = 6;
  for (const m of [vessels, dots]) { m.frustumCulled = false; m.visible = false; }

  const v = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), side = new THREE.Vector3(), matrix = new THREE.Matrix4();
  let level = 0;

  return {
    objects: [vessels, dots],
    // warp: model point -> point in the person's space
    stretch(warp) {
      nodes.forEach((n, i) => places[i].set(...warp(n.p)));
      let o = 0;
      for (const line of lines) {
        line.forEach((n, i) => {
          v.copy(places[line[Math.min(line.length - 1, i + 1)]]).sub(places[line[Math.max(0, i - 1)]]).normalize();
          u.set(0, 0, 1);
          if (Math.abs(v.z) > 0.9) u.set(1, 0, 0);
          side.crossVectors(v, u).normalize();
          u.crossVectors(side, v);
          for (let k = 0; k < SIDES; k++, o += 3) {
            const angle = (k / SIDES) * Math.PI * 2;
            w.copy(places[n]).addScaledVector(side, Math.cos(angle) * RADIUS).addScaledVector(u, Math.sin(angle) * RADIUS).toArray(position, o);
          }
        });
      }
      geometry.attributes.position.needsUpdate = true;
    },
    // spread 0..1: how far the nutrients have come; goal 0..1: how visible it all is.
    update({ dt, time, spread, goal, pivot, scale }) {
      level += (goal - level) * (1 - Math.exp(-dt * 2.5));
      vessels.visible = dots.visible = level > 0.01;
      if (!vessels.visible) return;
      const reach = start + (end + 0.06 - start) * spread;
      uniforms.uPivot.value.copy(pivot);
      uniforms.uScale.value = scale;
      uniforms.uReach.value = reach;
      uniforms.uLevel.value = level;
      beads.forEach((b, i) => {
        const t = (time * SPEED + b.shift + hash(i) * 0.05) % b.length, along = start + t;
        const line = along < 0 ? gathers[(i * 4 + Math.floor((time * SPEED + b.shift) / b.length)) % gathers.length] : b.leaf;
        const p = placeOn(nodes, line, along), n = nodes[p.a], m = nodes[p.b];
        const mix = 1 + (scale - 1) * (n.own + (m.own - n.own) * p.f);
        v.copy(places[p.a]).lerp(places[p.b], p.f).sub(pivot).multiplyScalar(mix).add(pivot);
        // Hidden before the front, before its own line begins, and used up at the end.
        const there = along < reach && along >= nodes[line[0]].along;
        const size = there ? 0.58 * level * show(n) * Math.min(1, (b.length - t) / 0.08) * (1 + (mix - 1) * 0.6) : 0;
        dots.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(v));
      });
      dots.instanceMatrix.needsUpdate = true;
    },
    dispose() { geometry.dispose(); material.dispose(); dots.material.dispose(); dots.dispose(); },
  };
}
