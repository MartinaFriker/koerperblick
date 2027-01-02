// Food to grab in the headset: it floats in front of the viewer, is taken with
// controller or hand and carried (or aimed) to the person's mouth. Holding the
// button works, and so does one press to take it and another near the face.
import * as THREE from 'three';
import { createFood } from '../food-models.js';
import { reachesMouth } from '../food.js';

const HOLD = 0.28; // metres in front of the hand, so the hand stays away from the face
const SIZE = 1.5; // a little larger than real, easier to see and hit

// Pulsing arrow beside the mouth, pointing at it; green once letting go is enough.
function createArrow(calm) {
  const arrow = new THREE.Group(), tip = new THREE.Group();
  const shape = grow => { // points to the left, its tip at 0
    const s = new THREE.Shape(), g = grow;
    s.moveTo(-g * 1.8, 0); s.lineTo(0.1 + g, 0.085 + g * 2); s.lineTo(0.1 + g, 0.035 + g); s.lineTo(0.24 + g, 0.035 + g);
    s.lineTo(0.24 + g, -0.035 - g); s.lineTo(0.1 + g, -0.035 - g); s.lineTo(0.1 + g, -0.085 - g * 2);
    return new THREE.ShapeGeometry(s);
  };
  const parts = [[0.012, '#14263a'], [0, '#ffd54d']].map(([grow, color], i) => {
    const m = new THREE.Mesh(shape(grow), new THREE.MeshBasicMaterial({ color, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide }));
    m.renderOrder = 26 + i;
    tip.add(m);
    return m;
  });
  tip.rotation.z = 0.5; // comes from above, where no label or button is
  arrow.add(tip);
  arrow.visible = false;
  return {
    arrow,
    update(time, near, mouth, eye) {
      const beat = calm ? 0.5 : 0.5 + 0.5 * Math.sin(time * 6);
      parts[1].material.color.set(near ? '#4cd471' : '#ffd54d');
      parts.forEach(m => { m.position.x = 0.05 + beat * 0.06; });
      tip.scale.setScalar((near ? 1.2 : 1) * (0.95 + beat * 0.15));
      arrow.position.copy(mouth);
      if (eye) arrow.lookAt(eye);
    },
    dispose() { for (const m of parts) { m.geometry.dispose(); m.material.dispose(); } },
  };
}

// onTake(): a food was picked up. onEat(id): it is in the mouth.
// onNear(holder): the food in this hand has just come near enough to the mouth.
export function createMeal({ scene, ids, onTake, onEat, onNear, calm = false }) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  const items = ids.map(id => {
    const model = createFood(id);
    model.scale.setScalar(SIZE);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
    model.add(ball); // larger than the food, to make grabbing easy
    group.add(model);
    return { id, model, ball, home: new THREE.Vector3(), goal: null, holder: null, eaten: false };
  });
  const mouth = new THREE.Vector3(), v = new THREE.Vector3();
  let time = 0;
  const pointer = createArrow(calm);
  group.add(pointer.arrow);
  const held = holder => items.find(i => i.holder === holder);
  const near = item => reachesMouth({ origin: item.holder.raycaster.ray.origin.toArray(), direction: item.holder.raycaster.ray.direction.toArray() }, item.model.position.toArray(), mouth.toArray());
  let hint = null;
  const send = item => { item.holder = null; item.eaten = true; item.goal = mouth; };

  return {
    // Put the food on offer. at: middle, right: unit vector to the viewer's right.
    show(at, right, mouthPosition) {
      mouth.copy(mouthPosition);
      items.forEach((item, i) => {
        item.home.copy(at).addScaledVector(right, (i - (items.length - 1) / 2) * 0.22);
        item.model.position.copy(item.home);
        item.model.scale.setScalar(SIZE);
        item.model.visible = true;
        item.goal = item.holder = null;
        item.eaten = false;
      });
      group.visible = true;
    },
    // Food in the hand: 'near' (letting go gives it) or 'far'; otherwise null.
    get hint() { return hint; },
    // How far the beam goes while food is held, so that one sees where it aims.
    reach: holder => holder.raycaster.ray.origin.distanceTo(mouth),
    hide() { group.visible = false; hint = null; for (const i of items) { i.holder = null; i.goal = null; i.eaten = false; } },
    get visible() { return group.visible; },
    pick(raycaster) {
      if (!group.visible) return null;
      const hit = raycaster.intersectObjects(items.filter(i => !i.holder && !i.eaten).map(i => i.ball), false)[0];
      return hit ? { item: items.find(i => i.ball === hit.object), distance: hit.distance } : null;
    },
    holds: holder => !!held(holder),
    // Returns whether something was taken.
    grab(holder) {
      if (items.some(i => i.eaten)) return false;
      const carried = held(holder);
      if (carried) { carried.start = null; return true; } // second press: letting go decides
      const item = this.pick(holder.raycaster)?.item;
      if (!item) return false;
      item.holder = holder;
      item.goal = null;
      item.start = holder.raycaster.ray.clone();
      onTake();
      return true;
    },
    // lost: the hand or controller is gone.
    release(holder, ray, lost = false) {
      const item = held(holder);
      if (!item) return;
      // Pressed and let go on the spot: the food stays in the hand.
      const { start } = item, now = holder.raycaster.ray;
      if (!lost && start && start.direction.angleTo(now.direction) < 0.1 && start.origin.distanceTo(now.origin) < 0.1) return;
      item.holder = null;
      if (!lost && reachesMouth(ray, item.model.position.toArray(), mouth.toArray())) send(item); else item.goal = item.home;
    },
    // Chosen on the board: it flies to the mouth on its own.
    feed(id) { if (!items.some(i => i.eaten)) send(items.find(i => i.id === id)); },
    update(dt, eye) {
      if (!group.visible) return;
      time += dt;
      for (const item of items) {
        const { model } = item;
        if (item.holder) {
          const { origin, direction } = item.holder.raycaster.ray;
          model.position.lerp(v.copy(origin).addScaledVector(direction, HOLD), 1 - Math.exp(-dt * 18));
          if (model.position.distanceTo(mouth) < 0.22) send(item);
        } else if (item.goal) {
          model.position.lerp(item.goal, 1 - Math.exp(-dt * 6));
          if (item.eaten) model.scale.setScalar(SIZE * Math.min(1, 0.25 + model.position.distanceTo(mouth)));
          if (model.position.distanceTo(item.goal) < 0.03) {
            item.goal = null;
            if (item.eaten) { this.hide(); onEat(item.id); return; }
          }
        } else {
          model.position.y = item.home.y + Math.sin(time * 1.6 + item.home.x * 9) * 0.008;
        }
        model.rotation.y += dt * (item.holder ? 0 : 0.5);
      }
      const inHand = items.filter(i => i.holder), ready = inHand.find(near);
      const next = ready ? 'near' : inHand.length ? 'far' : null;
      if (next === 'near' && hint !== 'near') onNear?.(ready.holder);
      hint = next;
      pointer.arrow.visible = !!hint;
      if (hint) pointer.update(time, hint === 'near', mouth, eye);
    },
    dispose() {
      group.removeFromParent();
      pointer.dispose();
      for (const i of items) i.model.userData.free();
    },
  };
}
