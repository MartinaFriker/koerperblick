// The steps of fitting the body to a person. Pure logic: rays in, Fit out.
import { rayToFloor, rayToPlane, checkPoint, guessFit, makeFit, adjustFit } from '../fit.js';

const STEPS = ['boden', 'kopf', 'schulter1', 'schulter2'];

// say(key): speaks and shows a line of the theme's "ui" texts.
export function createFitFlow(say) {
  let state = 'boden';
  let points = {};
  let fit = null;

  const aim = (ray, viewer) => (state === 'boden' ? rayToFloor(ray, 0) : rayToPlane(ray, points.boden, points.viewer ?? viewer));

  return {
    // intro: explain first, and wait for go().
    begin({ intro = false } = {}) { state = intro ? 'start' : 'boden'; points = {}; fit = null; say(state); },
    go() { if (state === 'start') { state = 'boden'; say(state); } },
    // Where the ray meets the floor or the person's plane right now, or null.
    preview: (ray, viewer) => (STEPS.includes(state) ? aim(ray, viewer) : null),
    // Size and place of the helper figure for the point aimed at (or null), or null.
    guess: (p, viewer) => (STEPS.includes(state) ? guessFit(state, p, { viewer, ...points }) : null),
    point(ray, viewer) {
      if (state === 'start') { this.go(); return; }
      if (!STEPS.includes(state)) return;
      const p = aim(ray, viewer);
      const problem = checkPoint(state, p, { viewer, ...points });
      if (problem) { say(problem); return; }
      points[state] = p;
      if (state === 'boden') points.viewer = viewer; // the plane faces this place from now on
      state = STEPS[STEPS.indexOf(state) + 1] ?? 'fein';
      if (state === 'fein') fit = makeFit(points);
      say(state);
    },
    adjust(change) { if (state === 'fein') fit = adjustFit(fit, change); },
    confirm() { if (state === 'fein') { state = 'fertig'; say('bereit-brille'); } },
    get state() { return state; },
    get fit() { return fit; },
    get marks() { return STEPS.map(s => points[s]).filter(Boolean); },
  };
}

// Adds up small changes and hands them over every few tenths of a second:
// reshaping the body is too costly for every single picture.
export function createGather(every) {
  let sum = null, time = 0;
  const flush = () => { const s = sum; sum = null; time = 0; return s; };
  return {
    add(change, dt) {
      sum ??= {};
      for (const [k, v] of Object.entries(change)) sum[k] = (sum[k] ?? 0) + v;
      time += dt;
      return time >= every ? flush() : null;
    },
    flush,
  };
}

// The line that follows on its own once a line was spoken, or null.
export const lineAfter = (key, state) => {
  if (key.startsWith('punkt-')) return state; // what was wrong, then the same instruction again
  return key === 'verrutscht' && state === 'boden' ? 'boden' : null;
};
