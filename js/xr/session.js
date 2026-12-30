// The headset version: body on a real person or a figure in the room.
import * as THREE from 'three';
import { createBodyView } from '../body.js';
import { createController } from '../controller.js';
import { defaultFit, transformFit } from '../fit.js';
import { addLights } from '../scene.js';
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
    const view = createBodyView({ ...assets, level: settings.level, look: onPerson ? 'fenster' : 'glas' });
    view.group.visible = false;
    scene.add(view.group);
    const panel = createPanel();
    scene.add(panel.group);
    cleanups.push(() => view.dispose(), () => panel.dispose());

    let mode = 'warten'; // warten | anpassen | ansehen
    let fit = null, state = null, notice = '';
    const eye = new THREE.Vector3(), look = new THREE.Vector3();

    const meal = createMeal({
      scene, ids: theme.foods.map(f => f.id),
      onTake: () => announce('zum-mund', true),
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

    const controller = createController({ view, voice, theme, level: settings.level, onChange: s => { if (s.caption !== state?.caption || !s.feeding) over = false; state = s; if (meal.visible !== s.feeding) { if (s.feeding) offerMeal(); else meal.hide(); } if (mode === 'ansehen') { if (s.caption || s.name) notice = ''; showPanel(); } } });

    // over: show it even while the controller has its own text.
    let over = false;
    async function announce(key, first = false) {
      over = first;
      notice = theme.ui[key];
      showPanel();
      const result = await voice.say(`ui-${key}`, theme.ui[key]);
      const next = lineAfter(key, flow.state);
      if (next && result === 'done' && mode === 'anpassen') announce(next);
    }
    const flow = createFitFlow(key => {
      if (flow.state === 'fein') { fit = flow.fit; applyFit(); view.setOutline(true); }
      if (flow.state === 'fertig') { mode = 'ansehen'; view.setOutline(false); }
      announce(key);
    });

    function showPanel() {
      const leave = { do: 'leave', label: 'Beenden' };
      if (mode === 'ansehen') {
        const s = state ?? {};
        panel.setText(over ? notice : s.caption || s.name || notice);
        panel.setButtons(s.feeding ? [
          theme.foods.map(f => ({ do: f.id, label: f.name })),
          [{ do: 'back', label: 'Zurück' }, leave],
        ] : [
          [{ do: 'info', label: 'Info', main: true }, { do: 'togglePause', picto: s.paused ? 'weiterspielen' : 'togglePause', label: s.paused ? 'Weiter' : 'Pause', on: !!s.speaking }, { do: 'again', label: 'Nochmals' }],
          [{ do: 'offer', label: 'Essen geben' }, { do: 'toggleOpen', picto: s.open ? 'close' : 'toggleOpen', label: s.open ? 'Schliessen' : 'Hineinschauen', on: !!s.canOpen }],
          [{ do: 'plus', label: 'Grösser', on: !!s.selected && s.scale < 4 }, { do: 'minus', label: 'Kleiner', on: s.scale > 1 }, { do: 'back', label: 'Zurück', on: !!s.selected }],
          [{ do: 'refit', label: onPerson ? 'Neu anpassen' : 'Neu hinstellen' }, leave],
        ]);
      } else {
        panel.setText(notice);
        panel.setButtons(flow.state === 'fein' ? [
          [{ do: 'links', label: 'links' }, { do: 'rechts', label: 'rechts' }, { do: 'naeher', label: 'näher' }, { do: 'weiter', label: 'weiter weg' }],
          [{ do: 'schmaler', label: 'schmaler' }, { do: 'breiter', label: 'breiter' }, { do: 'laenger', label: 'Bauch tiefer' }, { do: 'kuerzer', label: 'Bauch höher' }],
          [{ do: 'drehenlinks', label: 'drehen' }, { do: 'drehenrechts', label: 'drehen' }],
          [{ do: 'confirm', label: 'Passt', main: true }],
          [{ do: 'refit', label: 'Neu anpassen' }, leave],
        ] : [[{ do: 'refit', label: 'Von vorne' }, leave]]);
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
    function placePanel() {
      if (fit) panel.group.position.set(...fit.position).addScaledVector(viewerSide(), PANEL_SIDE).setY(1.25);
      else panel.group.position.copy(eye).addScaledVector(look, 1.6).addScaledVector(new THREE.Vector3(-look.z, 0, look.x), 0.75).setY(1.35);
      panel.group.lookAt(eye.x, panel.group.position.y, eye.z);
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
        announce('fertig');
      }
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
      confirm: () => flow.confirm(), refit: begin, leave: () => session.end(),
      ...Object.fromEntries(Object.entries(NUDGE).map(([name, change]) => [name, () => nudge(change)])),
    };

    const { pointers, dispose } = createPointers(renderer, scene, {
      onGrab: p => { if (mode === 'ansehen' && !panel.pick(p.raycaster)) meal.grab(p); },
      onRelease: p => meal.release(p, p.aim()),
      onSelect,
    });
    function onSelect(p) {
      if (mode === 'warten' || meal.holds(p)) return;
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
      if (e.transform && fit && mode === 'ansehen') {
        fit = transformFit(fit, e.transform.inverse.matrix);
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
      let hovered = null;
      for (const p of active) {
        p.aim();
        const button = panel.pick(p.raycaster);
        hovered ??= button?.do ?? null;
        const snack = meal.pick(p.raycaster);
        if (button) p.setLength(button.distance);
        else if (meal.holds(p)) p.setLength(0.2);
        else if (snack) p.setLength(snack.distance);
        else if (now >= nextHover) p.setLength(mode === 'ansehen' ? view.pick(p.raycaster)?.distance ?? 2.5 : 2.5);
        const [x, y] = p.stick();
        if (x || y) {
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
      drawFitting(active.find(p => p.source.handedness === 'right') ?? active[0]);
      meal.update(dt);
      if (view.group.visible) view.update(dt, camera, controller.progress()?.t ?? 0);
      renderer.render(scene, camera);
    });
    cleanups.unshift(() => { renderer.setAnimationLoop(null); controller.close(); });
    if (new URLSearchParams(location.search).has('emulate')) window.koerperblick = { renderer, view, flow, panel, meal, get fit() { return fit; }, get mode() { return mode; }, get state() { return state; }, get notice() { return notice; } };
    await ended;
  } catch (e) {
    session.end().catch(() => {});
    throw e;
  } finally {
    for (const f of cleanups) f();
  }
}
