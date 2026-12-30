// Things the screen and the headset version share.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export function addLights(scene) {
  scene.add(new THREE.HemisphereLight('#ffffff', '#b4bccd', 2.1));
  const sun = new THREE.DirectionalLight('#fff6e6', 1.8);
  sun.position.set(1.5, 3, 2.5);
  scene.add(sun);
}

const json = async url => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json();
};

export async function loadAssets(theme) {
  const loader = new GLTFLoader();
  const [organs, figure, path, content] = await Promise.all([
    loader.loadAsync(`assets/${theme}.glb`), loader.loadAsync('assets/figur.glb'),
    json(`assets/${theme}-path.json`), json(`content/${theme}.json`),
  ]);
  return { organs: organs.scene, figure: figure.scene, path, theme: content };
}
