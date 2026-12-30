// Food to grab in the headset: it floats in front of the viewer, is taken with
// controller or hand and carried (or aimed) to the person's mouth.
import * as THREE from 'three';
import { createFood } from '../food-models.js';
import { reachesMouth } from '../food.js';

const HOLD = 0.28; // metres in front of the hand, so the hand stays away from the face
const SIZE = 1.5; // a little larger than real, easier to see and hit

// onTake(): a food was picked up. onEat(id): it is in the mouth.
export function createMeal({ scene, ids, onTake, onEat }) {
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
  const held = holder => items.find(i => i.holder === holder);
  const send = item => { item.holder = null; item.eaten = true; item.goal = mouth; };

  return {
    // Put the food on offer. at: middle, right: unit vector to the viewer's right.
    show(at, right, mouthPosition) {
      mouth.copy(mouthPosition);
      items.forEach((item, i) => {
        item.home.copy(at).addScaledVector(right, (i - (items.length - 1) / 2) * 0.24);
        item.model.position.copy(item.home);
        item.model.scale.setScalar(SIZE);
        item.model.visible = true;
        item.goal = item.holder = null;
        item.eaten = false;
      });
      group.visible = true;
    },
    hide() { group.visible = false; for (const i of items) { i.holder = null; i.goal = null; i.eaten = false; } },
    get visible() { return group.visible; },
    pick(raycaster) {
      if (!group.visible) return null;
      const hit = raycaster.intersectObjects(items.filter(i => !i.holder && !i.eaten).map(i => i.ball), false)[0];
      return hit ? { item: items.find(i => i.ball === hit.object), distance: hit.distance } : null;
    },
    holds: holder => !!held(holder),
    // Returns whether something was taken.
    grab(holder) {
      if (items.some(i => i.eaten) || held(holder)) return false;
      const item = this.pick(holder.raycaster)?.item;
      if (!item) return false;
      item.holder = holder;
      item.goal = null;
      onTake();
      return true;
    },
    release(holder, ray) {
      const item = held(holder);
      if (!item) return;
      item.holder = null;
      if (reachesMouth(ray, item.model.position.toArray(), mouth.toArray())) send(item); else item.goal = item.home;
    },
    // Chosen on the board: it flies to the mouth on its own.
    feed(id) { if (!items.some(i => i.eaten)) send(items.find(i => i.id === id)); },
    update(dt) {
      if (!group.visible) return;
      time += dt;
      for (const item of items) {
        const { model } = item;
        if (item.holder) {
          const { origin, direction } = item.holder.raycaster.ray;
          model.position.lerp(v.copy(origin).addScaledVector(direction, HOLD), 1 - Math.exp(-dt * 18));
          if (model.position.distanceTo(mouth) < 0.14) send(item);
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
    },
    dispose() {
      group.removeFromParent();
      for (const i of items) i.model.userData.free();
    },
  };
}
