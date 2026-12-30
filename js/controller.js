// What happens on a tap or button, the same for screen and headset.
import { partsFor, partText } from './content.js';
import { createSequence } from './sequence.js';
import { createZoom } from './zoom.js';

export function createController({ view, voice, theme, level, onChange = () => {} }) {
  const parts = partsFor(theme, level);
  const zoom = createZoom(parts);
  const sequence = createSequence(theme.steps, level, voice);
  let selected = null;
  let caption = '';
  let last = null; // what "Nochmals" repeats
  let paused = false;
  let talk = null; // the line being spoken outside the process

  const say = async (key, text) => {
    const mine = talk = {};
    await voice.say(key, text);
    if (talk !== mine) return;
    talk = null;
    paused = false;
    show();
  };

  const show = () => {
    view.select(selected);
    view.setZoom(zoom.state);
    onChange({
      selected, name: parts.find(p => p.id === selected)?.name ?? null, caption,
      running: sequence.running, speaking: sequence.running || talk !== null, paused, scale: zoom.state.scale,
    });
  };
  const choose = id => {
    sequence.stop();
    talk = null;
    paused = false;
    selected = id;
    zoom.select(id);
  };

  sequence.onStep(step => {
    view.setStep(step);
    if (step) caption = step.text[level];
    else paused = false;
    show();
  });

  const controller = {
    tap(id) {
      choose(id);
      caption = '';
      last = null;
      if (id) say(`name-${id}`, parts.find(p => p.id === id).name); else voice.stop();
      show();
    },
    info() { if (selected) controller.explain(); else controller.process(); },
    explain() {
      sequence.stop();
      paused = false;
      caption = partText(theme, selected, level);
      last = controller.explain;
      say(`teil-${selected}-${level}`, caption);
      show();
    },
    process() {
      choose(null);
      last = controller.process;
      sequence.start();
    },
    again() { (last ?? controller.info)(); },
    togglePause() {
      if (!sequence.running && !talk) return;
      paused = !paused;
      if (sequence.running) { if (paused) sequence.pause(); else sequence.resume(); }
      else if (paused) voice.pause(); else voice.resume();
      show();
    },
    // The app is hidden or the headset is off: wait until someone continues.
    hold() { if (!paused) controller.togglePause(); },
    zoomBy(factor) { zoom.by(factor); show(); },
    back() {
      if (zoom.state.scale > 1) { zoom.reset(); show(); } else controller.tap(null);
    },
    close() {
      choose(null);
      caption = '';
      voice.stop();
      show();
    },
    progress: () => sequence.progress(),
  };
  return controller;
}
