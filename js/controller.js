// What happens on a tap or button, the same for screen and headset.
import { partsFor, partText } from './content.js';
import { createSequence } from './sequence.js';
import { createZoom } from './zoom.js';

const OPEN_ZOOM = 2.2; // an opened part is at least this large

// place: 'bildschirm' or 'brille', for the hints. aloud: the journey is read
// out by itself; otherwise only the loudspeaker button reads.
export function createController({ view, voice, theme, level, place = 'bildschirm', aloud = true, onChange = () => {} }) {
  const parts = partsFor(theme, level);
  const zoom = createZoom(parts);
  const sequence = createSequence(theme.steps, level, voice, { silent: !aloud });
  let selected = null;
  let open = false; // the selected part is cut open
  let scaleBefore = 1; // size before it was opened
  let feeding = false; // food is on offer
  let trip = null; // the journey: { food, at: step, state: 'running' | 'held' | 'finished' }
  let paused = false;
  let talk = null; // the line being spoken outside the journey

  const ui = key => ({ key: `ui-${key}`, text: theme.ui[key] });
  // The text on show. The loudspeaker reads exactly this.
  const line = () => {
    if (selected) return { key: `teil-${selected}-${level}`, name: parts.find(p => p.id === selected).name, text: partText(theme, selected, level) };
    if (feeding) return ui(`essen-${place}`);
    if (trip?.state === 'finished') return ui('ende');
    if (trip) { const s = theme.steps[trip.at]; return { key: `schritt-${s.id}-${level}`, name: s.title, text: s.text[level] }; }
    return ui(`bereit-${place}`);
  };

  const show = () => {
    const { name = null, text } = line(), { id, scale } = zoom.state;
    view.select(selected);
    view.setOpen(open ? selected : null);
    view.setZoom(zoom.state);
    onChange({
      selected, name, caption: text, open, canOpen: !!parts.find(p => p.id === selected)?.hollow, feeding,
      running: sequence.running, held: trip?.state === 'held', finished: trip?.state === 'finished', step: trip?.at ?? null,
      speaking: sequence.running || talk !== null, paused, scale, canZoom: id !== null, canAgain: !!trip,
      canBack: !!(selected || feeding || trip || scale > 1),
    });
  };
  const say = async silent => {
    const mine = talk = {}, { key, text } = line();
    paused = false;
    show();
    await voice.say(key, text, { silent });
    if (talk !== mine) return;
    talk = null;
    paused = false;
    show();
  };
  // Nothing chosen, nothing spoken. A running journey waits where it is.
  const settle = () => {
    if (trip?.state === 'running') trip.state = 'held';
    sequence.stop();
    talk = null;
    voice.stop();
    paused = feeding = open = false;
    selected = null;
    zoom.select(null);
  };
  const travel = (at, options) => {
    talk = null;
    paused = feeding = open = false;
    selected = null;
    trip.state = 'running';
    sequence.start(at, options);
  };

  sequence.onStep((step, done) => {
    view.setStep(step);
    if (step) { trip.at = theme.steps.indexOf(step); zoom.follow(step.part[level]); show(); return; }
    paused = false;
    zoom.select(selected);
    if (!done) return;
    trip.state = 'finished';
    say(!aloud);
  });

  const controller = {
    // id null: beside the figure. That only clears a selection, it never ends a journey.
    tap(id) {
      if (!id && !selected) return;
      if (id === selected) { show(); return; }
      settle();
      selected = id;
      zoom.select(id);
      show();
    },
    // Read the text on show. In the journey: the current step once more.
    speak() {
      if (!selected && trip && trip.state !== 'finished' && !feeding) travel(trip.at, { aloud: true });
      else say(false);
    },
    // Show the food that can be given.
    offer() {
      settle();
      trip = null;
      feeding = true;
      say(!aloud);
    },
    // The food is in the mouth: watch its whole way.
    give(food) {
      settle();
      trip = { food, at: 0, state: 'running' };
      view.setFood(food);
      travel(0);
    },
    again() { if (trip) controller.give(trip.food); },
    goTo(step) { if (trip && theme.steps[step]) travel(step); },
    // Open the front wall of a hollow part to look inside, or close it.
    toggleOpen() {
      if (!parts.find(p => p.id === selected)?.hollow) return;
      open = !open;
      const { scale } = zoom.state;
      if (open) { scaleBefore = scale; if (scale < OPEN_ZOOM) zoom.by(OPEN_ZOOM / scale); } else zoom.by(scaleBefore / scale);
      show();
    },
    togglePause() {
      if (!sequence.running && !talk) { if (trip?.state === 'held') travel(trip.at); return; }
      paused = !paused;
      if (sequence.running) { if (paused) sequence.pause(); else sequence.resume(); }
      else if (paused) voice.pause(); else voice.resume();
      show();
    },
    // The app is hidden or the headset is off: wait until someone continues.
    hold() { if (!paused && (sequence.running || talk)) controller.togglePause(); },
    zoomBy(factor) { zoom.by(factor); show(); },
    // One level back: size, then the selection or food, then the journey.
    back() {
      if (zoom.state.scale > 1 || open) { zoom.reset(); open = false; show(); return; }
      const inside = selected || feeding;
      settle();
      if (!inside) trip = null;
      show();
    },
    close() { settle(); trip = null; show(); },
    progress: () => sequence.progress(),
  };
  return controller;
}
