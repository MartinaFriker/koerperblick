import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const text = f => readFileSync(new URL(f, ROOT), 'utf8');
const scripts = readdirSync(new URL('js/', ROOT), { recursive: true }).filter(f => f.endsWith('.js')).map(f => 'js/' + f);

test('the app loads nothing from other servers', () => {
  for (const f of ['index.html', 'sw.js', 'css/style.css', ...scripts]) {
    assert.doesNotMatch(text(f), /(src|from|import\(|url\(|fetch\(|=|:)\s*['"(]*https?:\/\/(?!creativecommons\.org|www\.apache\.org|diklusion-werkzeugbox\.ch)/, f);
    assert.doesNotMatch(text(f), /jsdelivr|unpkg|googleapis/, f);
  }
});

test('every file kept for offline use exists, the 3D library included', () => {
  const list = [...text('sw.js').split('APP_FILES = [')[1].split('];')[0].matchAll(/'([^']+)'/g)].map(m => m[1]);
  for (const f of list) assert.ok(existsSync(new URL(f, ROOT)), f);
  for (const f of Object.values(JSON.parse(text('index.html').match(/importmap">([^<]+)</)[1]).imports)) if (f.endsWith('.js')) assert.ok(list.includes(f.replace('./', '')), f);
  assert.ok(list.includes('vendor/three/examples/jsm/loaders/GLTFLoader.js'));
  for (const f of scripts) if (!f.endsWith('emulate.js')) assert.ok(list.includes(f), `${f} is missing in sw.js`);
});

test('the start page links to the imprint', () => {
  assert.match(text('index.html'), /href="https:\/\/diklusion-werkzeugbox\.ch\/impressum\.html"/);
});

test('the body detection sends no usage reports and the camera page may only talk to its own server', () => {
  const code = text('vendor/mediapipe/vision_bundle.mjs');
  assert.doesNotMatch(code, /(?<!type\.)googleapis|gstatic|setInterval/); // type.googleapis.com is the name of a data type
  assert.doesNotMatch(text('vendor/mediapipe/vision_wasm_internal.js'), /googleapis|gstatic|sendBeacon/);
  for (const f of ['LICENSE', 'NOTICE']) assert.ok(existsSync(new URL(`vendor/mediapipe/${f}`, ROOT)), f);
  assert.match(text('index.html'), /Content-Security-Policy" content="[^"]*connect-src 'self'/);
});
