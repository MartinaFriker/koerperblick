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
