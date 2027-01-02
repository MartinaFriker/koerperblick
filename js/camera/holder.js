// Puts the body model where a person stands in the camera picture.
import * as THREE from 'three';
import { defaultFit, warpPoint, MODEL } from '../fit.js';
import { JOINTS } from './pose-fit.js';

const MIDDLE = (JOINTS.shoulderY + JOINTS.hipY) / 2;
const MOUTH = [0, MODEL.mouth, 0.085]; // between the lips, in the model
const FAR = 0.2; // metres the head can be moved at most
const limit = v => Math.min(FAR, Math.max(-FAR, v));

// How far the head must be moved, so that the mouth is seen where the person has it.
// away: distance of the middle of the body from the camera.
function headShift(fit, place, away) {
  if (place.mouthUp === null) return undefined;
  const [x, y, z] = warpPoint(fit, MOUTH), cos = Math.cos(fit.yaw), sin = Math.sin(fit.yaw);
  // What is closer to the camera looks larger and further from the middle of
  // the picture: where must it be at the depth of the mouth?
  const near = 1 - (z * cos - x * sin) / away;
  const turn = [Math.cos(place.roll), Math.sin(place.roll)];
  const px = place.offX + place.mouthSide * turn[0] - place.mouthUp * turn[1], py = place.offY + place.mouthSide * turn[1] + place.mouthUp * turn[0];
  const dx = px * near - place.offX, dy = py * near - place.offY;
  const side = limit(dx * turn[0] + dy * turn[1] - (x * cos + z * sin)), up = limit(dy * turn[0] - dx * turn[1] - (y - MIDDLE));
  return [side * cos, up, side * sin];
}

// The group turns around the middle of the trunk, so it leans with the person.
export function createHolder(view) {
  const group = new THREE.Group();
  group.add(view.group);
  return {
    group,
    // place: see pose-fit.js. w, h: size of the picture in pixels.
    put(place, camera, w, h) {
      group.visible = !!place;
      if (!place) return;
      // The model keeps its size; the distance makes it as large as the person.
      const away = h / place.ppm / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      group.position.set((place.x - w / 2) / place.ppm, (h / 2 - place.y) / place.ppm, -away);
      group.rotation.z = place.roll;
      const fit = { ...defaultFit([0, -MIDDLE, 0], place.yaw, MODEL.top), widthScale: place.widthScale, headScale: place.headScale };
      view.setFit({ ...fit, headShift: headShift(fit, { ...place, offX: group.position.x, offY: group.position.y }, away) });
      group.updateMatrixWorld(true);
    },
  };
}
