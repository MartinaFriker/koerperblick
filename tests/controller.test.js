import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createController } from '../js/controller.js';

const theme = JSON.parse(readFileSync(new URL('../content/verdauung.json', import.meta.url), 'utf8'));
const tick = () => new Promise(r => setTimeout(r));
function setup(level = 'einfach') {
  const said = [], view = { log: [], select(id) { this.selected = id; }, setZoom(z) { this.zoom = z; }, setStep(s) { this.step = s?.id ?? null; }, setOpen(id) { this.open = id; }, setFood(id) { this.food = id; } };
  let end = null;
  const voice = {
    say(key, text) { voice.stop(); said.push(key); voice.text = text; return new Promise(r => { end = r; }); },
    stop() { const e = end; end = null; e?.('stopped'); }, pause() { voice.held = true; }, resume() { voice.held = false; }, progress: () => 0,
  };
  let state;
  const c = createController({ view, voice, theme, level, onChange: s => { state = s; } });
  return { c, said, view, voice, state: () => state, finish: async () => { const e = end; end = null; e?.('done'); await tick(); } };
}

test('tapping a part selects it, shows and says its name', () => {
  const { c, said, view, state } = setup();
  c.tap('magen');
  assert.deepEqual([said, view.selected, state().name], [['name-magen'], 'magen', 'Magen']);
});
test('tapping next to everything clears the selection silently', () => {
  const { c, said, view, state } = setup();
  c.tap('magen');
  c.tap(null);
  assert.deepEqual([said.length, view.selected, state().name], [1, null, null]);
});
test('info explains the selected part, with the text shown while it is spoken', async () => {
  const { c, said, state, finish } = setup('mittel');
  c.tap('leber');
  c.info();
  assert.equal(said.at(-1), 'teil-leber-mittel');
  assert.match(state().caption, /Gallensaft/);
  await finish();
  assert.match(state().caption, /Gallensaft/, 'stays readable afterwards');
});
test('info without a selection tells the whole process', async () => {
  const { c, said, view, state, finish } = setup();
  c.info();
  assert.deepEqual([said.at(-1), view.step, state().running], ['schritt-kauen-einfach', 'kauen', true]);
  await finish();
  assert.equal(view.step, 'schlucken');
});
test('zooming, then back: first real size, then no selection', () => {
  const { c, view } = setup();
  c.tap('magen');
  c.zoomBy(2);
  assert.equal(view.zoom.scale, 2);
  c.back();
  assert.deepEqual([view.zoom.scale, view.selected], [1, 'magen']);
  c.back();
  assert.equal(view.selected, null);
});
test('starting the process or leaving never keeps anything enlarged', () => {
  const { c, view } = setup();
  c.tap('magen');
  c.zoomBy(3);
  c.process();
  assert.deepEqual([view.zoom.scale, view.selected, view.step], [1, null, 'kauen']);
  c.tap('magen');
  c.zoomBy(3);
  c.close();
  assert.deepEqual([view.zoom.scale, view.selected, view.step], [1, null, null]);
});
test('tapping a part during the process ends the process', async () => {
  const { c, said, view, state } = setup();
  c.process();
  c.tap('magen');
  await tick();
  assert.deepEqual([view.step, state().running, said.at(-1), state().name], [null, false, 'name-magen', 'Magen']);
});
test('pause and again', async () => {
  const { c, said, voice, state } = setup();
  c.process();
  c.togglePause();
  assert.deepEqual([voice.held, state().paused], [true, true]);
  c.togglePause();
  assert.deepEqual([voice.held, state().paused], [false, false]);
  c.togglePause();
  c.again();
  await tick();
  assert.deepEqual([said.filter(k => k === 'schritt-kauen-einfach').length, state().paused, state().running], [2, false, true]);
  c.tap('magen');
  c.info();
  c.again();
  assert.equal(said.filter(k => k === 'teil-magen-einfach').length, 2);
});
test('again after deselecting an explained part does not fail', () => {
  const { c, said } = setup();
  c.tap('magen');
  c.info();
  c.tap(null);
  c.again();
  assert.equal(said.at(-1), 'schritt-kauen-einfach');
});
test('pause only works while something is spoken', async () => {
  const { c, state, finish } = setup();
  c.togglePause();
  assert.equal(state()?.paused ?? false, false);
  c.tap('magen');
  c.info();
  assert.equal(state().speaking, true);
  await finish();
  assert.equal(state().speaking, false);
  c.togglePause();
  assert.equal(state().paused, false);
});
test('hold (app hidden, headset off) pauses once and never resumes by itself', () => {
  const { c, voice, state } = setup();
  c.hold();
  c.process();
  c.hold();
  c.hold();
  assert.deepEqual([voice.held, state().paused, state().running], [true, true, true]);
  c.togglePause();
  assert.equal(state().paused, false);
});
test('looking inside: only hollow parts, enlarged, closed again by choosing something else', () => {
  const { c, view, state } = setup('mittel');
  c.tap('leber');
  c.toggleOpen();
  assert.deepEqual([state().canOpen, state().open], [false, false]);
  c.tap('magen');
  assert.equal(state().canOpen, true);
  c.toggleOpen();
  assert.deepEqual([state().open, view.open], [true, 'magen']);
  assert.ok(view.zoom.scale >= 2);
  c.toggleOpen();
  assert.deepEqual([state().open, view.open], [false, null]);
  c.toggleOpen();
  c.tap('duenndarm');
  assert.deepEqual([state().open, view.open], [false, null]);
});
test('back closes the organ and returns to real size', () => {
  const { c, view, state } = setup();
  c.tap('magen');
  c.toggleOpen();
  c.back();
  assert.deepEqual([state().open, view.zoom.scale, state().selected], [false, 1, 'magen']);
});
test('offering food asks for it; giving some starts the journey with that food', async () => {
  const { c, said, view, state, finish } = setup();
  c.tap('magen');
  c.offer();
  assert.deepEqual([state().feeding, state().selected, said.at(-1), state().caption], [true, null, 'ui-essen', 'Gib der Person etwas zu essen.']);
  c.give('apfel');
  assert.deepEqual([state().feeding, view.food, view.step, state().running], [false, 'apfel', 'kauen', true]);
  await tick();
  await finish();
  assert.equal(view.step, 'schlucken');
  c.again();
  await tick();
  assert.deepEqual([view.food, view.step], ['apfel', 'kauen']);
});
test('food can be put away again, and the plain process has no special food', () => {
  const { c, view, state } = setup();
  c.offer();
  c.back();
  assert.deepEqual([state().feeding, state().running, state().caption], [false, false, '']);
  c.give('brot');
  c.process();
  assert.equal(view.food, null);
  c.offer();
  c.tap('magen');
  assert.equal(state().feeding, false);
});
test('the journey can be enlarged, and stays so from organ to organ', async () => {
  const { c, view, state, finish } = setup();
  assert.equal(state()?.canZoom ?? false, false);
  c.process();
  assert.equal(state().canZoom, true);
  c.zoomBy(3);
  assert.deepEqual([view.zoom.id, view.zoom.scale, state().scale, view.step], ['mund', 3, 3, 'kauen']);
  await finish();
  assert.deepEqual([view.zoom.id, view.zoom.scale, view.step], ['speiseroehre', 3, 'schlucken']);
});
test('back during an enlarged journey returns to real size and the journey goes on', () => {
  const { c, view, state } = setup();
  c.process();
  c.zoomBy(3);
  c.back();
  assert.deepEqual([view.zoom.scale, state().running], [1, true]);
  c.back();
  assert.equal(state().running, false);
});
test('after the journey, or when a part is tapped, nothing stays enlarged', async () => {
  const { c, view, state, finish } = setup();
  c.process();
  for (let i = 0; i < theme.steps.length; i++) { c.zoomBy(3); await finish(); }
  assert.deepEqual([view.step, view.zoom.scale, state().canZoom], [null, 1, false]);
  c.process();
  c.zoomBy(3);
  c.tap('magen');
  assert.deepEqual([view.zoom.scale, view.zoom.id], [1, 'magen']);
});
