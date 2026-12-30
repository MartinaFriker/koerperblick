// Settings live only in the link; nothing is stored on the device.
export const LEVELS = ['einfach', 'mittel', 'genau'];
export const THEMES = ['verdauung'];
export const VIEWS = ['person', 'figur', 'bildschirm'];

const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

export function parseSettings(search) {
  const q = new URLSearchParams(search);
  return {
    level: pick(q.get('level'), LEVELS, 'einfach'),
    theme: pick(q.get('theme'), THEMES, 'verdauung'),
    view: pick(q.get('view'), VIEWS, 'bildschirm'),
  };
}

export function serializeSettings({ level, theme, view }) {
  return new URLSearchParams({ level, theme, view }).toString();
}
