import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { bestDelegate, smallSize, loadFiles, PROGRAM, MODEL } from '../js/camera/loading.js';

test('Safari and every browser on iPhone and iPad detect without the graphics chip', () => {
  const webkit = 'AppleWebKit/605.1.15 (KHTML, like Gecko)';
  for (const ua of [
    `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${webkit} Version/26.0 Mobile/15E148 Safari/604.1`,
    `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${webkit} CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`,
    `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${webkit} Version/26.0 Safari/605.1.15`, // also an iPad
  ]) assert.equal(bestDelegate(ua), 'CPU', ua);
  for (const ua of [
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; rv:140.0) Gecko/20100101 Firefox/140.0',
  ]) assert.equal(bestDelegate(ua), 'GPU', ua);
});

test('files are loaded together, the progress rises to 1 and the content is complete', async () => {
  const content = { a: [[1, 2], [3]], b: [[4, 5, 6]] }, seen = [];
  const fetcher = async url => new Response(new ReadableStream({ start(c) { for (const part of content[url]) c.enqueue(new Uint8Array(part)); c.close(); } }));
  const got = await loadFiles([{ url: 'a', size: 3 }, { url: 'b', size: 3 }], p => seen.push(p), fetcher);
  assert.deepEqual(got.map(g => [...g]), [[1, 2, 3], [4, 5, 6]]);
  assert.equal(seen.at(-1), 1);
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i] >= seen[i - 1]);
});

test('a missing file is an error and not taken for content', async () => {
  await assert.rejects(loadFiles([{ url: 'x', size: 1 }], () => {}, async () => new Response('no', { status: 404 })), /404/);
});

test('the sizes for the progress are those of the real files', () => {
  for (const f of [PROGRAM, MODEL]) assert.equal(statSync(new URL(`../vendor/mediapipe/${f.name}`, import.meta.url)).size, f.size, f.name);
});

test('for the processor the picture is made smaller, with the same shape', () => {
  assert.deepEqual(smallSize(720, 1280), [270, 480]);
  assert.deepEqual(smallSize(1280, 720), [480, 270]);
  assert.deepEqual(smallSize(320, 240), [320, 240]); // never larger
});
