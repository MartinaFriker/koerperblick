import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSettings, serializeSettings, LEVELS, VIEWS, VOICES } from '../js/settings.js';

const DEFAULTS = { level: 'einfach', theme: 'verdauung', view: 'bildschirm', sound: 'auto', voice: 'thorsten' };

test('defaults without a query', () => assert.deepEqual(parseSettings(''), DEFAULTS));
test('reads level and view', () => {
  assert.deepEqual(parseSettings('?level=genau&view=person'), { ...DEFAULTS, level: 'genau', view: 'person' });
});
test('invalid values fall back to the defaults', () => {
  assert.deepEqual(parseSettings('?level=xyz&view=&theme=foo'), DEFAULTS);
  assert.deepEqual(parseSettings('?level=__proto__'), DEFAULTS);
});
test('round trip for every combination', () => {
  for (const level of LEVELS) for (const view of VIEWS) for (const sound of ['auto', 'knopf']) for (const voice of VOICES) {
    const s = { ...DEFAULTS, level, view, sound, voice };
    assert.deepEqual(parseSettings('?' + serializeSettings(s)), s);
  }
});
test('the start page offers every view, with and without a real person', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.deepEqual([...html.matchAll(/name="view" value="([^"]+)"/g)].map(m => m[1]).sort(), [...VIEWS].sort());
  assert.ok(VIEWS.includes('kamera'));
});
