// The version for computer, tablet and phone: turn the figure by dragging,
// tap a part, zoom with the wheel, two fingers or the buttons. With a camera
// (live) the organs lie in the person in the picture instead of a figure.
import * as THREE from 'three';
import { createBodyView } from './body.js';
import { createController } from './controller.js';
import { partsFor } from './content.js';
import { defaultFit } from './fit.js';
import { frameBody, isTap } from './framing.js';
import { addLights } from './scene.js';
import { createHolder } from './camera/holder.js';
import { setPicto, pictoSvg } from './pictos.js';

const TOP = 1.76, BOTTOM = 0.72; // the part of the body that must be visible, metres
const WIDE = 1.5, NARROW = 0.94; // room for body and labels: normal, and on an upright phone
const LABEL = 22; // smallest height of a label, pixels
const NEAR = [[0, 0], [0, -14], [0, 14], [-14, 0], [14, 0]]; // a finger may miss by this much

// live: an opened camera, see camera/live.js. tempo: show how fast it runs.
export function startFlat({ settings, assets, voice, stage, live = null, tempo = false }) {
  return new Promise((resolve, reject) => {
    const caption = stage.querySelector('#caption'), steps = stage.querySelector('#steps'), list = stage.querySelector('#parts');
    const bar = stage.querySelector('#bar'), told = stage.querySelector('#told'), tip = stage.querySelector('#tip');
    const button = name => stage.querySelector(`[data-do="${name}"]`);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sideways = matchMedia('(max-height: 500px) and (min-aspect-ratio: 4/3)'); // as in style.css
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    const canvas = renderer.domElement;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', live ? 'Kamerabild mit den Organen der Verdauung in der Person. Die Liste der Körperteile folgt.' : 'Figur mit den Organen der Verdauung. Die Liste der Körperteile folgt.');
    if (live) stage.querySelector('video').after(canvas); else stage.prepend(canvas);
    stage.dataset.level = settings.level; // the longer texts need more room
    stage.classList.toggle('live', !!live); // changes the layout, so before anything is measured
    const scene = new THREE.Scene();
    addLights(scene);
    const camera = new THREE.PerspectiveCamera(live ? 40 : 28, 1, 0.05, 60);
    const view = createBodyView({ ...assets, level: settings.level, look: live ? 'fenster' : 'glas', clearFace: !!live, calm });
    const holder = live ? createHolder(view) : null;
    let turn = 0;
    const placed = () => view.setFit(defaultFit([0, 0, 0], turn, view.top));
    placed();
    scene.add(holder?.group ?? view.group);

    list.replaceChildren(...partsFor(assets.theme, settings.level).map(p => {
      const b = document.createElement('button');
      b.textContent = p.name;
      b.dataset.part = p.id;
      return b;
    }));
    steps.replaceChildren(...assets.theme.steps.map((s, i) => {
      const li = document.createElement('li');
      li.innerHTML = `<button data-step="${i}" aria-label="Schritt ${i + 1}: ${s.title}"><i>${i + 1}</i><em>${s.title}</em></button>`;
      return li;
    }));

    // Only touch what changes: a screen reader reads the text again otherwise.
    const write = (element, text) => { if (element.textContent !== text) element.textContent = text; };
    let now = {};
    const controller = createController({
      view, voice, theme: assets.theme, level: settings.level, aloud: settings.sound === 'auto',
      onChange(s) {
        const before = now;
        now = s;
        write(caption.querySelector('b'), s.name ?? '');
        write(caption.querySelector('span'), s.caption);
        if (before.caption !== s.caption) caption.scrollTop = 0;
        const waiting = s.paused || (s.held && !s.speaking);
        setPicto(button('togglePause'), waiting ? 'weiterspielen' : 'togglePause', waiting ? 'Weiter' : 'Pause');
        setPicto(button('toggleOpen'), s.open ? 'close' : 'toggleOpen', s.open ? 'Schliessen' : 'Hinein\u00adschauen');
        const focus = document.activeElement;
        stage.querySelector('#buttons').hidden = s.feeding;
        stage.querySelector('#foods').hidden = !s.feeding;
        button('toggleOpen').disabled = !s.canOpen;
        button('togglePause').disabled = !s.speaking && !s.held;
        button('again').disabled = !s.canAgain;
        button('plus').disabled = !s.canZoom || s.scale >= 4;
        button('minus').disabled = s.scale <= 1;
        button('back').disabled = !s.canBack;
        steps.hidden = s.step === null || s.feeding;
        if (!steps.hidden) tip.hidden = true;
        steps.querySelectorAll('button').forEach((b, i) => { if (i === s.step && !s.finished) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
        list.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.part === s.selected));
        // Keep the keyboard where the action is.
        if (s.feeding !== before.feeding && before.caption) stage.querySelector(s.feeding ? '[data-food]' : '[data-do="speak"]').focus({ preventScroll: true });
        else if (focus?.disabled) button('speak').focus({ preventScroll: true });
      },
    });

    // The camera moves softly to where the body fits between texts and buttons.
    let w = 1, h = 1, lowest = Infinity, seen = null;
    function resize() {
      ({ clientWidth: w, clientHeight: h } = live ? stage.querySelector('video') : stage); // upright, the camera picture ends above the buttons
      lowest = Infinity;
      seen = null;
      renderer.setPixelRatio(Math.min(2, devicePixelRatio));
      renderer.setSize(w, h);
      camera.aspect = w / h;
      if (live) { camera.updateProjectionMatrix(); live.resized(); }
    }
    function frame(dt) {
      const at = bar.getBoundingClientRect(), box = stage.getBoundingClientRect();
      let free;
      if (sideways.matches) {
        const right = [...stage.querySelectorAll('#buttons, #foods')].find(e => !e.hidden).getBoundingClientRect();
        free = [told.getBoundingClientRect().right - box.left + 4, 6, right.left - box.left - 4, h - 6];
      } else {
        lowest = Math.min(lowest, at.top - box.top - 8); // the longest text so far, so the body does not jump about
        const top = tip.hidden || w > 560 ? 10 : tip.getBoundingClientRect().bottom - box.top + 4;
        free = [0, top, w, Math.max(h * 0.4, lowest)];
      }
      const slope = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const goal = frameBody({ w, h, free, slope, top: TOP, bottom: BOTTOM, width: free[2] - free[0] < 560 ? NARROW : WIDE, focus: view.focus });
      const next = [goal.distance, goal.y, ...goal.offset];
      seen = seen && !calm ? seen.map((v, i) => v + (next[i] - v) * (1 - Math.exp(-dt * 6))) : next;
      camera.position.set(0, seen[1], seen[0]);
      camera.rotation.set(0, 0, 0);
      camera.setViewOffset(w, h, seen[2], seen[3], w, h); // also updates the projection
      view.setLabelLimit((free[2] - free[0]) / 2 / goal.perMetre - 0.02);
      view.setLabelSize(LABEL / goal.perMetre);
    }
    resize();

    // --- camera: the body follows the person, the camera of the scene stands still ---
    const seek = stage.querySelector('#seek'), outline = stage.querySelector('#outline'), speed = stage.querySelector('#speed'), spot = stage.querySelector('#spot');
    let met = false; // someone was found since the camera was opened or changed
    function follow(time, dt) {
      const place = live.update(time, dt);
      holder.put(place, camera, w, h);
      if (place) {
        met = true;
        // A leaning person brings the labels at the head closer to the edge.
        view.setLabelLimit(Math.max(0.15, Math.min(place.x, w - place.x) / place.ppm - 0.02 - 0.4 * Math.abs(Math.sin(place.roll))));
        view.setLabelSize(LABEL / place.ppm);
      }
      outline.toggleAttribute('hidden', met);
      bar.hidden = !met;
      seek.hidden = !!place;
      seek.className = met ? 'short' : '';
      write(seek, place ? '' : 'Ich suche die Person. Kopf und Hüfte müssen im Bild sein.');
      const still = live.frozen ? 'true' : 'false';
      if (button('freeze').getAttribute('aria-pressed') !== still) {
        button('freeze').setAttribute('aria-pressed', still);
        setPicto(button('freeze'), live.frozen ? 'unfreeze' : 'freeze', live.frozen ? 'Kamera weiter' : 'Bild anhalten');
      }
      button('freeze').disabled = !place;
      if (tempo) showTest(place);
      return !!place;
    }
    // Test page: how fast it runs, and where the mouth was detected.
    function showTest(place) {
      const seen = !!place && place.mouthUp !== null;
      spot.toggleAttribute('hidden', !seen);
      write(speed, `${live.speed}${seen ? ` · Mund ${Math.round(place.mouthUp * 100)}, Kopf ${place.headScale.toFixed(1)}` : ''}`);
      if (!seen) return;
      const c = Math.cos(place.roll), s = Math.sin(place.roll);
      const x = place.x + (place.mouthSide * c - place.mouthUp * s) * place.ppm;
      spot.style.left = `${live.mirrored ? w - x : x}px`;
      spot.style.top = `${place.y - (place.mouthSide * s + place.mouthUp * c) * place.ppm}px`;
    }
    function showMirror() {
      stage.classList.toggle('mirror', live.mirrored);
      view.setMirror(live.mirrored);
    }
    stage.querySelector('#camera').hidden = !live;
    speed.hidden = !live || !tempo;
    if (live) showMirror();
    // In a mirrored picture left and right are swapped.
    const across = (x, box) => (live?.mirrored ? box.left + box.right - x : x);

    // --- pointer: drag turns, a short press taps, two fingers zoom ---
    const events = new AbortController();
    const on = (target, type, f, options) => target.addEventListener(type, f, { signal: events.signal, ...options });
    const pointers = new Map();
    let dragged = false, pinch = 0;
    const gap = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    const raycaster = new THREE.Raycaster();
    // The part at a place on the page; for fingers also right beside it.
    function partAt(x, y, type) {
      const box = canvas.getBoundingClientRect();
      for (const [dx, dy] of type === 'mouse' ? NEAR.slice(0, 1) : NEAR) {
        raycaster.setFromCamera(new THREE.Vector2(((across(x + dx, box) - box.left) / box.width) * 2 - 1, 1 - ((y + dy - box.top) / box.height) * 2), camera);
        const hit = view.pick(raycaster);
        if (hit) return hit.id;
      }
      return null;
    }
    const tipOver = () => { tip.hidden = true; };
    // With nothing chosen, zooming takes the part under mouse or fingers.
    function zoomAt(factor, x, y, type) {
      if (!now.canZoom && factor > 1) { const id = partAt(x, y, type); if (id) controller.tap(id); }
      controller.zoomBy(factor);
      tipOver();
    }
    on(canvas, 'pointerdown', e => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, from: [e.clientX, e.clientY] });
      if (pointers.size === 1) dragged = false; else { dragged = true; pinch = gap(); }
    });
    on(canvas, 'pointermove', e => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      p.x = e.clientX; p.y = e.clientY;
      if (pointers.size === 2) {
        const wide = gap(), [a, b] = [...pointers.values()];
        if (pinch > 0) zoomAt(wide / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2, e.pointerType);
        pinch = wide;
        return;
      }
      if (!isTap(Math.hypot(p.x - p.from[0], p.y - p.from[1]), e.pointerType)) dragged = true;
      if (dragged && !live) { turn += dx * 0.008; placed(); tipOver(); }
    });
    const release = e => {
      if (pointers.delete(e.pointerId) && e.type === 'pointerup' && pointers.size === 0 && !dragged) controller.tap(partAt(e.clientX, e.clientY, e.pointerType));
    };
    on(canvas, 'pointerup', release);
    on(canvas, 'pointercancel', release);
    on(canvas, 'wheel', e => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY, 'mouse'); }, { passive: false });
    on(window, 'resize', resize);
    on(window, 'keydown', e => {
      if (e.key === 'Escape') { if (now.canBack) controller.back(); else leave(); } // one level at a time
      else if (!live && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { turn += e.key === 'ArrowLeft' ? -0.2 : 0.2; placed(); tipOver(); } else return;
      e.preventDefault();
    });
    on(window, 'popstate', () => leave()); // the browser's back button or gesture
    on(document, 'visibilitychange', () => { if (document.hidden) controller.hold(); else live?.wake(); });

    // --- giving food: drag it to the mouth, or just tap it ---
    const mouth = new THREE.Vector3();
    function mouthOnPage() {
      view.mouth(mouth).project(camera);
      const box = canvas.getBoundingClientRect();
      return [across(box.left + ((mouth.x + 1) / 2) * box.width, box), box.top + ((1 - mouth.y) / 2) * box.height];
    }
    let flying = null, dragging = null;
    async function fly(ghost, [x, y], size) {
      const from = { left: ghost.style.left, top: ghost.style.top, transform: 'scale(1)' };
      const to = { left: `${x}px`, top: `${y}px`, transform: `scale(${size})` };
      await ghost.animate([from, to], { duration: calm ? 0 : 450, easing: 'ease-in-out' }).finished.catch(() => {});
      ghost.remove();
      flying = null;
    }
    for (const b of stage.querySelectorAll('[data-food]')) {
      on(b, 'pointerdown', e => {
        if (flying) return;
        const ghost = flying = document.createElement('div');
        ghost.className = 'flying';
        ghost.innerHTML = pictoSvg(b.dataset.food);
        const start = [e.clientX, e.clientY];
        let far = 0;
        const put = (x, y) => { ghost.style.left = `${x}px`; ghost.style.top = `${y}px`; };
        put(...start);
        stage.append(ghost);
        const drag = dragging = new AbortController();
        const during = (type, f) => window.addEventListener(type, ev => { if (ev.pointerId === e.pointerId) f(ev); }, { signal: drag.signal });
        during('pointermove', ev => { far = Math.max(far, Math.hypot(ev.clientX - start[0], ev.clientY - start[1])); put(ev.clientX, ev.clientY); });
        during('pointercancel', () => { drag.abort(); fly(ghost, start, 1); });
        during('pointerup', async ev => {
          drag.abort();
          const goal = mouthOnPage();
          const there = far < 8 || Math.hypot(ev.clientX - goal[0], ev.clientY - goal[1]) < 90;
          await fly(ghost, there ? goal : start, there ? 0.25 : 1);
          if (there && !events.signal.aborted) controller.give(b.dataset.food);
        });
      });
      // The keyboard has no pointer: give the food directly.
      on(b, 'click', e => { if (e.detail === 0) controller.give(b.dataset.food); });
    }

    const actions = { ...controller, plus: () => controller.zoomBy(1.4), minus: () => controller.zoomBy(1 / 1.4), leave,
      freeze: () => live.setFrozen(!live.frozen),
      flip: () => { met = false; live.flip().then(() => { if (!events.signal.aborted) showMirror(); }).catch(e => { console.error(e); failed = e; leave(); }); },
    };
    let failed = null; // the camera was lost: the start page says why
    on(stage, 'click', e => {
      const { do: name, step, part } = e.target.closest?.('button')?.dataset ?? {};
      if (name) actions[name]();
      else if (step) controller.goTo(Number(step));
      else if (part) controller.tap(part);
    });

    let before = performance.now();
    renderer.setAnimationLoop(time => {
      const dt = Math.min(0.1, (time - before) / 1000);
      before = time;
      if (live) { if (follow(time, dt)) view.update(dt, camera, controller.progress()?.t ?? 0); }
      else { frame(dt); view.update(dt, camera, controller.progress()?.t ?? 0); }
      renderer.render(scene, camera);
    });
    controller.close(); // sets the first texts and button states
    tip.textContent = assets.theme.tips[matchMedia('(pointer: coarse)').matches ? 'finger' : 'maus'];
    tip.hidden = !!live;
    button('speak').focus({ preventScroll: true });

    function leave() {
      if (events.signal.aborted) return;
      events.abort();
      controller.close();
      dragging?.abort();
      flying?.remove();
      renderer.setAnimationLoop(null);
      view.dispose();
      renderer.dispose();
      canvas.remove();
      if (live) {
        live.close();
        stage.classList.remove('live', 'mirror');
        outline.toggleAttribute('hidden', true);
        seek.hidden = true;
        spot.toggleAttribute('hidden', true);
        bar.hidden = false;
      }
      if (failed) reject(failed); else resolve();
    }
  });
}
