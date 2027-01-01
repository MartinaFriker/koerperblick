import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createController } from '../js/controller.js';

const theme = JSON.parse(readFileSync(new URL('../content/verdauung.json', import.meta.url), 'utf8'));
const tick = () => new Promise(r => setTimeout(r));
function setup(level = 'einfach', options = {}) {
  const said = [], loud = [], view = { select(id) { this.selected = id; }, setZoom(z) { this.zoom = z; }, setStep(s) { this.step = s?.id ?? null; }, setOpen(id) { this.open = id; }, setFood(id) { this.food = id; } };
  let end = null;
  const voice = {
    say(key, text, o = {}) { voice.stop(); said.push(key); if (!o.silent) loud.push(key); return new Promise(r => { end = r; }); },
    stop() { const e = end; end = null; e?.('stopped'); }, pause() { voice.held = true; }, resume() { voice.held = false; }, progress: () => 0,
  };
  let state;
  const c = createController({ view, voice, theme, level, place: 'bildschirm', ...options, onChange: s => { state = s; } });
  c.close();
  return { c, said, loud, view, voice, state: () => state, finish: async () => { const e = end; end = null; e?.('done'); await tick(); } };
}
const journeyEnd = async ({ finish }) => { for (let i = 0; i < theme.steps.length; i++) await finish(); };

// --- parts ---
test('tapping a part shows its name and explanation at once, silently', () => {
  const { c, said, view, state } = setup('mittel');
  c.tap('leber');
  assert.deepEqual([said, view.selected, state().name], [[], 'leber', 'Leber']);
  assert.match(state().caption, /Gallensaft/);
});
test('the loudspeaker reads what is shown, as often as wanted', async () => {
  const { c, loud, state, finish } = setup('mittel');
  c.tap('leber');
  c.speak();
  assert.deepEqual([loud, state().speaking], [['teil-leber-mittel'], true]);
  await finish();
  assert.equal(state().speaking, false);
  assert.match(state().caption, /Gallensaft/, 'stays readable afterwards');
  c.speak();
  assert.equal(loud.length, 2);
});
test('choosing another part stops the reading', async () => {
  const { c, state } = setup();
  c.tap('magen');
  c.speak();
  c.tap('mund');
  await tick();
  assert.deepEqual([state().speaking, state().name], [false, 'Mund']);
});
test('with nothing chosen there is a hint, which can be read aloud too', () => {
  const { c, loud, state } = setup();
  assert.equal(state().caption, theme.ui['bereit-bildschirm']);
  c.speak();
  assert.deepEqual(loud, ['ui-bereit-bildschirm']);
  c.tap('magen');
  c.tap(null);
  assert.deepEqual([state().selected, state().caption], [null, theme.ui['bereit-bildschirm']]);
});

// --- zoom and looking inside ---
test('zooming, then back: first real size, then no selection', () => {
  const { c, view, state } = setup();
  c.tap('magen');
  c.zoomBy(2);
  assert.equal(view.zoom.scale, 2);
  c.back();
  assert.deepEqual([view.zoom.scale, view.selected, state().canBack], [1, 'magen', true]);
  c.back();
  assert.deepEqual([view.selected, state().canBack], [null, false]);
});
test('looking inside: only hollow parts, enlarged, closed again by choosing something else', () => {
  const { c, view, state } = setup('mittel');
  c.tap('leber');
  c.toggleOpen();
  assert.deepEqual([state().canOpen, state().open], [false, false]);
  c.tap('magen');
  c.toggleOpen();
  assert.deepEqual([state().open, view.open], [true, 'magen']);
  assert.ok(view.zoom.scale >= 2);
  c.tap('duenndarm');
  assert.deepEqual([state().open, view.open], [false, null]);
});
test('closing an organ brings back the size it had before', () => {
  const { c, view } = setup();
  c.tap('magen');
  c.toggleOpen();
  c.toggleOpen();
  assert.ok(Math.abs(view.zoom.scale - 1) < 1e-9);
  c.zoomBy(1.5);
  c.toggleOpen();
  c.toggleOpen();
  assert.ok(Math.abs(view.zoom.scale - 1.5) < 1e-9);
});
test('back closes the organ and returns to real size', () => {
  const { c, view, state } = setup();
  c.tap('magen');
  c.toggleOpen();
  c.back();
  assert.deepEqual([state().open, view.zoom.scale, state().selected], [false, 1, 'magen']);
});

// --- food and journey ---
test('offering food asks for it; giving some starts the journey, told by itself', async () => {
  const { c, loud, view, state, finish } = setup();
  c.tap('magen');
  c.offer();
  assert.deepEqual([state().feeding, state().selected, loud.at(-1), state().caption], [true, null, 'ui-essen-bildschirm', theme.ui['essen-bildschirm']]);
  c.give('apfel');
  assert.deepEqual([state().feeding, view.food, view.step, state().running, state().step, state().name], [false, 'apfel', 'kauen', true, 0, 'Kauen']);
  await finish();
  assert.deepEqual([view.step, state().step, loud.at(-1)], ['schlucken', 1, 'schritt-schlucken-einfach']);
});
test('food can be put away again', () => {
  const { c, state } = setup();
  c.offer();
  c.back();
  assert.deepEqual([state().feeding, state().running, state().caption], [false, false, theme.ui['bereit-bildschirm']]);
});
test('a tap beside the figure does not end the journey', () => {
  const { c, view, state } = setup();
  c.give('apfel');
  c.tap(null);
  assert.deepEqual([state().running, view.step], [true, 'kauen']);
});
test('tapping a part during the journey explains it, then the journey goes on with the same food', async () => {
  const { c, said, view, state, finish } = setup();
  c.give('apfel');
  await finish();
  c.zoomBy(2);
  c.tap('magen');
  await tick();
  assert.deepEqual([state().running, state().held, state().step, state().name, view.step, view.zoom.scale], [false, true, 1, 'Magen', null, 1]);
  c.tap(null);
  assert.deepEqual([state().held, state().selected], [true, null]);
  c.togglePause();
  assert.deepEqual([state().running, state().held, view.step, view.food, said.at(-1)], [true, false, 'schlucken', 'apfel', 'schritt-schlucken-einfach']);
});
test('back during the waiting journey: first the part, then the journey is over', () => {
  const { c, state } = setup();
  c.give('apfel');
  c.tap('magen');
  c.back();
  assert.deepEqual([state().selected, state().held], [null, true]);
  c.back();
  assert.deepEqual([state().held, state().step, state().canBack], [false, null, false]);
});
test('any step of the journey can be chosen, and the size stays', async () => {
  const { c, view, state } = setup();
  c.goTo(2);
  assert.equal(state().running, false, 'not without a journey');
  c.give('brot');
  c.zoomBy(3);
  c.goTo(2);
  await tick();
  assert.deepEqual([view.step, state().step, state().running, view.zoom.scale, view.food], ['magen', 2, true, 3, 'brot']);
  c.tap('mund');
  c.goTo(4);
  assert.deepEqual([view.step, state().selected, state().held], ['dickdarm', null, false]);
});
test('the loudspeaker repeats the current step; the journey goes on from there', async () => {
  const { c, said, view, finish } = setup();
  c.give('apfel');
  await finish();
  c.speak();
  await tick();
  assert.deepEqual(said.slice(-2), ['schritt-schlucken-einfach', 'schritt-schlucken-einfach']);
  await finish();
  assert.equal(view.step, 'magen');
});
test('the journey ends with a closing line and can be seen again with the same food', async () => {
  const s = setup(), { c, loud, view, state } = s;
  assert.equal(state().canAgain, false);
  c.again();
  assert.equal(state().running, false, 'nothing to repeat yet');
  c.give('apfel');
  await journeyEnd(s);
  assert.deepEqual([view.step, state().running, state().finished, state().caption, loud.at(-1), state().canAgain, state().canBack], [null, false, true, theme.ui.ende, 'ui-ende', true, true]);
  c.again();
  assert.deepEqual([view.step, view.food, state().finished], ['kauen', 'apfel', false]);
  await journeyEnd(s);
  c.back();
  assert.deepEqual([state().finished, state().canAgain, state().caption], [false, false, theme.ui['bereit-bildschirm']]);
});
test('the journey can be enlarged, and stays so from organ to organ', async () => {
  const { c, view, state, finish } = setup();
  assert.equal(state().canZoom, false);
  c.give(null);
  c.zoomBy(3);
  assert.deepEqual([view.zoom.id, view.zoom.scale, state().scale], ['mund', 3, 3]);
  await finish();
  assert.deepEqual([view.zoom.id, view.zoom.scale, view.step], ['speiseroehre', 3, 'schlucken']);
  c.back();
  assert.deepEqual([view.zoom.scale, state().running], [1, true]);
  c.back();
  assert.equal(state().running, false);
});
test('after the journey, or on leaving, nothing stays enlarged', async () => {
  const s = setup(), { c, view, state } = s;
  c.give(null);
  c.zoomBy(3);
  await journeyEnd(s);
  assert.deepEqual([view.step, view.zoom.scale, state().canZoom], [null, 1, false]);
  c.tap('magen');
  c.zoomBy(3);
  c.close();
  assert.deepEqual([view.zoom.scale, view.selected, view.step], [1, null, null]);
});

// --- sound and pause ---
test('reading only on demand: the journey is quiet, the loudspeaker still reads', async () => {
  const { c, said, loud, finish } = setup('einfach', { aloud: false });
  c.offer();
  c.give('apfel');
  await finish();
  assert.deepEqual([loud, said.at(-1)], [[], 'schritt-schlucken-einfach']);
  c.speak();
  await tick();
  assert.deepEqual(loud, ['schritt-schlucken-einfach']);
});
test('pause and go on, only while something is spoken', async () => {
  const { c, voice, state, finish } = setup();
  c.togglePause();
  assert.equal(state().paused, false);
  c.give(null);
  c.togglePause();
  assert.deepEqual([voice.held, state().paused], [true, true]);
  c.togglePause();
  assert.deepEqual([voice.held, state().paused], [false, false]);
  c.back();
  c.tap('magen');
  c.speak();
  c.togglePause();
  assert.equal(state().paused, true);
  c.togglePause();
  await finish();
  assert.equal(state().speaking, false);
});
test('hold (app hidden, headset off) pauses once and never resumes by itself', () => {
  const { c, voice, state } = setup();
  c.hold();
  c.give(null);
  c.hold();
  c.hold();
  assert.deepEqual([voice.held, state().paused, state().running], [true, true, true]);
  c.togglePause();
  c.tap('magen');
  c.hold();
  assert.deepEqual([state().held, state().running], [true, false], 'a waiting journey keeps waiting');
});
