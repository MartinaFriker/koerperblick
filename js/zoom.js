// Zoom in place: which part is selected, how large it is, which neighbours
// grow with it and which parts turn pale. Pure state, no rendering.
export const MAX_ZOOM = 4;

export function createZoom(parts) {
  let id = null;
  let scale = 1;
  return {
    select(next) {
      if (next !== id) scale = 1;
      id = next;
    },
    // The food moved on to this part: stay as large as before.
    follow(next) { id = next; },
    by(factor) {
      if (id && Number.isFinite(factor)) scale = Math.min(MAX_ZOOM, Math.max(1, scale * factor));
    },
    reset() { scale = 1; },
    get state() {
      const part = parts.find(p => p.id === id);
      const group = new Set(part ? [id, ...part.connected] : []);
      const pale = new Set(scale > 1 ? parts.map(p => p.id).filter(p => !group.has(p)) : []);
      return { id, scale, group, pale };
    },
  };
}
