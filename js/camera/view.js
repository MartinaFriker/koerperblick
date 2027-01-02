// Draws the organs over the camera picture, where the person stands.
import * as THREE from 'three';
import { createBodyView } from '../body.js';
import { defaultFit, MODEL } from '../fit.js';
import { addLights } from '../scene.js';
import { JOINTS } from './pose-fit.js';

const LABEL = 22; // smallest height of a label, pixels
const MIDDLE = (JOINTS.shoulderY + JOINTS.hipY) / 2;

export function createCameraView({ assets, level, stage, calm }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const canvas = renderer.domElement;
  const scene = new THREE.Scene();
  addLights(scene);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 60);
  const view = createBodyView({ ...assets, level, look: 'fenster', clearFace: true, calm });
  const holder = new THREE.Group(); // the middle of the trunk; leans with the person
  holder.add(view.group);
  scene.add(holder);
  let w = 1, h = 1;
  const size = () => {
    ({ clientWidth: w, clientHeight: h } = stage);
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  size();
  return {
    canvas, view, camera, size,
    get stage() { return { w, h }; },
    setMirror(on) { view.setMirror(on); },
    draw(dt, place) {
      holder.visible = !!place;
      if (place) {
        // The model keeps its size; the distance makes it as large as the person.
        const away = h / place.ppm / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
        holder.position.set((place.x - w / 2) / place.ppm, (h / 2 - place.y) / place.ppm, -away);
        holder.rotation.z = place.roll;
        view.setFit({ ...defaultFit([0, -MIDDLE, 0], place.yaw, MODEL.top), widthScale: place.widthScale, headScale: place.headScale });
        view.setLabelLimit(Math.min(place.x, w - place.x) / place.ppm - 0.02);
        view.setLabelSize(LABEL / place.ppm);
        holder.updateMatrixWorld(true);
        view.update(dt, camera);
      }
      renderer.render(scene, camera);
    },
  };
}
