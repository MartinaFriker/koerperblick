import test from 'node:test';
import assert from 'node:assert/strict';
import { createVoice, readingTime, germanVoice, createDeviceVoice } from '../js/audio.js';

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

// Stand-in for the voice built into the device.
function fakeDevice(ready = true) {
  const d = { log: [], ready, speak(text, done) { d.log.push(text); d.done = done; }, stop() { d.log.push('stop'); }, pause() { d.log.push('pause'); }, resume() { d.log.push('resume'); } };
  return d;
}
const none = async () => null;
const quick = { secondsPerWord: 0.02, minimum: 0.05 };

test('without a recording the device speaks; the line ends when it has finished', async () => {
  const device = fakeDevice(), v = createVoice(fakeContext(), none, { ...quick, device });
  let result = null;
  v.say('a', 'Magen').then(r => { result = r; });
  await tick(120);
  assert.deepEqual([device.log, result], [['Magen'], null], 'waits although the reading time is over');
  device.done(true);
  await tick(5);
  assert.equal(result, 'done');
});
test('speech that ends early still gives the line its shortest time', async () => {
  const device = fakeDevice(), v = createVoice(fakeContext(), none, { ...quick, device });
  let result = null;
  v.say('a', 'Magen', { least: 0.1 }).then(r => { result = r; });
  await tick(20);
  device.done(true);
  await tick(20);
  assert.equal(result, null);
  await tick(90);
  assert.equal(result, 'done');
});
test('if the device cannot speak, the reading time counts', async () => {
  const device = fakeDevice(), v = createVoice(fakeContext(), none, { ...quick, device });
  let result = null;
  v.say('a', 'Magen').then(r => { result = r; });
  await tick(5);
  device.done(false);
  await tick(5);
  assert.equal(result, null);
  await tick(70);
  assert.equal(result, 'done');
});
test('a recording is preferred; stop, pause and resume reach the device', async () => {
  const device = fakeDevice();
  const a = createVoice(fakeContext(), loads, { device });
  a.say('a', 'Magen');
  await tick();
  assert.deepEqual(device.log, []);
  const v = createVoice(fakeContext(), none, { ...quick, device });
  const p = v.say('a', 'Magen');
  await tick();
  v.pause();
  v.resume();
  const old = device.done;
  v.stop();
  assert.equal(await p, 'stopped');
  assert.deepEqual(device.log, ['Magen', 'pause', 'resume', 'stop']);
  let next = null;
  v.say('b', 'Leber').then(r => { next = r; });
  await tick();
  old(true); // late news of the stopped line
  await tick(5);
  assert.equal(next, null);
});
test('only a German voice that works on the device itself is used', () => {
  const V = (name, lang, localService = true) => ({ name, lang, localService });
  assert.equal(germanVoice([V('Sam', 'en-US'), V('Netz', 'de-DE', false)]), null);
  assert.equal(germanVoice([V('Anna', 'de-DE'), V('Schweiz', 'de_CH')]).name, 'Schweiz');
  assert.equal(germanVoice([V('Sam', 'en-US'), V('Anna', 'de-DE')]).name, 'Anna');
});

test('the device voice: uses the German voice, reports the end, ignores stopped lines', () => {
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  const synth = { voices: [], log: [], getVoices() { return this.voices; }, speak(u) { this.log.push(u); }, cancel() {}, pause() {}, resume() {} };
  const d = createDeviceVoice(synth);
  assert.equal(d.ready, false);
  synth.voices = [{ name: 'Sam', lang: 'en-US', localService: true }, { name: 'Anna', lang: 'de-DE', localService: true }];
  assert.equal(d.ready, true);
  const ends = [];
  d.speak('Magen', ok => ends.push(ok));
  const first = synth.log.at(-1);
  assert.deepEqual([first.text, first.voice.name, first.lang], ['Magen', 'Anna', 'de-DE']);
  first.onend();
  d.speak('Leber', ok => ends.push(ok));
  const second = synth.log.at(-1);
  d.stop();
  second.onerror();
  assert.deepEqual(ends, [true]);
  assert.equal(createDeviceVoice(null), null);
});
test('a silent line only takes its reading time', async () => {
  const device = fakeDevice(), ctx = fakeContext();
  let loaded = 0;
  const v = createVoice(ctx, async () => { loaded++; return { duration: 4 }; }, { ...quick, device });
  assert.equal(await v.say('a', 'Magen', { silent: true }), 'done');
  assert.deepEqual([loaded, device.log, ctx.sources.length], [0, [], 0]);
});
