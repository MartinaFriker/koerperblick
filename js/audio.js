// Speaking: one line at a time, the newest one wins. If a recording is
// missing, the line still "lasts" as long as reading its text takes.

export const readingTime = (text, secondsPerWord = 0.4, minimum = 2) =>
  Math.max(minimum, text.trim().split(/\s+/).length * secondsPerWord);

// ctx: AudioContext. load(key): Promise of an AudioBuffer, or null if there is none.
export function createVoice(ctx, load, { secondsPerWord, minimum } = {}) {
  let current = null; // { finish(result), begin, length, source?, timer?, left, started }

  const startTimer = c => {
    c.started = Date.now();
    c.timer = setTimeout(() => c.finish('done'), c.left * 1000);
  };

  const voice = {
    // least: shortest time in seconds this line should take, even if spoken faster.
    say(key, text, { least = 0 } = {}) {
      voice.stop();
      if (ctx.state === 'suspended') ctx.resume();
      return new Promise(resolve => {
        const c = { paused: false, length: 0 };
        c.finish = result => {
          if (current === c) current = null;
          clearTimeout(c.timer);
          if (c.source) { c.source.onended = null; if (result === 'stopped') c.source.stop(); }
          resolve(result);
        };
        current = c;
        Promise.resolve().then(() => load(key)).catch(() => null).then(buffer => {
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
          }
        });
      });
    },
    stop() { current?.finish('stopped'); },
    pause() {
      if (!current || current.paused) return;
      current.paused = true;
      ctx.suspend();
      if (current.timer) { clearTimeout(current.timer); current.left -= (Date.now() - current.started) / 1000; }
    },
    resume() {
      if (!current?.paused) return;
      current.paused = false;
      ctx.resume();
      if (current.left) startTimer(current);
    },
    // How much of the current line has been spoken, 0 to 1.
    progress() {
      const c = current;
      if (!c?.length) return 0;
      const spent = c.source ? ctx.currentTime - c.begin
        : c.length - c.left + (c.paused ? 0 : (Date.now() - c.started) / 1000);
      return Math.min(1, Math.max(0, spent / c.length));
    },
  };
  return voice;
}

// Loads recordings on demand and keeps them.
export function createLoader(ctx, baseUrl) {
  const cache = new Map();
  return key => {
    if (!cache.has(key)) {
      cache.set(key, fetch(`${baseUrl}${key}.m4a`)
        .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${key}: HTTP ${r.status}`))))
        .then(b => ctx.decodeAudioData(b))
        .catch(e => { console.warn('no recording', e.message); return null; }));
    }
    return cache.get(key);
  };
}
