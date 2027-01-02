import test from 'node:test';
import assert from 'node:assert/strict';
import { startError, cameraError, headsetAddress } from '../js/messages.js';

test('each reason for a failed start has its own message with a next step', () => {
  const e = (name, message = '') => Object.assign(new Error(message), { name });
  const texts = [e('NotAllowedError'), e('NotSupportedError'), new Error('Error creating WebGL context.'), new Error('x')].map(startError);
  assert.equal(new Set(texts).size, 4);
  assert.match(texts[0], /erlaube/i);
  assert.match(texts[2], /3D/);
  for (const t of texts) assert.ok(!t.includes('ß'));
});
test('the address for the headset keeps the choice and stays short', () => {
  const at = { host: 'x.ch', pathname: '/k/' };
  assert.equal(headsetAddress(at, { level: 'genau', view: 'person', sound: 'auto', theme: 'verdauung', voice: 'thorsten' }), 'x.ch/k/?level=genau');
  assert.equal(headsetAddress(at, { level: 'einfach', view: 'person', sound: 'auto', theme: 'verdauung', voice: 'thorsten' }), 'x.ch/k/');
  assert.equal(headsetAddress(at, { level: 'einfach', view: 'figur', sound: 'knopf', theme: 'verdauung', voice: 'kerstin' }), 'x.ch/k/?view=figur&sound=knopf&voice=kerstin');
});
test('each problem with the camera says what to do', () => {
  const texts = ['NotAllowedError', 'NotFoundError', 'NotReadableError', 'NotSupportedError', 'x'].map(name => cameraError({ name }));
  assert.equal(new Set(texts).size, 5);
  assert.match(texts[0], /Erlaube/);
  assert.match(cameraError({ name: 'Error', message: 'Error creating WebGL context.' }), /3D/);
  for (const t of texts) assert.ok(!t.includes('ß') && !/Brille/.test(t), t);
});
