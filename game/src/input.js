// Keyboard + mouse. Keys are read as a live set each frame; clicks are
// delivered as canvas coordinates the menu screens can test against.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';
export const ACTION_MUTE = 'mute';
export const ACTION_HELP = 'help';
export const ACTION_MENU = 'menu';

const KEY_ACTIONS = {
  Enter: ACTION_CONFIRM,
  ' ': ACTION_CONFIRM,
  p: ACTION_PAUSE,
  P: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  r: ACTION_RESTART,
  R: ACTION_RESTART,
  m: ACTION_MUTE,
  M: ACTION_MUTE,
  h: ACTION_HELP,
  H: ACTION_HELP,
  q: ACTION_MENU,
  Q: ACTION_MENU,
};

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  let click = null;
  let mouse = { x: 0, y: 0 };

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
    if (!event.repeat) pressed.add(event.key);
    keys.add(event.key);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointerdown', (event) => {
    click = toCanvas(event);
    mouse = click;
  });
  canvas.addEventListener('pointermove', (event) => { mouse = toCanvas(event); });

  return {
    /** Driving state: throttle -1..1, steer -1..1, brake 0..1. */
    drive() {
      const up = keys.has('ArrowUp') || keys.has('w') || keys.has('W');
      const down = keys.has('ArrowDown') || keys.has('s') || keys.has('S');
      const left = keys.has('ArrowLeft') || keys.has('a') || keys.has('A');
      const right = keys.has('ArrowRight') || keys.has('d') || keys.has('D');
      return {
        throttle: up ? 1 : down ? -0.7 : 0,
        steer: (left ? -1 : 0) + (right ? 1 : 0),
        brake: down && up ? 0 : down ? 0.6 : 0,
      };
    },
    /** True once for each physical key press, then cleared. */
    action(name) {
      for (const key of pressed) {
        if (KEY_ACTIONS[key] === name) {
          pressed.delete(key);
          return true;
        }
      }
      return false;
    },
    consumeClick() {
      const c = click;
      click = null;
      return c;
    },
    mouse() { return mouse; },
    clearPressed() { pressed.clear(); },
  };
}
