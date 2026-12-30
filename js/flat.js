// The version for computer, tablet and phone: turn the figure by dragging,
// tap a part, zoom with the wheel, two fingers or the buttons.
import * as THREE from 'three';
import { createBodyView } from './body.js';
import { createController } from './controller.js';
import { defaultFit } from './fit.js';
import { addLights } from './scene.js';

const TOP = 1.76, BOTTOM = 0.72, WIDTH = 1.5; // the part of the body that must be visible, metres

export function startFlat({ settings, assets, voice, stage }) {
  return new Promise(resolve => {
    const caption = stage.querySelector('#caption');
    const button = name => stage.querySelector(`[data-do="${name}"]`);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    stage.prepend(renderer.domElement);
    const scene = new THREE.Scene();
    addLights(scene);
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
    const view = createBodyView({ ...assets, level: settings.level, look: 'glas' });
    let turn = 0;
    const placed = () => view.setFit(defaultFit([0, 0, 0], turn, view.top));
    placed();
    scene.add(view.group);
    const controller = createController({
      view, voice, theme: assets.theme, level: settings.level,
      onChange(s) {
        caption.textContent = s.caption || s.name || '';
        button('togglePause').textContent = s.paused ? 'Weiter' : 'Pause';
        button('togglePause').disabled = !s.speaking;
        button('plus').disabled = !s.selected || s.scale >= 4;
        button('minus').disabled = s.scale <= 1;
        button('back').disabled = !s.selected;
      },
    });

    let distance = 3;
    function resize() {
      const { clientWidth: w, clientHeight: h } = stage;
      renderer.setPixelRatio(Math.min(2, devicePixelRatio));
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const slope = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      // The buttons cover the lower edge: keep that share free.
      const free = 1 - Math.min(0.3, 150 / h);
      distance = Math.max((TOP - BOTTOM) / free / slope, WIDTH / (slope * camera.aspect));
      const span = distance * slope;
      camera.position.set(0, TOP + 0.02 - span / 2, distance);
      if (span > (TOP - BOTTOM) / free) camera.position.y = (TOP + BOTTOM) / 2 - 0.12 * span;
      camera.lookAt(0, camera.position.y, 0);
      view.setLabelLimit((span * camera.aspect) / 2 - 0.03);
    }
    resize();

    // --- pointer: drag turns, a short press taps, two fingers zoom ---
    const events = new AbortController();
    const on = (target, type, f, options) => target.addEventListener(type, f, { signal: events.signal, ...options });
    const pointers = new Map();
    let moved = 0, pinch = 0;
    const gap = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    const canvas = renderer.domElement;
    const raycaster = new THREE.Raycaster();
    on(canvas, 'pointerdown', e => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) moved = 0; else { moved = 99; pinch = gap(); }
    });
    on(canvas, 'pointermove', e => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (pointers.size === 2) {
        const now = gap();
        if (pinch > 0) controller.zoomBy(now / pinch);
        pinch = now;
        return;
      }
      moved += Math.hypot(dx, dy);
      if (moved > 8) { turn += dx * 0.008; placed(); }
    });
    const release = e => {
      if (pointers.delete(e.pointerId) && e.type === 'pointerup' && pointers.size === 0 && moved <= 8) {
        const box = canvas.getBoundingClientRect();
        raycaster.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera);
        controller.tap(view.pick(raycaster)?.id ?? null);
      }
    };
    on(canvas, 'pointerup', release);
    on(canvas, 'pointercancel', release);
    on(canvas, 'wheel', e => { e.preventDefault(); controller.zoomBy(Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    on(window, 'resize', resize);
    on(window, 'keydown', e => { if (e.key === 'Escape') leave(); });
    on(document, 'visibilitychange', () => { if (document.hidden) controller.hold(); });

    const actions = { ...controller, plus: () => controller.zoomBy(1.4), minus: () => controller.zoomBy(1 / 1.4), leave };
    on(stage, 'click', e => { const name = e.target.closest?.('[data-do]')?.dataset.do; if (name) actions[name](); });

    let before = performance.now();
    renderer.setAnimationLoop(now => {
      const dt = Math.min(0.1, (now - before) / 1000);
      before = now;
      view.update(dt, camera, controller.progress()?.t ?? 0);
      renderer.render(scene, camera);
    });
    controller.close(); // sets the first button states

    function leave() {
      events.abort();
      controller.close();
      renderer.setAnimationLoop(null);
      view.dispose();
      renderer.dispose();
      canvas.remove();
      resolve();
    }
  });
}
