import test from 'node:test';
import assert from 'node:assert/strict';
import { createSequence } from '../js/sequence.js';

const tick = () => new Promise(r => setTimeout(r));
const STEPS = ['eins', 'zwei', 'drei'].map(id => ({ id, text: { einfach: `Text ${id}` } }));
function setup() {
  const said = [], seen = [];
  let end = () => {};
  const voice = {
    paused: 0,
    say: (key, text) => { end('stopped'); said.push([key, text]); return new Promise(r => { end = r; }); },
    stop: () => end('stopped'), pause: () => { voice.paused++; }, resume: () => { voice.paused--; }, progress: () => 0.5,
  };
  const seq = createSequence(STEPS, 'einfach', voice);
  seq.onStep(s => seen.push(s?.id ?? null));
  return { said, seen, seq, voice, finish: async () => { end('done'); await tick(); }, interrupt: async () => { end('stopped'); await tick(); } };
}

test('steps run one after the other and then end', async () => {
  const { said, seen, seq, finish } = setup();
  seq.start();
  assert.deepEqual(said, [['schritt-eins-einfach', 'Text eins']]);
  assert.deepEqual([seq.progress().step.id, seq.progress().t], ['eins', 0.5]);
  await finish(); await finish(); await finish();
  assert.deepEqual(seen, ['eins', 'zwei', 'drei', null]);
  assert.equal(seq.progress(), null);
});

test('stopping means no further step', async () => {
  const { said, seen, seq, finish } = setup();
  seq.start();
  await finish();
  seq.stop();
  await tick();
  assert.equal(said.length, 2);
  assert.equal(seen.at(-1), null);
});

test('being interrupted by another announcement ends the sequence', async () => {
  const { said, seen, seq, interrupt } = setup();
  seq.start();
  await interrupt();
  assert.equal(said.length, 1);
  assert.deepEqual(seen, ['eins', null]);
  assert.equal(seq.progress(), null);
});

test('starting again restarts at the first step without a second run', async () => {
  const { said, seen, seq, finish } = setup();
  seq.start();
  await finish();
  seq.start();
  await tick();
  assert.equal(seq.progress().step.id, 'eins');
  await finish();
  assert.deepEqual(said.map(s => s[0].split('-')[1]), ['eins', 'zwei', 'eins', 'zwei']);
  assert.equal(seq.progress().step.id, 'zwei');
  assert.equal(seen.at(-1), 'zwei');
});

test('pause and resume; only while running', () => {
  const { seq, voice } = setup();
  seq.pause();
  assert.equal(voice.paused, 0);
  seq.start();
  seq.pause(); seq.pause();
  assert.deepEqual([voice.paused, seq.paused], [1, true]);
  seq.resume();
  assert.deepEqual([voice.paused, seq.paused], [0, false]);
});
test('every step gets at least seven seconds, so the food can be followed', () => {
  let options;
  const seq = createSequence(STEPS, 'einfach', { say: (k, t, o) => { options = o; return new Promise(() => {}); }, stop() {}, progress: () => 0 });
  seq.start();
  assert.equal(options.least, 7);
  const long = createSequence([{ ...STEPS[0], id: 'duenndarm' }], 'einfach', { say: (k, t, o) => { options = o; return new Promise(() => {}); }, stop() {}, progress: () => 0 });
  long.start();
  assert.equal(options.least, 12, 'the long small bowel needs more');
});
test('starting at a later step: for the step track and for going on', async () => {
  const { said, seen, seq, finish } = setup();
  seq.start(1);
  assert.deepEqual([seq.index, said[0][0]], [1, 'schritt-zwei-einfach']);
  seq.start(2);
  await tick();
  assert.deepEqual([seen, seq.index], [['zwei', 'drei'], 2]);
  await finish();
  assert.deepEqual([seen.at(-1), seq.index], [null, -1]);
});
test('tells a real end from being stopped', async () => {
  const { seq, finish } = setup();
  const ends = [];
  seq.onStep((s, done) => { if (!s) ends.push(done); });
  seq.start(2);
  seq.stop();
  seq.start(2);
  await finish();
  assert.deepEqual(ends, [false, true]);
});
test('a quiet journey, in which one step can still be read aloud', async () => {
  const quiet = [];
  let end;
  const seq = createSequence(STEPS, 'einfach', { say: (k, t, o) => { quiet.push(o.silent); return new Promise(r => { end = r; }); }, stop() {}, progress: () => 0 }, { silent: true });
  seq.start();
  seq.start(0, { aloud: true });
  end('done');
  await tick();
  assert.deepEqual(quiet, [true, false, true]);
});
