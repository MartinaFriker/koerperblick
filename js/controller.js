// What happens on a tap or button, the same for screen and headset.
import { partsFor, partText } from './content.js';
import { createSequence } from './sequence.js';
import { createZoom } from './zoom.js';

const OPEN_ZOOM = 2.2; // an opened part is at least this large

export function createController({ view, voice, theme, level, onChange = () => {} }) {
  const parts = partsFor(theme, level);
  const zoom = createZoom(parts);
  const sequence = createSequence(theme.steps, level, voice);
  let selected = null;
  let open = false; // the selected part is cut open
  let feeding = false; // food is on offer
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
    const part = parts.find(p => p.id === selected);
    view.select(selected);
    view.setOpen(open ? selected : null);
    view.setZoom(zoom.state);
    onChange({
      selected, name: part?.name ?? null, caption, open, canOpen: !!part?.hollow, feeding,
      running: sequence.running, speaking: sequence.running || talk !== null, paused,
      scale: zoom.state.scale, canZoom: zoom.state.id !== null,
    });
  };
  const choose = id => {
    sequence.stop();
    talk = null;
    paused = false;
    feeding = false;
    if (id !== selected) open = false;
    selected = id;
    zoom.select(id);
  };

  sequence.onStep(step => {
    view.setStep(step);
    if (step) zoom.follow(step.part[level]); else zoom.select(selected);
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
    process() { controller.give(null); },
    // Show the food that can be given.
    offer() {
      choose(null);
      feeding = true;
      last = controller.offer;
      caption = theme.ui.essen;
      say('ui-essen', caption);
      show();
    },
    // The food is in the mouth: watch its whole way. null: the process without special food.
    give(food) {
      choose(null);
      last = () => controller.give(food);
      view.setFood(food);
      sequence.start();
    },
    // Open the front wall of a hollow part to look inside, or close it.
    toggleOpen() {
      if (!parts.find(p => p.id === selected)?.hollow) return;
      open = !open;
      if (open && zoom.state.scale < OPEN_ZOOM) zoom.by(OPEN_ZOOM / zoom.state.scale);
      show();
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
      if (zoom.state.scale > 1 || open) { zoom.reset(); open = false; show(); } else controller.tap(null);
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
