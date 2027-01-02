import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PICTOS, pictoSvg } from '../js/pictos.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('every button on the screen and in the headset has a picto', () => {
  const html = [...read('index.html').matchAll(/data-picto="([^"]+)"/g)].map(m => m[1]);
  const panel = [...read('js/xr/session.js').matchAll(/\bdo: '([^']+)'/g)].map(m => m[1]);
  assert.ok(html.length >= 14 && panel.length >= 20, `${html.length} ${panel.length}`);
  for (const name of [...html, ...panel, 'weiterspielen', 'close', 'apfel', 'brot', 'banane']) assert.ok(PICTOS[name], name);
});
test('pictos are complete drawings', () => {
  for (const [name, shapes] of Object.entries(PICTOS)) {
    assert.ok(shapes.length > 0, name);
    for (const s of shapes) assert.ok(s.d.startsWith('M') && (s.fill || s.line), name);
  }
  for (const [yes, no] of [['brille', 'keinebrille'], ['mensch', 'keinmensch']]) assert.deepEqual(PICTOS[no].slice(0, PICTOS[yes].length), PICTOS[yes], 'the same picture, crossed out');
  assert.match(pictoSvg('speak'), /^<svg[^>]+aria-hidden="true".*<path .*<\/svg>$/);
});
