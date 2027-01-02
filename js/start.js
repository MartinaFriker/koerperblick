// Start page: choose level and view, then start on the screen or in the headset.
import { parseSettings, serializeSettings } from './settings.js';
import { createLoader, createVoice, createDeviceVoice } from './audio.js';
import { voiceFile } from './content.js';
import { addPictos } from './pictos.js';
import { startError, cameraError, headsetAddress } from './messages.js';

const $ = id => document.getElementById(id);
const form = $('form'), startButton = $('start'), message = $('message');
const query = new URLSearchParams(location.search);
const emulate = query.has('emulate');
let settings = parseSettings(location.search);
let arReady = false;
let busy = false;
const needsHeadset = () => settings.view === 'person' || settings.view === 'figur';

function showMessage(text, offerScreen = false) {
  message.querySelector('p').textContent = text;
  $('onscreen').hidden = !offerScreen;
  message.hidden = !text;
  if (text) message.scrollIntoView({ block: 'nearest' }); // it stands below the view, "Starten" further down
}

function refresh() {
  form.elements.level.value = settings.level;
  form.elements.view.value = settings.view;
  form.elements.voice.value = settings.voice;
  form.elements.sound.checked = settings.sound === 'auto';
  $('link').value = `${location.origin}${location.pathname}?${serializeSettings(settings)}`;
}
form.addEventListener('change', event => {
  settings = { ...settings, level: form.elements.level.value, view: form.elements.view.value, voice: form.elements.voice.value, sound: form.elements.sound.checked ? 'auto' : 'knopf' };
  refresh();
  if (event.target.name === 'voice') listen();
  if (needsHeadset() && !arReady) headsetHint(); else showMessage('');
  if (settings.view === 'kamera' && assets) loadCamera();
});
// A choice of voice is heard at once.
const sample = new Audio();
function listen() {
  sample.src = voiceFile(settings.voice, 'teil-magen-mittel');
  sample.play().catch(() => {});
}
const headsetHint = () => showMessage(`Dafür brauchst du eine VR-Brille, zum Beispiel die Meta Quest 3. Öffne dort im Browser diese Adresse, deine Auswahl ist schon dabei: ${headsetAddress(location, settings)}`, true);
$('onscreen').addEventListener('click', () => { settings.view = 'bildschirm'; refresh(); start(); });

$('copy').addEventListener('click', async () => {
  $('link').select();
  let done = true;
  try { await navigator.clipboard.writeText($('link').value); } catch { done = document.execCommand('copy'); }
  $('copied').textContent = done ? 'Der Link ist kopiert.' : 'Das Kopieren ging nicht. Der Link ist markiert: Kopiere ihn von Hand.';
  $('copy').textContent = done ? 'Kopiert' : 'Kopieren';
  setTimeout(() => { $('copy').textContent = 'Kopieren'; if (done) $('copied').textContent = ''; }, 2500);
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

// The body detection is large (about 9 MB to load), so only for those who use it.
let kit = null, kitLoading = null;
function loadCamera() {
  if (kit || kitLoading) return kitLoading;
  startButton.disabled = true;
  startButton.textContent = 'Lädt …';
  kitLoading = Promise.all([import('./camera/detector.js'), import('./camera/live.js')])
    .then(async ([d, l]) => { kit = { detector: await d.createDetector({
      delegate: { cpu: 'CPU', gpu: 'GPU' }[query.get('erkennung')],
      onProgress: p => {
        const text = p < 1 ? `Lädt … ${Math.floor(p * 100)} %` : 'Gleich bereit …';
        if (startButton.textContent !== text) startButton.textContent = text;
      },
    }), createLive: l.createLive }; })
    .catch(e => { console.error(e); if (settings.view === 'kamera') showMessage('Die Körpererkennung konnte nicht geladen werden. Prüfe die Internetverbindung und tippe nochmals auf «Starten».'); })
    .finally(() => { kitLoading = null; startButton.disabled = false; startButton.textContent = 'Starten'; });
  return kitLoading;
}

async function start() {
  if (busy) return;
  if (!assets) { showMessage(''); await load(); return; }
  if (needsHeadset() && !arReady) { headsetHint(); return; }
  if (settings.view === 'kamera' && !kit) { showMessage(''); await loadCamera(); if (!kit) return; }
  busy = true;
  let live = null;
  showMessage('');
  sample.pause();
  const ctx = new AudioContext();
  ctx.resume();
  const voice = createVoice(ctx, createLoader(ctx, key => voiceFile(settings.voice, key)), { device: createDeviceVoice() });
  try {
    if (!needsHeadset()) {
      $('home').hidden = true;
      $('stage').hidden = false;
      if (settings.view === 'kamera') {
        $('video').hidden = false;
        live = kit.createLive({ detector: kit.detector, video: $('video'), stage: $('stage') });
        $('bar').hidden = true;
        $('seek').hidden = false;
        $('seek').className = '';
        $('seek').textContent = 'Erlaube die Kamera, damit ich die Person sehen kann.';
        await live.open();
      }
      history.pushState({ stage: true }, ''); // so that "back" leads to this page
      await modules.startFlat({ settings, assets, voice, stage: $('stage'), live, tempo: query.has('tempo') });
    } else {
      await modules.startXR({ settings, assets, voice });
    }
  } catch (e) {
    console.error(e);
    showMessage(settings.view === 'kamera' ? cameraError(e) : startError(e));
  } finally {
    live?.close();
    $('video').hidden = $('seek').hidden = true;
    $('bar').hidden = false;
    voice.stop();
    ctx.close();
    $('stage').hidden = true;
    $('home').hidden = false;
    busy = false;
    if (history.state?.stage) history.back(); // left by button: take the extra entry away again
    startButton.focus({ preventScroll: true });
  }
}
startButton.addEventListener('click', start);

window.speechSynthesis?.getVoices(); // some browsers only start looking for voices now
addPictos(document);
refresh();
load().then(() => { if (settings.view === 'kamera' && assets) loadCamera(); });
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
