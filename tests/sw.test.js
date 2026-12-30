import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const sw = readFileSync(new URL('sw.js', root), 'utf8');
const files = dir => readdirSync(new URL(dir, root), { withFileTypes: true })
  .flatMap(e => (e.isDirectory() ? files(`${dir}${e.name}/`) : e.name.startsWith('.') ? [] : [dir + e.name]));

test('everything the app needs is saved for offline use', () => {
  const needed = ['index.html', 'manifest.webmanifest', ...['js/', 'css/', 'content/', 'icons/', 'assets/'].flatMap(files)
    .filter(f => !f.startsWith('assets/voice/') && f !== 'js/xr/emulate.js')];
  for (const f of needed) assert.ok(sw.includes(`'${f}'`), f);
});
test('only this app\'s old saved files are deleted', () => {
  assert.match(sw, /key\.startsWith\(APP_PREFIX\) && key !== APP_CACHE/);
  assert.match(sw, /APP_PREFIX = 'koerperblick-app-'/);
});
test('the voice folder is the same for playing and for saving', () => {
  const folder = readFileSync(new URL('js/start.js', root), 'utf8').match(/VOICE_FOLDER = '([^']+)'/)[1];
  assert.ok(sw.includes(`VOICE_FOLDER = '${folder}'`));
});
