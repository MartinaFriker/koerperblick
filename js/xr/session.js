// The headset version: body on a real person or a figure in the room.
import * as THREE from 'three';
import { createBodyView } from '../body.js';
import { createController } from '../controller.js';
import { defaultFit, transformFit } from '../fit.js';
import { addLights } from '../scene.js';
import { createLock, createRepeat, turnedAway } from './board.js';
import { createFitFlow, createGather, lineAfter } from './fit-flow.js';
import { createMeal } from './meal.js';
import { createPanel } from './panel.js';
import { createPointers } from './pointer.js';

const FIGURE_DISTANCE = 1.8, PANEL_SIDE = 1.05;

// Fine tuning: what one press of a panel button does.
const NUDGE = {
  links: { side: -0.02 }, rechts: { side: 0.02 }, naeher: { near: 0.03 }, weiter: { near: -0.03 },
  schmaler: { width: -0.04 }, breiter: { width: 0.04 }, kuerzer: { torso: -0.02 }, laenger: { torso: 0.02 },
  drehenlinks: { turn: -0.09 }, drehenrechts: { turn: 0.09 },
};

export async function startXR({ settings, assets, voice }) {
  // Must come first: the browser only allows it right after the tap.
  const session = await navigator.xr.requestSession('immersive-ar', { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking'] });
  const onPerson = settings.view === 'person';
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  let finish;
  const ended = new Promise(r => { finish = r; });
  session.addEventListener('end', finish);
  const cleanups = [() => renderer.dispose()];
  try {
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local-floor');
    const scene = new THREE.Scene();
    addLights(scene);
    const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 30);
    const { theme } = assets;
    const view = createBodyView({ ...assets, level: settings.level, look: onPerson ? 'fenster' : 'glas', calm: matchMedia('(prefers-reduced-motion: reduce)').matches });
    view.group.visible = false;
    scene.add(view.group);
    const panel = createPanel();
    scene.add(panel.group);
    cleanups.push(() => view.dispose(), () => panel.dispose());

    let mode = 'warten'; // warten | anpassen | ansehen
    let fit = null, state = null, notice = '', told = null;
    let saved = null; // the fit before "Neu anpassen", until the new one is confirmed
    let hot = null; // the hand in use
    const aloud = settings.sound === 'auto', lock = createLock(500), repeat = createRepeat(0.45, 0.2);
    const eye = new THREE.Vector3(), look = new THREE.Vector3();

    const meal = createMeal({
      scene, ids: theme.foods.map(f => f.id),
      onTake: () => announce('zum-mund', { first: true }),
      onEat: id => controller.give(id),
    });
    cleanups.push(() => meal.dispose());
    // The food floats between viewer and person, below the line of sight.
    function offerMeal() {
      const mouth = view.mouth(new THREE.Vector3());
      const ahead = mouth.clone().sub(eye).setY(0);
      const distance = ahead.length();
      ahead.normalize();
      const at = eye.clone().addScaledVector(ahead, Math.min(0.85, distance * 0.5)).setY(Math.max(0.7, eye.y - 0.36));
      meal.show(at, new THREE.Vector3(-ahead.z, 0, ahead.x), mouth);
    }

    const controller = createController({
      view, voice, theme, level: settings.level, place: 'brille', aloud,
      onChange(s) {
        if (s.caption !== state?.caption || !s.feeding) over = false;
        state = s;
        if (meal.visible !== s.feeding) { if (s.feeding) offerMeal(); else meal.hide(); }
        if (mode === 'ansehen') showPanel();
      },
    });

    // over: show it even though the controller has its own text.
    let over = false;
    async function announce(key, { first = false, loud = aloud, keep = false } = {}) {
      const next = lineAfter(key, flow.state);
      over = first;
      told = key;
      // What was wrong stays on the board together with the instruction.
      if (!keep) notice = key.startsWith('punkt-') ? `${theme.ui[key]} ${theme.ui[next]}` : theme.ui[key];
      showPanel();
      const result = await voice.say(`ui-${key}`, theme.ui[key], { silent: !loud });
      if (next && result === 'done' && mode === 'anpassen') announce(next, { loud, keep: key.startsWith('punkt-') });
    }
    const flow = createFitFlow(key => {
      if (flow.state === 'fein') { fit = flow.fit; applyFit(); view.setOutline(true); }
      if (flow.state === 'fertig') { mode = 'ansehen'; saved = null; view.setOutline(false); }
      announce(key);
    });

    const withStick = () => pointers.some(p => p.source?.gamepad?.axes?.length > 2);
    function showBoard(kind, rows) {
      lock.show(kind, performance.now());
      panel.setButtons(rows);
    }
    // "Zurück", "Beenden" and "Neu anpassen" have the same places on all boards,
    // and nothing that undoes work appears where "Passt" was.
    function showPanel() {
      const leave = { do: 'leave', label: 'Beenden' }, speak = { do: 'speak', label: 'Vorlesen', main: true };
      if (mode === 'ansehen') {
        const s = state ?? {}, waiting = s.paused || (s.held && !s.speaking);
        const resting = !s.selected && !s.feeding && s.step === null;
        panel.setText(over ? { text: notice } : { title: s.name, text: s.caption, note: resting && withStick() ? theme.tips.zoom : null });
        const back = { do: 'back', label: 'Zurück', on: !!s.canBack };
        if (s.feeding) showBoard('essen', [theme.foods.map(f => ({ do: f.id, label: f.name })), [], [null, null, back], [], [null, leave]]);
        else showBoard('ansehen', [
          [speak, { do: 'togglePause', picto: waiting ? 'weiterspielen' : 'togglePause', label: waiting ? 'Weiter' : 'Pause', on: !!(s.speaking || s.held) }, { do: 'again', label: 'Nochmals', on: !!s.canAgain }],
          [{ do: 'offer', label: 'Essen geben' }, { do: 'toggleOpen', picto: s.open ? 'close' : 'toggleOpen', label: s.open ? 'Schliessen' : 'Hineinschauen', on: !!s.canOpen }],
          [{ do: 'plus', label: 'Grösser', on: !!s.canZoom && s.scale < 4 }, { do: 'minus', label: 'Kleiner', on: s.scale > 1 }, back],
          s.step === null ? [] : theme.steps.map((_, i) => ({ do: `schritt${i}`, number: i + 1, main: i === s.step && !s.finished })),
          [{ do: 'refit', label: onPerson ? 'Neu anpassen' : 'Neu hinstellen' }, leave],
        ]);
      } else {
        const cancel = saved ? [{ do: 'cancel', label: 'Abbrechen' }] : [];
        const fine = flow.state === 'fein';
        panel.setText({ text: notice, note: fine && withStick() ? theme.tips.anpassen : null });
        showBoard(fine ? 'fein' : 'zielen', fine ? [
          [{ do: 'links', label: 'links' }, { do: 'rechts', label: 'rechts' }, { do: 'naeher', label: 'näher' }, { do: 'weiter', label: 'weiter weg' }],
          [{ do: 'schmaler', label: 'schmaler' }, { do: 'breiter', label: 'breiter' }, { do: 'laenger', label: 'Bauch tiefer' }, { do: 'kuerzer', label: 'Bauch höher' }],
          [{ do: 'drehenlinks', label: 'nach links drehen' }, { do: 'drehenrechts', label: 'nach rechts drehen' }],
          [{ do: 'confirm', label: 'Passt', main: true }],
          [{ do: 'refit', label: 'Von vorne' }, ...cancel, leave],
        ] : [[null, speak, null], [{ do: 'refit', label: 'Von vorne' }, ...cancel, leave]]);
      }
    }

    function applyFit() {
      view.setFit(fit);
      view.group.visible = true;
      placePanel();
    }
    const viewerSide = () => { // unit vector to the viewer's right, seen from the person
      const [x, , z] = fit.position;
      return new THREE.Vector3(eye.z - z, 0, -(eye.x - x)).normalize();
    };
    // Beside the person, within reach of the eye, turned to the viewer.
    function panelPlace() {
      if (fit) return new THREE.Vector3(...fit.position).addScaledVector(viewerSide(), PANEL_SIDE).setY(1.25);
      return eye.clone().addScaledVector(look, 1.6).addScaledVector(new THREE.Vector3(-look.z, 0, look.x), 0.75).setY(1.35);
    }
    const facePanel = () => panel.group.lookAt(eye.x, panel.group.position.y, eye.z);
    let panelGoal = null;
    function placePanel() {
      panelGoal = null;
      panel.group.position.copy(panelPlace());
      facePanel();
    }
    // Walking around the person: the board comes along, but never while it is being aimed at.
    const facing = new THREE.Vector3();
    function followPanel(dt, busy) {
      const { group } = panel;
      facing.set(0, 0, 1).applyQuaternion(group.quaternion);
      if (!busy && !panelGoal && turnedAway(facing.toArray(), group.position.toArray(), eye.toArray())) panelGoal = panelPlace();
      if (!panelGoal) return;
      group.position.lerp(panelGoal, 1 - Math.exp(-dt * 5));
      facePanel();
      if (group.position.distanceTo(panelGoal) < 0.01) panelGoal = null;
    }

    function begin() {
      controller.close();
      fit = null;
      view.group.visible = false;
      if (onPerson) {
        mode = 'anpassen';
        placePanel();
        flow.begin();
      } else {
        const at = eye.clone().addScaledVector(look, FIGURE_DISTANCE);
        fit = defaultFit([at.x, 0, at.z], Math.atan2(-look.x, -look.z));
        mode = 'ansehen';
        applyFit();
        announce('bereit-brille');
      }
    }
    // The old fit stays valid until the new one is confirmed.
    function refit() {
      if (onPerson && mode === 'ansehen') saved = fit;
      begin();
    }
    function cancel() {
      if (!saved) return;
      fit = saved;
      saved = null;
      mode = 'ansehen';
      voice.stop();
      view.setOutline(false);
      applyFit();
      controller.close();
    }

    function nudge({ side = 0, near = 0, ...rest }) {
      const right = viewerSide(), to = new THREE.Vector3(-right.z, 0, right.x); // towards the viewer
      flow.adjust({ dx: right.x * side + to.x * near, dz: right.z * side + to.z * near, ...rest });
      fit = flow.fit;
      view.setFit(fit);
    }

    const shape = createGather(0.2);
    const actions = {
      ...controller,
      plus: () => controller.zoomBy(1.4), minus: () => controller.zoomBy(1 / 1.4),
      ...Object.fromEntries(theme.foods.map(f => [f.id, () => meal.feed(f.id)])),
      ...Object.fromEntries(theme.steps.map((_, i) => [`schritt${i}`, () => controller.goTo(i)])),
      speak: () => (mode === 'ansehen' ? controller.speak() : announce(told.startsWith('punkt-') ? flow.state : told, { loud: true })),
      confirm: () => flow.confirm(), refit, cancel, leave: () => session.end(),
      ...Object.fromEntries(Object.entries(NUDGE).map(([name, change]) => [name, () => nudge(change)])),
    };

    const { pointers, dispose } = createPointers(renderer, scene, {
      onGrab: p => mode === 'ansehen' && !panel.pick(p.raycaster) && meal.grab(p),
      onRelease: p => { meal.release(p, p.aim()); repeat.release(); }, // also when a press was broken off
      onSelect,
    });
    function onSelect(p) {
      hot = p;
      const held = repeat.used;
      repeat.release();
      if (mode === 'warten' || held || lock.closed(performance.now())) return;
      const button = panel.pick(p.raycaster);
      if (button) { if (button.do) actions[button.do](); return; }
      if (mode === 'anpassen') flow.point(p.aim(), eye.toArray());
      else if (!meal.visible) controller.tap(view.pick(p.raycaster)?.id ?? null);
    }
    cleanups.push(dispose);

    // Markers for the aimed points and a level line that helps to aim.
    const marks = Array.from({ length: 5 }, (_, i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(i < 4 ? 0.015 : 0.02, 16, 12), new THREE.MeshBasicMaterial({ color: i < 4 ? '#6fe08a' : '#ffd54d', depthTest: false }));
      m.renderOrder = 25;
      m.visible = false;
      scene.add(m);
      return m;
    });
    const level = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.004, 0.004), new THREE.MeshBasicMaterial({ color: '#ffd54d', transparent: true, opacity: 0.8, depthTest: false }));
    level.renderOrder = 24;
    scene.add(level);
    const cursor = marks[4];
    cleanups.push(() => { for (const m of [...marks, level]) { m.geometry.dispose(); m.material.dispose(); } });

    function drawFitting(hot) {
      const aiming = mode === 'anpassen' && flow.state !== 'fein';
      marks.slice(0, 4).forEach((m, i) => {
        const p = flow.marks[i];
        m.visible = aiming && !!p;
        if (p) m.position.set(...p);
      });
      const p = aiming && hot && !panel.pick(hot.raycaster) ? flow.preview(hot.aim(), eye.toArray()) : null;
      cursor.visible = !!p;
      level.visible = !!p && flow.state !== 'boden';
      if (!p) return;
      cursor.position.set(...p);
      level.position.set(...p);
      level.lookAt(eye.x, p[1], eye.z);
    }

    session.addEventListener('visibilitychange', () => { if (session.visibilityState === 'hidden') controller.hold(); });
    await renderer.xr.setSession(session);
    // The headset was re-centred: keep the body on the person, or ask for a new fit.
    renderer.xr.getReferenceSpace().addEventListener('reset', e => {
      const move = f => f && e.transform && transformFit(f, e.transform.inverse.matrix);
      saved = move(saved) || null;
      if (e.transform && fit && mode === 'ansehen') {
        fit = move(fit);
        applyFit();
        if (meal.visible) offerMeal();
      } else if (mode !== 'warten') {
        begin();
        if (onPerson) announce('verrutscht');
      }
    });

    let before = null, nextHover = 0;
    renderer.setAnimationLoop((now, frame) => {
      const dt = before === null ? 0 : Math.min(0.1, (now - before) / 1000);
      before = now;
      const pose = frame?.getViewerPose(renderer.xr.getReferenceSpace());
      if (pose) {
        const { position: p, orientation: q } = pose.transform;
        eye.set(p.x, p.y, p.z);
        look.set(0, 0, -1).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w)).setY(0).normalize();
        camera.position.copy(eye);
        camera.updateMatrixWorld();
        if (mode === 'warten') begin();
      }
      const active = pointers.filter(p => p.source);
      let shaping = false;
      let hovered = null, onBoard = false;
      for (const p of active) {
        p.aim();
        p.measure(dt);
        const button = panel.pick(p.raycaster);
        hovered ??= button?.do ?? null;
        onBoard ||= !!button;
        if (p.pressed && mode === 'anpassen' && NUDGE[button?.do] && !lock.closed(performance.now())) { if (repeat.hold(button.do, dt)) nudge(NUDGE[button.do]); }
        const snack = meal.pick(p.raycaster);
        if (button) p.setLength(button.distance);
        else if (meal.holds(p)) p.setLength(0.2);
        else if (snack) p.setLength(snack.distance);
        else if (now >= nextHover) p.setLength(mode === 'ansehen' ? view.pick(p.raycaster)?.distance ?? 2.5 : 2.5);
        const [x, y] = p.stick();
        if (x || y) {
          if (mode === 'ansehen' && y < 0 && !state?.canZoom) { const id = view.pick(p.raycaster)?.id; if (id) controller.tap(id); }
          if (mode === 'ansehen') controller.zoomBy(Math.exp(-y * dt * 1.6));
          else if (flow.state === 'fein' && p.source.handedness === 'left') {
            shaping = true;
            const change = shape.add({ width: x * dt * 0.3, torso: y * dt * 0.15 }, dt);
            if (change) nudge(change);
          } else if (flow.state === 'fein') nudge({ side: x * dt * 0.3, near: y * dt * 0.3 });
        }
      }
      if (!shaping) { const rest = shape.flush(); if (rest && flow.state === 'fein') nudge(rest); }
      if (now >= nextHover) nextHover = now + 120; // testing the organs is costly
      panel.hover(hovered);
      followPanel(dt, onBoard);
      const moving = active.find(p => p.speed > 0.5 && active.every(o => o === p || p.speed > 2 * o.speed));
      if (moving) hot = moving;
      if (!active.includes(hot)) hot = active.find(p => p.source.handedness === 'right') ?? active[0];
      drawFitting(hot);
      meal.update(dt);
      if (view.group.visible) view.update(dt, camera, controller.progress()?.t ?? 0);
      renderer.render(scene, camera);
    });
    cleanups.unshift(() => { renderer.setAnimationLoop(null); controller.close(); });
    if (new URLSearchParams(location.search).has('emulate')) window.koerperblick = { renderer, view, flow, panel, meal, get fit() { return fit; }, get mode() { return mode; }, get state() { return state; }, get notice() { return notice; }, get saved() { return saved; }, get hot() { return hot?.source?.handedness; } };
    await ended;
  } catch (e) {
    session.end().catch(() => {});
    throw e;
  } finally {
    for (const f of cleanups) f();
  }
}
