// Puts the body model where a person stands in the camera picture.
import * as THREE from 'three';
import { defaultFit, MODEL } from '../fit.js';
import { MIDDLE, headShift } from './pose-fit.js';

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
