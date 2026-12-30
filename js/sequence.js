// The narrated process: each step lasts as long as its spoken text.

const LEAST = 7; // seconds per step, so the food can be followed with the eyes

export function createSequence(steps, level, voice) {
  let run = 0; // changes with every start and stop, so old runs end quietly
  let index = -1;
  let paused = false;
  let listener = () => {};

  const end = () => { run++; index = -1; paused = false; listener(null); };

  async function play(mine) {
    for (let i = 0; i < steps.length; i++) {
      index = i;
      listener(steps[i]);
      const result = await voice.say(`schritt-${steps[i].id}-${level}`, steps[i].text[level], { least: LEAST });
      if (mine !== run) return;
      if (result !== 'done') break;
    }
    end();
  }

  return {
    start() { paused = false; play(++run); },
    stop() {
      if (index < 0) return;
      end();
      voice.stop();
    },
    pause() { if (index >= 0 && !paused) { paused = true; voice.pause(); } },
    resume() { if (paused) { paused = false; voice.resume(); } },
    onStep(callback) { listener = callback; },
    progress: () => (index < 0 ? null : { step: steps[index], t: voice.progress() }),
    get running() { return index >= 0; },
    get paused() { return paused; },
  };
}
