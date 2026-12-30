// Where the labels go: two columns beside the body, no overlaps. Pure maths.
// anchors: [{ id, x, y }] with x to the right as seen by the viewer.
export function layoutLabels(anchors, height) {
  const byX = [...anchors].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = byX.length === 1 ? Number(byX[0].x < 0) : Math.floor(byX.length / 2);
  const columns = [[-1, byX.slice(0, half)], [1, byX.slice(half)]];
  return columns.flatMap(([side, list]) => {
    const column = list.sort((a, b) => a.y - b.y).map(a => ({ id: a.id, side, y: a.y }));
    // Push apart upwards, then shift the column back to where its parts are.
    for (let i = 1; i < column.length; i++) column[i].y = Math.max(column[i].y, column[i - 1].y + height);
    const shift = column.reduce((s, c, i) => s + c.y - list[i].y, 0) / (column.length || 1);
    for (const c of column) c.y -= shift;
    return column;
  });
}

// Distance of a label's centre from the body's middle line.
// limit: half of the width that can be seen (Infinity in the headset).
export const labelCentre = (inner, width, limit) => Math.max(width / 2, Math.min(inner + width / 2, limit - width / 2));
