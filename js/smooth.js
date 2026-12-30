// Evens out surface directions, so that an organ can be cut open along a calm
// line although its surface is bumpy. Pure maths.
export function smoothDirections(normals, index, rounds) {
  let from = Float32Array.from(normals);
  for (let r = 0; r < rounds; r++) {
    const to = from.slice();
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3;
      for (let k = 0; k < 3; k++) {
        const sum = from[a + k] + from[b + k] + from[c + k];
        to[a + k] += sum; to[b + k] += sum; to[c + k] += sum;
      }
    }
    for (let i = 0; i < to.length; i += 3) {
      const l = Math.hypot(to[i], to[i + 1], to[i + 2]) || 1;
      to[i] /= l; to[i + 1] /= l; to[i + 2] /= l;
    }
    from = to;
  }
  return from;
}
