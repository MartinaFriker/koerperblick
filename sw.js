// Service worker (module): makes the app work offline and installable.
// Bump VERSION on every change to the app's files.
import { voiceLines } from './js/content.js';

const VERSION = 'v5';
const APP_PREFIX = 'koerperblick-app-';
const APP_CACHE = APP_PREFIX + VERSION;
const LIB_CACHE = 'koerperblick-libs';
const VOICE_FOLDER = 'assets/voice/platzhalter/';
const THREE = 'https://cdn.jsdelivr.net/npm/three@0.169.0/';
const LIB_FILES = [
  THREE + 'build/three.module.min.js',
  THREE + 'examples/jsm/loaders/GLTFLoader.js',
  THREE + 'examples/jsm/utils/BufferGeometryUtils.js',
];
const APP_FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css', 'content/verdauung.json',
  'js/start.js', 'js/settings.js', 'js/messages.js', 'js/framing.js', 'js/scene.js', 'js/body.js', 'js/labels.js', 'js/food.js', 'js/blood.js', 'js/blood-view.js', 'js/food-models.js', 'js/smooth.js', 'js/pictos.js', 'js/fit.js',
  'js/zoom.js', 'js/sequence.js', 'js/audio.js', 'js/content.js', 'js/controller.js', 'js/flat.js',
  'js/xr/session.js', 'js/xr/board.js', 'js/xr/fit-flow.js', 'js/xr/panel.js', 'js/xr/meal.js', 'js/xr/pointer.js',
  'assets/verdauung.glb', 'assets/verdauung-path.json', 'assets/figur.glb', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon.svg',
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const app = await caches.open(APP_CACHE);
    await app.addAll(APP_FILES.map(u => new Request(u, { cache: 'reload' })));
    // Recordings may be incomplete while the voice is being produced.
    const theme = await (await app.match('content/verdauung.json')).json();
    await Promise.allSettled(voiceLines(theme).map(l => app.add(`${VOICE_FOLDER}${l.key}.m4a`)));
    const libs = await caches.open(LIB_CACHE);
    await Promise.allSettled(LIB_FILES.map(async url => { if (!await libs.match(url)) await libs.add(url); }));
    await self.skipWaiting();
  })());
});

// All apps share one web address and one cache storage: delete only this app's old versions.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(APP_PREFIX) && key !== APP_CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.hostname === 'cdn.jsdelivr.net') { // pinned versions: save once
    event.respondWith((async () => {
      const cache = await caches.open(LIB_CACHE);
      const hit = await cache.match(request);
      if (hit) return hit;
      const response = await fetch(request);
      if (response.ok) cache.put(request, response.clone());
      return response;
    })());
  } else if (url.origin === self.location.origin) {
    event.respondWith((async () => await caches.match(request, { cacheName: APP_CACHE, ignoreSearch: true }) ?? fetch(request))());
  }
});
