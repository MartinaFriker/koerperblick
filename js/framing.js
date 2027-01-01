// Where the camera stands, so that the body fits into the part of the screen
// that no text or button covers. Pure maths.

// w, h: screen. free: [left, top, right, bottom] in pixels. slope: height of the
// view per metre of distance. top, bottom, width: what must be visible, metres.
// focus: { y, scale } of an enlarged part, which moves to the middle.
export function frameBody({ w, h, free, slope, top, bottom, width, focus = null }) {
  const [left, up, right, down] = free;
  const perMetre = Math.min((down - up) / (top - bottom), (right - left) / width);
  const follow = focus ? Math.min(1, Math.max(0, focus.scale - 1)) : 0;
  const middle = (top + bottom) / 2;
  return {
    perMetre,
    distance: h / (perMetre * slope),
    y: middle + ((focus?.y ?? middle) - middle) * follow,
    offset: [w / 2 - (left + right) / 2, h / 2 - (up + down) / 2],
  };
}

// Was this press a tap? distance: how far the finger got from where it started.
export const isTap = (distance, pointerType) => distance <= (pointerType === 'mouse' ? 6 : 14);
