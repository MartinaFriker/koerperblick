import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSettings, serializeSettings, LEVELS, VIEWS } from '../js/settings.js';

const DEFAULTS = { level: 'einfach', theme: 'verdauung', view: 'bildschirm', sound: 'auto' };

test('defaults without a query', () => assert.deepEqual(parseSettings(''), DEFAULTS));
test('reads level and view', () => {
  assert.deepEqual(parseSettings('?level=genau&view=person'), { ...DEFAULTS, level: 'genau', view: 'person' });
});
test('invalid values fall back to the defaults', () => {
  assert.deepEqual(parseSettings('?level=xyz&view=&theme=foo'), DEFAULTS);
  assert.deepEqual(parseSettings('?level=__proto__'), DEFAULTS);
});
test('round trip for every combination', () => {
  for (const level of LEVELS) for (const view of VIEWS) for (const sound of ['auto', 'knopf']) {
    const s = { ...DEFAULTS, level, view, sound };
    assert.deepEqual(parseSettings('?' + serializeSettings(s)), s);
  }
});
