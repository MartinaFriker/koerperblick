// Start page: choose level and view, then start on the screen or in the headset.
import { parseSettings, serializeSettings } from './settings.js';
import { createLoader, createVoice, createDeviceVoice } from './audio.js';
import { voiceFile } from './content.js';
import { addPictos } from './pictos.js';
import { startError, headsetAddress } from './messages.js';

const $ = id => document.getElementById(id);
const form = $('form'), startButton = $('start'), message = $('message');
const emulate = new URLSearchParams(location.search).has('emulate');
let settings = parseSettings(location.search);
let arReady = false;
let busy = false;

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
  if (settings.view !== 'bildschirm' && !arReady) headsetHint(); else showMessage('');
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

async function start() {
  if (busy) return;
  if (!assets) { showMessage(''); await load(); return; }
  if (settings.view !== 'bildschirm' && !arReady) { headsetHint(); return; }
  busy = true;
  showMessage('');
  sample.pause();
  const ctx = new AudioContext();
  ctx.resume();
  const voice = createVoice(ctx, createLoader(ctx, key => voiceFile(settings.voice, key)), { device: createDeviceVoice() });
  try {
    if (settings.view === 'bildschirm') {
      $('home').hidden = true;
      $('stage').hidden = false;
      history.pushState({ stage: true }, ''); // so that "back" leads to this page
      await modules.startFlat({ settings, assets, voice, stage: $('stage') });
    } else {
      await modules.startXR({ settings, assets, voice });
    }
  } catch (e) {
    console.error(e);
    showMessage(startError(e));
  } finally {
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
