// Service worker (module): makes the app work offline and installable.
// Bump VERSION on every change to the app's files.
import { voiceLines, voiceFile } from './js/content.js';
import { VOICES } from './js/settings.js';

const VERSION = 'v15';
const APP_PREFIX = 'koerperblick-app-';
const APP_CACHE = APP_PREFIX + VERSION;
// The body detection is large and only needed with the camera: kept from its first use on.
const CAMERA_PREFIX = 'koerperblick-kamera-';
const CAMERA_CACHE = CAMERA_PREFIX + '1.5.0'; // version of vendor/mediapipe
const OLD_LIB_CACHE = 'koerperblick-libs'; // up to v5 the 3D library came from another server
const APP_FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css', 'content/verdauung.json',
  'js/start.js', 'js/settings.js', 'js/messages.js', 'js/framing.js', 'js/scene.js', 'js/body.js', 'js/labels.js', 'js/food.js', 'js/blood.js', 'js/blood-view.js', 'js/food-models.js', 'js/smooth.js', 'js/pictos.js', 'js/fit.js',
  'js/zoom.js', 'js/sequence.js', 'js/audio.js', 'js/content.js', 'js/controller.js', 'js/flat.js', 'js/camera/pose-fit.js', 'js/camera/detector.js', 'js/camera/loading.js', 'js/camera/live.js', 'js/camera/holder.js',
  'js/xr/session.js', 'js/xr/board.js', 'js/xr/fit-flow.js', 'js/xr/panel.js', 'js/xr/meal.js', 'js/xr/pointer.js',
  'assets/verdauung.glb', 'assets/verdauung-path.json', 'assets/figur.glb', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon.svg',
  'vendor/three/build/three.module.min.js', 'vendor/three/examples/jsm/loaders/GLTFLoader.js', 'vendor/three/examples/jsm/utils/BufferGeometryUtils.js',
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const app = await caches.open(APP_CACHE);
    await app.addAll(APP_FILES.map(u => new Request(u, { cache: 'reload' })));
    // A missing recording must not keep the app from working offline.
    const theme = await (await app.match('content/verdauung.json')).json();
    await Promise.allSettled(VOICES.flatMap(v => voiceLines(theme).map(l => voiceFile(v, l.key))).map(f => app.add(f)));
    await self.skipWaiting();
  })());
});

// All apps share one web address and one cache storage: delete only this app's old versions.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if ((key.startsWith(APP_PREFIX) && key !== APP_CACHE) || (key.startsWith(CAMERA_PREFIX) && key !== CAMERA_CACHE) || key === OLD_LIB_CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin && url.pathname.includes('/vendor/mediapipe/')) {
    event.respondWith((async () => {
      const cache = await caches.open(CAMERA_CACHE), kept = await cache.match(request.url);
      if (kept) return kept;
      const answer = await fetch(request);
      if (answer.ok) event.waitUntil(cache.put(request.url, answer.clone()).catch(() => {})); // no room: works online only
      return answer;
    })());
  } else if (url.origin === self.location.origin) {
    event.respondWith((async () => await caches.match(request, { cacheName: APP_CACHE, ignoreSearch: true }) ?? fetch(request))());
  }
});
