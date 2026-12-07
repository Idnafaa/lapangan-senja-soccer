// Lapangan Senja — input: keyboard, mouse and the shot-charge state.
// The game reads this one object; nothing else touches DOM events.

import { VIEW } from './config.js';

const KEYMAP = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  ShiftLeft: 'sprint',
  ShiftRight: 'sprint',
  Space: 'shoot',
  KeyP: 'pause',
  KeyR: 'restart',
  KeyM: 'mute',
};

export function createInput(canvas) {
  const input = {
    held: { up: false, down: false, left: false, right: false, sprint: false, shoot: false },
    // Edge-triggered actions, consumed by main.js once per frame.
    pressed: { pause: false, restart: false, mute: false, any: false },
    // Mouse position in canvas pixels.
    mouseX: VIEW.width / 2,
    mouseY: VIEW.height / 2,
    // Clicks waiting to become passes: {x, y, through}.
    clicks: [],
    // True until the first key or click (used to unlock audio).
    fresh: true,
  };

  function canvasPos(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = VIEW.width / rect.width;
    const scaleY = VIEW.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  window.addEventListener('keydown', (event) => {
    // Any key counts as "pressed" (the title screen starts on any key);
    // only mapped keys drive the game.
    input.fresh = false;
    input.pressed.any = true;
    const action = KEYMAP[event.code];
    if (!action) return;
    if (['up', 'down', 'left', 'right', 'shoot'].includes(action)) event.preventDefault();
    if (action === 'pause' || action === 'restart' || action === 'mute') {
      if (!event.repeat) input.pressed[action] = true;
      return;
    }
    if (!event.repeat) input.held[action] = true;
  });

  window.addEventListener('keyup', (event) => {
    const action = KEYMAP[event.code];
    if (!action) return;
    if (action in input.held) input.held[action] = false;
  });

  window.addEventListener('blur', () => {
    for (const key of Object.keys(input.held)) input.held[key] = false;
  });

  canvas.addEventListener('mousemove', (event) => {
    const pos = canvasPos(event);
    input.mouseX = pos.x;
    input.mouseY = pos.y;
  });

  canvas.addEventListener('mousedown', (event) => {
    event.preventDefault();
    const pos = canvasPos(event);
    input.mouseX = pos.x;
    input.mouseY = pos.y;
    input.fresh = false;
    input.pressed.any = true;
    input.clicks.push({ x: pos.x, y: pos.y, through: input.held.sprint });
  });

  // Keep the canvas focused so Space never scrolls the page.
  canvas.addEventListener('click', () => canvas.focus());
  canvas.setAttribute('tabindex', '0');

  return input;
}

/** Movement direction from the held keys, normalised, or null when idle. */
export function moveDirection(input) {
  let x = 0;
  let y = 0;
  if (input.held.left) x -= 1;
  if (input.held.right) x += 1;
  if (input.held.up) y -= 1;
  if (input.held.down) y += 1;
  if (x === 0 && y === 0) return null;
  const len = Math.hypot(x, y);
  return { x: x / len, y: y / len };
}

/** Clear the edge-triggered presses after main.js has read them. */
export function clearPressed(input) {
  input.pressed.pause = false;
  input.pressed.restart = false;
  input.pressed.mute = false;
  input.pressed.any = false;
}
