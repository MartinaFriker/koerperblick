// Settings live only in the link; nothing is stored on the device.
export const LEVELS = ['einfach', 'mittel', 'genau'];
export const THEMES = ['verdauung'];
export const VIEWS = ['person', 'figur', 'kamera', 'bildschirm'];
// auto: the journey is read out by itself. knopf: only the loudspeaker button reads.
export const SOUNDS = ['auto', 'knopf'];
export const VOICES = ['thorsten', 'kerstin'];

const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

export function parseSettings(search) {
  const q = new URLSearchParams(search);
  return {
    level: pick(q.get('level'), LEVELS, 'einfach'),
    theme: pick(q.get('theme'), THEMES, 'verdauung'),
    view: pick(q.get('view'), VIEWS, 'bildschirm'),
    sound: pick(q.get('sound'), SOUNDS, 'auto'),
    voice: pick(q.get('voice'), VOICES, 'thorsten'),
  };
}

export function serializeSettings({ level, theme, view, sound, voice }) {
  return new URLSearchParams({ level, theme, view, sound, voice }).toString();
}
