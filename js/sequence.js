// The narrated process: each step lasts as long as its spoken text.

// Seconds per step, so the food can be followed with the eyes. The small bowel is
// by far the longest part: with less time the food would race through it.
const LEAST = 7, LONGER = { duenndarm: 12 };

// silent: nothing is spoken, the steps last as long as reading takes.
export function createSequence(steps, level, voice, { silent = false } = {}) {
  let run = 0; // changes with every start and stop, so old runs end quietly
  let index = -1;
  let paused = false;
  let listener = () => {};

  const end = done => { run++; index = -1; paused = false; listener(null, done); };

  async function play(mine, from, aloud) {
    for (let i = from; i < steps.length; i++) {
      index = i;
      listener(steps[i]);
      const result = await voice.say(`schritt-${steps[i].id}-${level}`, steps[i].text[level], { least: LONGER[steps[i].id] ?? LEAST, silent: silent && !(aloud && i === from) });
      if (mine !== run) return;
      if (result !== 'done') { end(false); return; }
    }
    end(true);
  }

  return {
    // aloud: read this one step even on a silent journey.
    start(from = 0, { aloud = false } = {}) { paused = false; play(++run, from, aloud); },
    stop() {
      if (index < 0) return;
      end(false);
      voice.stop();
    },
    pause() { if (index >= 0 && !paused) { paused = true; voice.pause(); } },
    resume() { if (paused) { paused = false; voice.resume(); } },
    // callback(step), at the end callback(null, done): done is false if it was stopped.
    onStep(callback) { listener = callback; },
    progress: () => (index < 0 ? null : { step: steps[index], t: voice.progress() }),
    get running() { return index >= 0; },
    get index() { return index; },
    get paused() { return paused; },
  };
}
