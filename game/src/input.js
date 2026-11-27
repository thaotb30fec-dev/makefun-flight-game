// Keyboard and mouse input for Ridgeline Run. Steering is read every frame as a
// pair of -1..1 axes (bank and pitch) plus a throttle nudge; one-shot actions
// (confirm, pause, mute, restart, boost) are consumed through takeActions so a
// single press never fires twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;
export const ACTION_BOOST = 16;

const KEYMAP = {
  Enter: ACTION_CONFIRM,
  Space: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyM: ACTION_MUTE,
  KeyR: ACTION_RESTART,
  ShiftLeft: ACTION_BOOST,
  ShiftRight: ACTION_BOOST,
};

export function createInput(canvas) {
  const keys = new Set();
  let queued = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseActive = false;
  let mouseDown = false;
  let mouseSeenAt = 0;

  function onKeyDown(event) {
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    const action = KEYMAP[event.code];
    if (action !== undefined) queued |= action;
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onPointerMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouseY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    mouseActive = true;
    mouseSeenAt = performance.now();
  }

  function onPointerDown(event) {
    onPointerMove(event);
    mouseDown = true;
    queued |= ACTION_CONFIRM;
  }

  function onPointerUp() {
    mouseDown = false;
  }

  function onBlur() {
    keys.clear();
    mouseDown = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);

  function axis(negative, positive) {
    return (keys.has(positive) ? 1 : 0) - (keys.has(negative) ? 1 : 0);
  }

  return {
    /** One-shot actions since the last call; reading clears them. */
    takeActions() {
      const out = queued;
      queued = 0;
      return out;
    },

    /** Steering for this frame: bank -1..1, pitch -1..1 (up is positive), throttle -1..1. */
    steering() {
      let steer = axis('ArrowLeft', 'ArrowRight') + axis('KeyA', 'KeyD');
      let pitch = axis('ArrowDown', 'ArrowUp') + axis('KeyS', 'KeyW');
      // Shift (either side) feeds the throttle, Control bleeds it off; holding
      // the mouse button feeds it too. The world turns this nudge into a
      // throttle level that persists between frames.
      let throttle = axis('ControlLeft', 'ShiftLeft') + axis('ControlRight', 'ShiftRight');
      // The mouse steers only while it is moving over the canvas; a stale
      // pointer from minutes ago must not keep banking the plane.
      if (mouseActive && performance.now() - mouseSeenAt < 2500) {
        steer += mouseX * 1.4;
        pitch += -mouseY * 1.2;
      }
      if (mouseDown) throttle += 1;
      const clamp = (v) => Math.max(-1, Math.min(1, v));
      return { steer: clamp(steer), pitch: clamp(pitch), throttle: clamp(throttle) };
    },
  };
}
