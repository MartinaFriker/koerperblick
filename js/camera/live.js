// The running camera picture with a person in it: opens the camera, looks for
// the person and says where the body model belongs. Draws nothing itself.
import { openCamera, closeCamera } from './detector.js';
import { poseToPlace, createTracker } from './pose-fit.js';

const PAUSE = 25; // ms between two detections, so that drawing stays smooth

export function createLive({ detector, video }) {
  const tracker = createTracker();
  let facing = 'environment', mirrored = false, frozen = false, busy = false, closed = false;
  let found = null, place = null, looked = 0, lastTime = -1, lock = null;
  let count = { frames: 0, looks: 0, cost: 0, since: 0 }, speed = '';

  const locate = () => found && poseToPlace(found.landmarks, found.world, { w: video.videoWidth, h: video.videoHeight }, { w: video.clientWidth, h: video.clientHeight, whole: getComputedStyle(video).objectFit === 'contain' });
  const forget = () => { tracker.reset(); found = place = null; };
  async function use(next) {
    busy = true;
    try {
      const got = await openCamera(video, next);
      if (closed) { closeCamera(video); return; }
      facing = next;
      mirrored = got === 'user'; // like a mirror
      frozen = false;
      forget();
    } finally { busy = false; }
  }

  return {
    get mirrored() { return mirrored; },
    get frozen() { return frozen; },
    get speed() { return speed; },
    get place() { return place; },
    async open() {
      await use(facing);
      // The screen stays on while someone explains.
      lock = await navigator.wakeLock?.request('screen').catch(() => null);
    },
    // Changes to the other camera. If that one does not open, the first one goes on.
    async flip() {
      if (busy) return;
      const before = facing;
      try { await use(before === 'user' ? 'environment' : 'user'); } catch (e) { console.error(e); await use(before); }
    },
    setFrozen(on) {
      if (busy || (on && !place)) return;
      frozen = on;
      if (on) video.pause(); else video.play().catch(() => {});
    },
    wake() {
      if (closed || document.hidden) return;
      if (!frozen) video.play().catch(() => {});
      navigator.wakeLock?.request('screen').then(l => { lock = l; }).catch(() => {});
    },
    // The stage has another size: a still picture needs its place once more.
    resized() { tracker.reset(); place = tracker.update(0, locate()); },
    // Call once per frame. Gives the place of the person or null.
    update(now, dt) {
      count.frames++;
      if (!frozen && !busy && video.readyState >= 2 && video.videoWidth && now - looked > PAUSE && video.currentTime !== lastTime) {
        looked = now;
        lastTime = video.currentTime;
        const begin = performance.now();
        found = detector.detect(video, begin);
        count.cost += performance.now() - begin;
        count.looks++;
      }
      if (!frozen) place = tracker.update(dt, locate());
      if (now - count.since > 1000) {
        const s = (now - count.since) / 1000;
        speed = `${Math.round(count.frames / s)} Bilder/s · Erkennung ${Math.round(count.looks / s)}/s, ${count.looks ? Math.round(count.cost / count.looks) : '–'} ms (${detector.used})`;
        count = { frames: 0, looks: 0, cost: 0, since: now };
      }
      return place;
    },
    close() {
      closed = true;
      closeCamera(video);
      lock?.release().catch(() => {});
    },
  };
}
