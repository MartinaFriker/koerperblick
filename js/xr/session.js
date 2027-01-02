// The headset version: body on a real person or a figure in the room.
import * as THREE from 'three';
import { createBodyView, figureMaterial } from '../body.js';
import { createController } from '../controller.js';
import { defaultFit, transformFit, MODEL } from '../fit.js';
import { addLights } from '../scene.js';
import { createLock, createRepeat, createTwist, turnedAway } from './board.js';
import { createFitFlow, createGather, lineAfter } from './fit-flow.js';
import { createMeal } from './meal.js';
import { createPanel } from './panel.js';
import { createPointers } from './pointer.js';

const FIGURE_DISTANCE = 1.8;
const AIMING = ['boden', 'kopf', 'schulter1', 'schulter2'];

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
    const view = createBodyView({ ...assets, level: settings.level, look: onPerson ? 'fenster' : 'glas', near: true, calm: matchMedia('(prefers-reduced-motion: reduce)').matches });
    view.group.visible = false;
    scene.add(view.group);
    const panel = createPanel();
    scene.add(panel.group);
    cleanups.push(() => view.dispose(), () => panel.dispose());

    let mode = 'warten'; // warten | anpassen | ansehen
    let fit = null, state = null, notice = '', told = null;
    let saved = null; // the fit before "Neu anpassen", until the new one is confirmed
    let hot = null; // the hand in use
    const aloud = settings.sound === 'auto', lock = createLock(500), repeat = createRepeat(0.45, 0.2), twist = createTwist();
    const eye = new THREE.Vector3(), look = new THREE.Vector3();

    const meal = createMeal({
      calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
      onNear: p => p.source?.gamepad?.hapticActuators?.[0]?.pulse?.(0.5, 60),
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
      const at = eye.clone().addScaledVector(ahead, Math.min(0.85, distance * 0.5)).setY(Math.max(0.6, eye.y - 0.5));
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
    function showBoard(kind, buttons) {
      lock.show(kind, performance.now());
      panel.setButtons(buttons);
      measure();
    }
    // "Zurück", "Beenden" and "Neu anpassen" have the same places on all boards:
    // below on the right and on the left,
    // and nothing that undoes work appears where "Passt" was.
    function showPanel() {
      const leave = { do: 'leave', label: 'Beenden' }, speak = { do: 'speak', label: 'Vorlesen', main: true };
      if (mode === 'ansehen') {
        const s = state ?? {}, waiting = s.paused || (s.held && !s.speaking);
        const resting = !s.selected && !s.feeding && s.step === null;
        panel.setText(over ? { text: notice } : { title: s.name, text: s.caption, note: !resting ? undefined : !onPerson ? theme.tips.drehen : withStick() ? theme.tips.zoom : undefined });
        const back = { do: 'back', label: 'Zurück', on: !!s.canBack };
        if (s.feeding) showBoard('essen', { left: theme.foods.map(f => ({ do: f.id, label: f.name })), right: [null, null, null, back, leave] });
        else showBoard('ansehen', {
          left: [
            { do: 'offer', label: 'Essen geben' },
            { do: 'plus', label: 'Grösser', on: !!s.canZoom && s.scale < 4 }, { do: 'minus', label: 'Kleiner', on: s.scale > 1 },
            { do: 'toggleOpen', picto: s.open ? 'close' : 'toggleOpen', label: s.open ? 'Schliessen' : 'Hineinschauen', on: !!s.canOpen },
            { do: 'refit', label: onPerson ? 'Neu anpassen' : 'Neu hinstellen' },
          ],
          right: [
            speak, { do: 'togglePause', picto: waiting ? 'weiterspielen' : 'togglePause', label: waiting ? 'Weiter' : 'Pause', on: !!(s.speaking || s.held) },
            { do: 'again', label: 'Nochmals', on: !!s.canAgain }, back, leave,
          ],
          under: s.step === null ? undefined : theme.steps.map((_, i) => ({ do: `schritt${i}`, number: i + 1, main: i === s.step && !s.finished })),
        });
        return;
      }
      const cancel = saved ? { do: 'cancel', label: 'Abbrechen' } : null, restart = { do: 'refit', label: 'Von vorne' };
      const press = pointers.some(p => p.source?.hand) ? theme.tips.hand : theme.tips.taste;
      if (flow.state === 'start') {
        panel.setText({ title: 'So geht es', text: notice, note: press, guide: null });
        showBoard('start', { left: [speak], right: [null, null, null, cancel, leave], under: [{ do: 'los', label: 'Los', main: true }] });
      } else if (flow.state === 'fein') {
        panel.setText({ text: notice, note: withStick() ? theme.tips.anpassen : undefined });
        showBoard('fein', {
          wide: true,
          left: [
            [{ do: 'links', label: 'links' }, { do: 'rechts', label: 'rechts' }], [{ do: 'naeher', label: 'näher' }, { do: 'weiter', label: 'weiter weg' }],
            [{ do: 'drehenlinks', label: 'links drehen' }, { do: 'drehenrechts', label: 'rechts drehen' }], null, restart,
          ],
          right: [
            [{ do: 'schmaler', label: 'schmaler' }, { do: 'breiter', label: 'breiter' }], [{ do: 'laenger', label: 'Bauch tiefer' }, { do: 'kuerzer', label: 'Bauch höher' }],
            { do: 'confirm', label: 'Passt', main: true }, cancel, leave,
          ],
        });
      } else {
        const step = AIMING.indexOf(flow.state);
        panel.setText({ title: `Schritt ${step + 1} von 4`, text: notice, note: press, guide: step });
        showBoard('zielen', { left: [speak, null, null, null, restart], right: [null, null, null, cancel, leave] });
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
    // Who the boards stand around: the fitted person, the one being fitted, or
    // (before the floor is marked) a place two metres ahead.
    let ahead = null;
    function centre() {
      if (fit) return { at: fit.position, height: fit.height };
      const [feet, top] = flow.marks;
      if (feet) return { at: feet, height: top ? top[1] - feet[1] : 1.7 };
      ahead ??= eye.clone().addScaledVector(look, 2).setY(0).toArray();
      return { at: ahead, height: 1.7 };
    }
    // The labels must stay clear of the buttons, also while something is enlarged.
    function measure() {
      const reach = fit ? view.labelReach : 0.55;
      view.setLabelLimit(reach + 0.01);
      panel.setBody({ height: centre().height, reach, low: flow.state === 'start' ? eye.y - 0.3 : undefined });
    }
    const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));
    let turning = false;
    const towards = ([x, , z]) => Math.atan2(eye.x - x, eye.z - z);
    function putPanel(at, yaw) {
      panel.group.rotation.set(0, yaw, 0);
      const near = Math.min(0.25, Math.hypot(eye.x - at[0], eye.z - at[2]) * 0.2); // a little in front of the body
      panel.group.position.set(at[0] + Math.sin(yaw) * near, at[1], at[2] + Math.cos(yaw) * near);
    }
    function placePanel() {
      turning = false;
      const { at } = centre();
      putPanel(at, towards(at));
      measure();
    }
    // Walking around the person: the boards come along, but never while one is being aimed at.
    const facing = new THREE.Vector3();
    function followPanel(dt, busy) {
      // Before the floor is marked they follow the look around the room.
      if (ahead && !fit && !flow.marks.length && !busy) {
        const way = Math.atan2(ahead[0] - eye.x, ahead[2] - eye.z);
        if (Math.abs(wrapAngle(way - Math.atan2(look.x, look.z))) > 0.7) { ahead = null; placePanel(); }
      }
      const { at } = centre(), yaw = panel.group.rotation.y, off = wrapAngle(towards(at) - yaw);
      facing.set(Math.sin(yaw), 0, Math.cos(yaw));
      if (Math.abs(off) > 0.12 && (!busy || turnedAway(facing.toArray(), at, eye.toArray()))) turning = true;
      if (Math.abs(off) < 0.01) turning = false;
      putPanel(at, turning ? yaw + off * (1 - Math.exp(-dt * 6)) : yaw);
    }

    // A light glass figure shows where the person is meant to be while aiming.
    const helper = new THREE.Mesh(assets.figure.getObjectByName('figur').geometry, figureMaterial('glas'));
    helper.visible = false;
    helper.renderOrder = 3;
    scene.add(helper);
    cleanups.push(() => helper.material.dispose());

    let explained = false;
    function begin() {
      controller.close();
      fit = null;
      view.group.visible = false;
      if (onPerson) {
        mode = 'anpassen';
        ahead = null;
        flow.begin({ intro: !explained });
        explained = true;
        placePanel();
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

    // Only the figure in the room turns. Around a real person one walks, otherwise
    // the organs would no longer match the body.
    function turnFigure(by) {
      if (!by || onPerson || mode !== 'ansehen' || meal.visible) return;
      fit = { ...fit, yaw: fit.yaw + by };
      view.setFit(fit);
    }

    const shape = createGather(0.2);
    const actions = {
      ...controller,
      plus: () => controller.zoomBy(1.4), minus: () => controller.zoomBy(1 / 1.4),
      ...Object.fromEntries(theme.foods.map(f => [f.id, () => meal.feed(f.id)])),
      ...Object.fromEntries(theme.steps.map((_, i) => [`schritt${i}`, () => controller.goTo(i)])),
      speak: () => (mode === 'ansehen' ? controller.speak() : announce(told.startsWith('punkt-') ? flow.state : told, { loud: true })),
      confirm: () => flow.confirm(), los: () => flow.go(), refit, cancel, leave: () => session.end(),
      ...Object.fromEntries(Object.entries(NUDGE).map(([name, change]) => [name, () => nudge(change)])),
    };

    const { pointers, dispose } = createPointers(renderer, scene, {
      onGrab: p => mode === 'ansehen' && !panel.pick(p.raycaster) && meal.grab(p),
      onRelease: (p, lost) => { meal.release(p, p.aim(), lost); repeat.release(); }, // also when a press was broken off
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
      const aiming = mode === 'anpassen' && AIMING.includes(flow.state);
      marks.slice(0, 4).forEach((m, i) => {
        const p = flow.marks[i];
        m.visible = aiming && !!p;
        if (p) m.position.set(...p);
      });
      const p = aiming && hot && !panel.pick(hot.raycaster) ? flow.preview(hot.aim(), eye.toArray()) : null;
      cursor.visible = !!p;
      const guess = aiming ? flow.guess(p, eye.toArray()) : null;
      helper.visible = !!guess;
      if (guess) {
        helper.position.set(...guess.position);
        helper.rotation.y = guess.yaw;
        helper.scale.set(guess.width, guess.height / MODEL.top, guess.width);
      }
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
      const both = !onPerson && mode === 'ansehen' && !meal.visible && active.length === 2 && active.every(p => p.pressed);
      if (both) {
        const [left, right] = [...active].sort((a, b) => Number(a.source.handedness === 'right') - Number(b.source.handedness === 'right'));
        for (const p of active) p.carrying = true; // letting go is not a tap
        turnFigure(1.5 * twist.turn(left.aim().origin, right.aim().origin));
      } else twist.release();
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
        else if (meal.holds(p)) p.setLength(meal.reach(p));
        else if (snack) p.setLength(snack.distance);
        else if (now >= nextHover) p.setLength(mode === 'ansehen' ? view.pick(p.raycaster)?.distance ?? 2.5 : 2.5);
        const [x, y] = p.stick();
        if (x || y) {
          if (mode === 'ansehen' && y < 0 && -y > Math.abs(x) && !state?.canZoom) { const id = view.pick(p.raycaster)?.id; if (id) controller.tap(id); }
          if (mode === 'ansehen') {
            if (Math.abs(x) > Math.abs(y)) turnFigure(x * dt * 1.8); else controller.zoomBy(Math.exp(-y * dt * 1.6));
          }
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
      meal.update(dt, eye);
      if (view.group.visible) view.update(dt, camera, controller.progress()?.t ?? 0);
      renderer.render(scene, camera);
    });
    cleanups.unshift(() => { renderer.setAnimationLoop(null); controller.close(); });
    if (new URLSearchParams(location.search).has('emulate')) window.koerperblick = { renderer, view, flow, panel, meal, get fit() { return fit; }, get mode() { return mode; }, get state() { return state; }, get notice() { return notice; }, helper, get saved() { return saved; }, get hot() { return hot?.source?.handedness; } };
    await ended;
  } catch (e) {
    session.end().catch(() => {});
    throw e;
  } finally {
    for (const f of cleanups) f();
  }
}
