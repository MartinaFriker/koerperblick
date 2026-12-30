// Apple, bread and banana as small 3D models, about real size (metres).
import * as THREE from 'three';

const material = (color, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness });

function apple() {
  const profile = [];
  for (let i = 0; i <= 20; i++) {
    const a = (i / 20) * Math.PI;
    // Wider at the top, with a small hollow around the stem.
    const r = 0.037 * (1 - 0.12 * Math.cos(a));
    profile.push(new THREE.Vector2(Math.max(0.0001, Math.sin(a) * r), -Math.cos(a) * 0.034 - Math.max(0, i - 16) * 0.003));
  }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0025, 0.022, 6), material('#7a4a21'));
  stem.position.y = 0.033;
  stem.rotation.z = -0.25;
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 6), material('#4caf50'));
  leaf.scale.set(1.2, 0.18, 0.6);
  leaf.position.set(0.014, 0.041, 0);
  leaf.rotation.z = 0.4;
  return [new THREE.Mesh(new THREE.LatheGeometry(profile, 28), material('#e5484d', 0.35)), stem, leaf];
}

function bread() {
  const slice = scale => {
    const s = new THREE.Shape();
    const x = 0.043 * scale, top = 0.03 * scale, low = -0.042 * scale;
    s.moveTo(-x * 0.86, low);
    s.lineTo(x * 0.86, low);
    s.lineTo(x * 0.86, top * 0.3);
    s.bezierCurveTo(x * 1.35, top * 0.9, x * 0.8, top * 1.45, 0, top * 1.4);
    s.bezierCurveTo(-x * 0.8, top * 1.45, -x * 1.35, top * 0.9, -x * 0.86, top * 0.3);
    return s;
  };
  const crust = new THREE.Mesh(new THREE.ExtrudeGeometry(slice(1), { depth: 0.014, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2 }), material('#b9783a', 0.9));
  const crumb = new THREE.Mesh(new THREE.ExtrudeGeometry(slice(0.88), { depth: 0.02, bevelEnabled: false }), material('#f6d9a4', 1));
  crust.position.z = -0.007;
  crumb.position.z = -0.01;
  return [crust, crumb];
}

function banana() {
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.06, 0.03, 0), new THREE.Vector3(-0.01, -0.05, 0), new THREE.Vector3(0.065, 0.02, 0));
  const tube = new THREE.TubeGeometry(curve, 24, 0.016, 10);
  const p = tube.attributes.position, c = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { // thinner towards both ends
    const t = Math.floor(i / 11) / 24;
    curve.getPointAt(t, c);
    q.fromBufferAttribute(p, i).sub(c).multiplyScalar(0.3 + 0.7 * Math.sin(Math.PI * (0.06 + 0.88 * t)) ** 0.5).add(c);
    p.setXYZ(i, q.x, q.y, q.z);
  }
  tube.computeVertexNormals();
  const ends = [0, 1].map(t => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(t ? 0.009 : 0.0105, 10, 8), material('#6b4a1c'));
    m.position.copy(curve.getPointAt(t));
    return m;
  });
  return [new THREE.Mesh(tube, material('#ffd43b', 0.5)), ...ends];
}

const MODELS = { apfel: apple, brot: bread, banane: banana };

export function createFood(id) {
  const group = new THREE.Group();
  group.add(...MODELS[id]());
  group.userData.free = () => {
    group.removeFromParent();
    group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  };
  return group;
}
