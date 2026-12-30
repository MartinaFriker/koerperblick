import test from 'node:test';
import assert from 'node:assert/strict';
import { createVoice, readingTime } from '../js/audio.js';

const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));
// Small stand-in for an AudioContext: sources end only when the test says so.
function fakeContext() {
  const sources = [];
  return {
    sources, currentTime: 0, state: 'running', destination: {},
    suspend() { this.state = 'suspended'; return Promise.resolve(); },
    resume() { this.state = 'running'; return Promise.resolve(); },
    createBufferSource() {
      const s = { connect() {}, start() { s.playing = true; }, stop() { s.playing = false; s.onended?.(); }, playing: false };
      sources.push(s);
      return s;
    },
  };
}
const loads = async () => ({ duration: 4 });

test('reading time: 0.4 s per word, at least 2 s', () => {
  assert.equal(readingTime('eins zwei drei vier fünf sechs sieben acht neun zehn'), 4);
  assert.equal(readingTime('Magen'), 2);
});

test('says a line and reports when it is done', async () => {
  const ctx = fakeContext(), v = createVoice(ctx, loads);
  const p = v.say('name-magen', 'Magen');
  await tick();
  assert.ok(ctx.sources[0].playing);
  ctx.currentTime = 1;
  assert.equal(v.progress(), 0.25);
  ctx.sources[0].onended();
  assert.equal(await p, 'done');
});

test('quick taps: only the newest line is heard', async () => {
  const ctx = fakeContext(), v = createVoice(ctx, loads);
  const all = ['a', 'b', 'c'].map(k => v.say(k, k));
  await tick();
  assert.deepEqual(await Promise.all(all.slice(0, 2)), ['stopped', 'stopped']);
  assert.equal(ctx.sources.filter(s => s.playing).length, 1);
  const d = v.say('d', 'd');
  assert.equal(await all[2], 'stopped');
  await tick();
  assert.equal(ctx.sources.filter(s => s.playing).length, 1);
  v.stop();
  assert.equal(await d, 'stopped');
});

test('a missing or broken file still ends after the reading time', async () => {
  for (const load of [async () => null, async () => { throw new Error('404'); }]) {
    const v = createVoice(fakeContext(), load, { secondsPerWord: 0.01, minimum: 0.03 });
    const start = Date.now();
    assert.equal(await v.say('x', 'ein zwei'), 'done');
    assert.ok(Date.now() - start >= 25);
  }
});

test('pause also holds the reading time', async () => {
  const v = createVoice(fakeContext(), async () => null, { secondsPerWord: 0.01, minimum: 0.05 });
  let done = false;
  v.say('x', 'x').then(() => { done = true; });
  await tick(10);
  v.pause();
  await tick(90);
  assert.equal(done, false);
  v.resume();
  await tick(80);
  assert.equal(done, true);
});

test('a new line after a pause is audible again', async () => {
  const ctx = fakeContext(), v = createVoice(ctx, loads);
  v.say('a', 'a');
  await tick();
  v.pause();
  assert.equal(ctx.state, 'suspended');
  v.say('b', 'b');
  assert.equal(ctx.state, 'running');
});
test('a short line can be given more time, which pausing also holds', async () => {
  const ctx = fakeContext(), v = createVoice(ctx, async () => ({ duration: 0.02 }));
  let result = null;
  v.say('a', 'a', { least: 0.1 }).then(r => { result = r; });
  await tick();
  ctx.currentTime = 0.02;
  assert.ok(Math.abs(v.progress() - 0.2) < 0.01);
  ctx.sources[0].onended();
  await tick(20);
  assert.equal(result, null);
  assert.ok(v.progress() >= 0.2 && v.progress() < 1);
  v.pause();
  await tick(120);
  assert.equal(result, null);
  v.resume();
  await tick(110);
  assert.equal(result, 'done');
});
