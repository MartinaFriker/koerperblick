// Rays from both controllers or hands, with a visible beam and end point.
import * as THREE from 'three';

export function createPointers(renderer, scene, { onSelect, onGrab, onRelease }) {
  const beam = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]);
  const dot = new THREE.SphereGeometry(0.008, 12, 8);
  const pointers = [0, 1].map(i => {
    const object = renderer.xr.getController(i);
    const line = new THREE.Line(beam, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6 }));
    const end = new THREE.Mesh(dot, new THREE.MeshBasicMaterial({ color: '#ffd54d', depthTest: false }));
    end.renderOrder = 30;
    object.add(line, end);
    const p = { object, line, end, source: null, raycaster: new THREE.Raycaster() };
    object.addEventListener('connected', e => { p.source = e.data; });
    object.addEventListener('disconnected', () => { onRelease(p, true); p.source = null; p.pressed = false; });
    object.addEventListener('selectstart', () => { p.aim(); p.pressed = true; p.carrying = !!onGrab(p); });
    object.addEventListener('select', () => {
      p.source?.gamepad?.hapticActuators?.[0]?.pulse?.(0.3, 30);
      p.aim();
      if (!p.carrying) onSelect(p); // letting go of something is not a tap
    });
    // Comes after "select", also when the press was broken off.
    object.addEventListener('selectend', () => { p.aim(); onRelease(p); p.carrying = p.pressed = false; });
    p.aim = () => {
      object.updateWorldMatrix(true, false);
      p.raycaster.ray.origin.setFromMatrixPosition(object.matrixWorld);
      p.raycaster.ray.direction.set(0, 0, -1).transformDirection(object.matrixWorld);
      return { origin: p.raycaster.ray.origin.toArray(), direction: p.raycaster.ray.direction.toArray() };
    };
    // How fast the hand turns (radians per second, smoothed): tells which hand is in use.
    p.speed = 0;
    const last = new THREE.Vector3();
    p.measure = dt => {
      const { direction } = p.raycaster.ray;
      if (dt > 0) p.speed += (last.angleTo(direction) / dt - p.speed) * Math.min(1, dt * 5);
      last.copy(direction);
    };
    p.setLength = d => { line.scale.z = d; end.position.z = -d; };
    // Thumbstick [x, y], with a dead zone; [0, 0] for hands.
    p.stick = () => {
      const a = p.source?.gamepad?.axes ?? [];
      return [a[2] ?? 0, a[3] ?? 0].map(v => (Math.abs(v) > 0.2 ? v : 0));
    };
    scene.add(object);
    return p;
  });
  return { pointers, dispose() { beam.dispose(); dot.dispose(); for (const p of pointers) p.object.removeFromParent(); } };
}
