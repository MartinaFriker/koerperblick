// Position of the food on its way through the body. Pure maths.
export function foodAt({ points, marks }, from, to, t) {
  const at = marks[from] + (marks[to] - marks[from]) * Math.min(1, Math.max(0, t));
  const i = Math.min(points.length - 1, Math.floor(at)), f = at - i;
  const a = points[i], b = points[Math.min(points.length - 1, i + 1)];
  return a.map((v, k) => v + (b[k] - v) * f);
}

// Has the held food reached the mouth? Close to it, or aimed at it from afar.
// Generous on purpose: anywhere at the head or just beside it counts.
const NEAR = 0.4, SPREAD = 0.2; // metres; and more from far away, where aiming is harder
export function reachesMouth({ origin, direction }, held, mouth) {
  const gap = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  if (gap(held, mouth) < NEAR) return true;
  const length = Math.hypot(...direction);
  const along = mouth.reduce((s, m, i) => s + (m - origin[i]) * direction[i], 0) / length;
  return along > 0 && gap(origin.map((o, i) => o + (direction[i] / length) * along), mouth) < Math.max(NEAR, along * SPREAD);
}

// Skin or crust first, then what is inside.
export const FOOD_COLORS = { apfel: ['#e5484d', '#fff0c9'], brot: ['#b9783a', '#f6d9a4'], banane: ['#ffd43b', '#fff3c4'] };
const PLAIN = ['#ff9d2e', '#ffc06b'], MUSH = '#e0b04a', THIN = '#cfa545', DRY = '#a8743a', REST = '#7d5230';

const mix = (a, b, t) => '#' + [1, 3, 5].map(i => {
  const [x, y] = [a, b].map(c => parseInt(c.slice(i, i + 2), 16));
  return Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
}).join('');

// Look of piece i of n at time t (0..1) of a step: { size, color }.
export function grainLook(step, t, i, n, food = null) {
  const own = (FOOD_COLORS[food] ?? PLAIN)[i % 2];
  switch (step) {
    case 'kauen': {
      const born = i < 4 ? 0 : (0.75 * (i - 3)) / (n - 3); // new pieces appear as it is chewed
      return { size: t < born ? 0 : i < 4 ? 2.4 - 1.5 * t : 0.9, color: own };
    }
    case 'schlucken': return { size: 0.85, color: own };
    case 'magen': return { size: 0.85 - 0.15 * t, color: mix(own, MUSH, Math.min(1, t * 1.4)) };
    case 'duenndarm': return { size: 0.7, color: mix(MUSH, THIN, t) };
    case 'dickdarm': return { size: 0.7 + 0.15 * t, color: mix(THIN, DRY, t) };
    default: return { size: 0.9, color: REST };
  }
}

// Nutrients or water leaving through the bowel wall: each appears near the food,
// keeps that place, drifts away slowly and fades. Gives for each one
// { at: place on the way, life: 0..1, size: 0..1 }, or null before its first turn.
export function createDrift(count, seconds) {
  let born = [], before = 0;
  return (front, time) => {
    if (front < before) born = []; // the journey starts again
    before = front;
    return Array.from({ length: count }, (_, i) => {
      const turns = time / seconds + i / count, turn = Math.floor(turns), life = turns - turn;
      if (born[i]?.turn !== turn) {
        // Only from the beginning of a turn, so that nothing pops up half-way.
        if (life > 0.08) return null;
        born[i] = { turn, at: front * (1 - ((i * 7) % 12) * 0.012) };
      }
      return { at: born[i].at, life, size: Math.sin(Math.PI * life) };
    });
  };
}
