// Start page: choose level and view, then start on the screen or in the headset.
import { parseSettings, serializeSettings } from './settings.js';
import { createLoader, createVoice, createDeviceVoice } from './audio.js';
import { addPictos } from './pictos.js';

const VOICE_FOLDER = 'assets/voice/platzhalter/';
const $ = id => document.getElementById(id);
const form = $('form'), startButton = $('start'), message = $('message');
const emulate = new URLSearchParams(location.search).has('emulate');
let settings = parseSettings(location.search);
let arReady = false;
let busy = false;

function showMessage(text) {
  message.textContent = text;
  message.hidden = !text;
}

function refresh() {
  form.elements.level.value = settings.level;
  form.elements.view.value = settings.view;
  $('link').value = `${location.origin}${location.pathname}?${serializeSettings(settings)}`;
}
form.addEventListener('change', () => {
  settings = { ...settings, level: form.elements.level.value, view: form.elements.view.value };
  refresh();
  showMessage(settings.view !== 'bildschirm' && !arReady ? headsetHint() : '');
});
const headsetHint = () => `Dafür brauchst du eine VR-Brille, zum Beispiel die Meta Quest 3. Öffne dort im Browser diese Seite: ${location.host}${location.pathname}`;

$('copy').addEventListener('click', async () => {
  $('link').select();
  try { await navigator.clipboard.writeText($('link').value); } catch { document.execCommand('copy'); }
});

// Everything is loaded before the first tap, because the headset only starts
// a session right after one.
let modules = null, assets = null;
function load() {
  startButton.disabled = true;
  startButton.textContent = 'Lädt …';
  return Promise.all([import('./scene.js').then(m => m.loadAssets(settings.theme)), import('./flat.js'), import('./xr/session.js')])
    .then(([a, flat, xr]) => { assets = a; modules = { ...flat, ...xr }; })
    .catch(e => { console.error(e); showMessage('Das Modell konnte nicht geladen werden. Prüfe die Internetverbindung und tippe nochmals.'); })
    .finally(() => { startButton.disabled = false; startButton.textContent = assets ? 'Starten' : 'Nochmals laden'; });
}

async function start() {
  if (busy) return;
  if (!assets) { showMessage(''); await load(); return; }
  if (settings.view !== 'bildschirm' && !arReady) { showMessage(headsetHint()); return; }
  busy = true;
  showMessage('');
  const ctx = new AudioContext();
  ctx.resume();
  const voice = createVoice(ctx, createLoader(ctx, VOICE_FOLDER), { device: createDeviceVoice() });
  try {
    if (settings.view === 'bildschirm') {
      $('home').hidden = true;
      $('stage').hidden = false;
      await modules.startFlat({ settings, assets, voice, stage: $('stage') });
    } else {
      await modules.startXR({ settings, assets, voice });
    }
  } catch (e) {
    console.error(e);
    showMessage('Das hat nicht geklappt. Bitte tippe nochmals auf «Starten».');
  } finally {
    voice.stop();
    ctx.close();
    $('stage').hidden = true;
    $('home').hidden = false;
    busy = false;
  }
}
startButton.addEventListener('click', start);

window.speechSynthesis?.getVoices(); // some browsers only start looking for voices now
addPictos(document);
refresh();
load();
(emulate ? import('./xr/emulate.js').then(m => m.installEmulator()) : Promise.resolve())
  .then(() => navigator.xr?.isSessionSupported('immersive-ar') ?? false)
  .catch(() => false)
  .then(ok => {
    arReady = !!ok;
    // On a headset, suggest the headset view unless the link says otherwise.
    if (arReady && !new URLSearchParams(location.search).has('view')) { settings.view = 'person'; refresh(); }
  });

if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  navigator.serviceWorker.register('sw.js', { type: 'module' }).catch(() => {});
}
