// Test page: camera, body detection and organs, nothing else. It shows how
// smoothly this runs on a device and how well the organs fit.
import { loadAssets } from '../scene.js';
import { parseSettings } from '../settings.js';
import { pictoSvg } from '../pictos.js';
import { createDetector, openCamera, closeCamera } from './detector.js';
import { poseToPlace, createTracker } from './pose-fit.js';
import { createCameraView } from './view.js';

const $ = id => document.getElementById(id);
const stage = $('stage'), video = stage.querySelector('video');
const query = new URLSearchParams(location.search);
const PAUSE = 25; // ms between two detections, so that drawing stays smooth
const PROBLEMS = {
  NotAllowedError: 'Die Kamera ist nicht erlaubt. Erlaube sie in den Einstellungen des Browsers für diese Seite und tippe nochmals auf «Starten».',
  NotFoundError: 'Dieses Gerät hat keine Kamera.',
  NotReadableError: 'Die Kamera wird gerade von einer anderen App benutzt. Schliesse diese und tippe nochmals.',
  NotSupportedError: 'Dieser Browser gibt die Kamera hier nicht frei. Die Adresse muss mit https beginnen.',
};
function showMessage(text) { $('message').hidden = !text; $('message').querySelector('p').textContent = text; }

let assets, detector, view, tracker = createTracker(), place = null, facing = 'environment', running = false, frozen = false, switching = false;

async function load() {
  $('start').disabled = true;
  $('start').textContent = 'Lädt …';
  try {
    [assets, detector] = await Promise.all([loadAssets('verdauung'), createDetector({ delegate: query.get('delegate') === 'cpu' ? 'CPU' : 'GPU' })]);
    // The first detection takes long: do it now with an empty picture.
    const empty = document.createElement('canvas');
    empty.width = empty.height = 256;
    empty.getContext('2d').fillRect(0, 0, 256, 256);
    detector.detect(empty, performance.now());
  } catch (e) {
    console.error(e);
    showMessage('Das Laden hat nicht geklappt. Prüfe die Internetverbindung und tippe nochmals.');
  }
  $('start').disabled = false;
  $('start').textContent = assets && detector ? 'Starten' : 'Nochmals laden';
}

function setFrozen(on) {
  frozen = on;
  if (on) video.pause(); else video.play().catch(() => {});
  $('freeze').setAttribute('aria-pressed', on);
  $('freeze').querySelector('span').textContent = on ? 'Kamera weiter' : 'Bild anhalten';
}
async function useCamera(next) {
  if (switching) return;
  switching = true;
  try {
    setFrozen(false);
    const got = await openCamera(video, next);
    facing = next;
    tracker.reset();
    place = null;
    stage.classList.toggle('mirror', got === 'user'); // like a mirror
    view.setMirror(got === 'user');
  } finally { switching = false; }
}

async function start() {
  if (!assets || !detector) { showMessage(''); await load(); return; }
  showMessage('');
  $('home').hidden = true;
  stage.hidden = false;
  if (!view) {
    view = createCameraView({ assets, level: parseSettings(location.search).level, stage, calm: matchMedia('(prefers-reduced-motion: reduce)').matches });
    video.after(view.canvas);
  }
  view.size();
  try { await useCamera(facing); } catch (e) { console.error(e); stop(); showMessage(PROBLEMS[e.name] ?? 'Die Kamera liess sich nicht starten. Lade die Seite neu und versuche es nochmals.'); return; }
  running = true;
  requestAnimationFrame(loop);
}
function stop() {
  running = false;
  closeCamera(video);
  stage.hidden = true;
  $('home').hidden = false;
}

let before = 0, looked = 0, lastTime = -1, last = 0, frames = 0, looks = 0, cost = 0, since = 0;
function loop(now) {
  if (!running) return;
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - before) / 1000);
  before = now;
  if (!frozen && !switching && video.readyState >= 2 && video.videoWidth && now - looked > PAUSE && video.currentTime !== lastTime) {
    looked = now;
    lastTime = video.currentTime;
    const begin = performance.now(), { landmarks, world } = detector.detect(video, begin);
    cost += performance.now() - begin;
    looks++;
    last = poseToPlace(landmarks, world, { w: video.videoWidth, h: video.videoHeight }, view.stage);
  }
  // While the picture stands still, the body stays where it is.
  if (!frozen) place = tracker.update(dt, last || null);
  $('seek').hidden = $('outline').hidden = !!place;
  $('outline').style.display = place ? 'none' : '';
  $('freeze').disabled = !place && !frozen;
  view.draw(dt, place);
  frames++;
  if (now - since > 1000) {
    const s = (now - since) / 1000;
    $('speed').textContent = `${Math.round(frames / s)} Bilder/s · Erkennung ${Math.round(looks / s)}/s, ${looks ? Math.round(cost / looks) : '–'} ms (${detector.used})`;
    frames = looks = cost = 0;
    since = now;
  }
}

$('leave').innerHTML = pictoSvg('leave');
$('start').addEventListener('click', start);
$('leave').addEventListener('click', stop);
$('freeze').addEventListener('click', () => setFrozen(!frozen));
$('flip').addEventListener('click', () => useCamera(facing === 'user' ? 'environment' : 'user').catch(e => { console.error(e); stop(); showMessage(PROBLEMS[e.name] ?? 'Die andere Kamera liess sich nicht öffnen.'); }));
addEventListener('resize', () => { if (view && running) { view.size(); tracker.reset(); last = null; } });
document.addEventListener('visibilitychange', () => { if (!document.hidden && running && !frozen) video.play().catch(() => {}); });
if (query.has('debug')) window.kamera = { get place() { return place; }, get view() { return view; }, get last() { return last; } };
load();
