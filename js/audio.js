// Speaking: one line at a time, the newest one wins. If a recording is
// missing, the device's own voice speaks it; without one, the line still
// "lasts" as long as reading its text takes.

export const readingTime = (text, secondsPerWord = 0.4, minimum = 2) =>
  Math.max(minimum, text.trim().split(/\s+/).length * secondsPerWord);

const PATIENCE = 20; // seconds to wait for a device voice that never reports its end

// ctx: AudioContext. load(key): Promise of an AudioBuffer, or null if there is none.
// device: { ready, speak(text, done(ok)), stop, pause, resume }, see createDeviceVoice.
export function createVoice(ctx, load, { secondsPerWord, minimum, device } = {}) {
  let current = null; // { finish(result), begin, length, source?, timer?, left, started }

  const startTimer = c => {
    c.started = Date.now();
    c.timer = setTimeout(() => {
      if (!c.speaking) return c.finish('done');
      c.speaking = false; // still talking: wait, but not for ever
      c.late = true;
      c.left = PATIENCE;
      startTimer(c);
    }, c.left * 1000);
  };

  const voice = {
    // least: shortest time in seconds this line should take, even if spoken faster.
    // silent: only wait as long as reading takes.
    say(key, text, { least = 0, silent = false } = {}) {
      voice.stop();
      if (ctx.state === 'suspended') ctx.resume();
      return new Promise(resolve => {
        const c = { paused: false, length: 0 };
        c.finish = result => {
          if (current === c) current = null;
          clearTimeout(c.timer);
          if (c.device && result === 'stopped') device.stop();
          if (c.source) { c.source.onended = null; if (result === 'stopped') c.source.stop(); }
          resolve(result);
        };
        current = c;
        Promise.resolve().then(() => (silent ? null : load(key))).catch(() => null).then(buffer => {
          if (current !== c) return;
          if (buffer) {
            c.length = Math.max(buffer.duration, least);
            c.begin = ctx.currentTime;
            c.source = ctx.createBufferSource();
            c.source.buffer = buffer;
            c.source.connect(ctx.destination);
            c.source.onended = () => {
              c.left = c.length - buffer.duration;
              c.source = null;
              if (c.left > 0) startTimer(c); else c.finish('done');
            };
            c.source.start();
          } else {
            c.length = c.left = Math.max(least, readingTime(text, secondsPerWord, minimum));
            if (!c.paused) startTimer(c);
            if (!silent && device?.ready) {
              c.device = c.speaking = true;
              device.speak(text, ok => {
                if (current !== c) return;
                c.device = c.speaking = false;
                if (!ok) return;
                if (c.late) return c.finish('done');
                const spent = c.length - c.left + (c.paused ? 0 : (Date.now() - c.started) / 1000);
                c.length = Math.max(least, spent);
                c.left = c.length - spent;
                clearTimeout(c.timer);
                if (!c.paused) startTimer(c);
              });
              if (c.paused) device.pause();
            }
          }
        });
      });
    },
    stop() { current?.finish('stopped'); },
    pause() {
      if (!current || current.paused) return;
      current.paused = true;
      ctx.suspend();
      if (current.device) device.pause();
      if (current.timer) { clearTimeout(current.timer); current.left -= (Date.now() - current.started) / 1000; }
    },
    resume() {
      if (!current?.paused) return;
      current.paused = false;
      ctx.resume();
      if (current.device) device.resume();
      if (current.left) startTimer(current);
    },
    // How much of the current line has been spoken, 0 to 1.
    progress() {
      const c = current;
      if (!c?.length) return 0;
      if (c.late) return 1;
      const spent = c.source ? ctx.currentTime - c.begin
        : c.length - c.left + (c.paused ? 0 : (Date.now() - c.started) / 1000);
      return Math.min(1, Math.max(0, spent / c.length));
    },
  };
  return voice;
}

// Loads recordings on demand and keeps them.
export function createLoader(ctx, address) { // address(key): where the file is
  const cache = new Map();
  return key => {
    if (!cache.has(key)) {
      cache.set(key, fetch(address(key))
        .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${key}: HTTP ${r.status}`))))
        .then(b => ctx.decodeAudioData(b))
        .catch(e => { console.warn('no recording', e.message); return null; }));
    }
    return cache.get(key);
  };
}

// A German voice that needs no internet, Swiss one first; null if there is none.
export function germanVoice(voices) {
  const german = voices.filter(v => v.localService && /^de\b/i.test(v.lang.replace('_', '-')));
  return german.find(v => /ch$/i.test(v.lang)) ?? german[0] ?? null;
}

// The voice built into computer, tablet or phone. Create it right in a tap:
// some devices only allow speech after that.
export function createDeviceVoice(synth = window.speechSynthesis) {
  if (!synth) return null;
  let token = null; // keeps the line alive, some browsers drop it otherwise
  const first = new SpeechSynthesisUtterance(' ');
  first.volume = 0;
  synth.speak(first);
  return {
    get ready() { return !!germanVoice(synth.getVoices()); },
    speak(text, done) {
      const line = token = new SpeechSynthesisUtterance(text);
      line.voice = germanVoice(synth.getVoices());
      line.lang = line.voice.lang;
      line.rate = 0.95;
      line.onend = () => { if (token === line) done(true); };
      line.onerror = () => { if (token === line) done(false); };
      synth.cancel();
      synth.resume();
      synth.speak(line);
    },
    stop() { token = null; synth.cancel(); synth.resume(); },
    pause() { synth.pause(); },
    resume() { synth.resume(); },
  };
}
