// Position of the food on its way through the body. Pure maths.
export function foodAt({ points, marks }, from, to, t) {
  const at = marks[from] + (marks[to] - marks[from]) * Math.min(1, Math.max(0, t));
  const i = Math.min(points.length - 1, Math.floor(at)), f = at - i;
  const a = points[i], b = points[Math.min(points.length - 1, i + 1)];
  return a.map((v, k) => v + (b[k] - v) * f);
}
