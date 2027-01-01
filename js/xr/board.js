// Small rules that make the board in the headset safe to use. Pure logic.

// A new kind of board must not take the second half of a double press.
export function createLock(ms) {
  let kind = null, until = 0;
  return {
    show(next, now) { if (next !== kind) { kind = next; until = now + ms; } },
    closed: now => now < until,
  };
}

// Can the viewer no longer read the board? normal: where it faces. All [x, y, z].
export function turnedAway(normal, board, eye) {
  const x = eye[0] - board[0], z = eye[2] - board[2];
  return normal[0] * x + normal[2] * z < Math.cos(Math.PI / 4) * Math.hypot(x, z) * Math.hypot(normal[0], normal[2]);
}

// Where the board's pieces go around a standing body, seen by the viewer:
// two columns of buttons beside the labels, the text above the head. Metres;
// left/right: middle of a column, top: its upper edge, text: lower edge of the text.
// reach: how far the labels go sideways, width/tall: size of a column.
export function boardPlaces({ height, reach, width, tall }) {
  const right = reach + 0.03 + width / 2;
  const middle = Math.min(1.25, Math.max(0.95, height * 0.68));
  return { left: -right, right, top: middle + tall / 2, text: height + 0.07 };
}

// Turning with both hands: how far the line from the left to the right hand
// turned since the last call, in radians around the upright axis.
export function createTwist() {
  let last = null;
  return {
    turn(left, right) {
      const x = right[0] - left[0], z = right[2] - left[2];
      if (Math.hypot(x, z) < 0.05) { last = null; return 0; } // hands on top of each other: no direction
      const now = Math.atan2(-z, x), by = last === null ? 0 : Math.atan2(Math.sin(now - last), Math.cos(now - last));
      last = now;
      return by;
    },
    release() { last = null; },
  };
}

// Holding a button: after `wait` seconds it counts again every `every` seconds.
export function createRepeat(wait, every) {
  let name = null, time = 0, next = wait;
  return {
    used: false,
    hold(button, dt) {
      if (button !== name) { name = button; time = 0; next = wait; }
      time += dt;
      if (time < next) return false;
      next += every;
      return (this.used = true);
    },
    release() { name = null; this.used = false; },
  };
}
