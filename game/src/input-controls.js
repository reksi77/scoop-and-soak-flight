// Keyboard + mouse controls. Arrows/WASD pitch and bank, Shift/Ctrl work the
// throttle, Space drops water; the mouse steers by offset from screen centre.
// Discrete keys (pause, mute, restart, upgrades) fire callbacks once per press.

export function createInput(canvas, callbacks) {
  const held = new Set();
  const mouse = { active: false, offsetX: 0, offsetY: 0 };

  const discrete = {
    Space: 'onDrop', Enter: 'onConfirm', KeyP: 'onPause', KeyM: 'onMute',
    KeyR: 'onRestart', Digit1: 'onUpgrade1', Digit2: 'onUpgrade2', Digit3: 'onUpgrade3',
  };

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    const callback = discrete[event.code];
    if (callback && callbacks[callback]) callbacks[callback]();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.active = true;
    mouse.offsetX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    mouse.offsetY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
  });
  canvas.addEventListener('pointerdown', () => {
    if (callbacks.onConfirm) callbacks.onConfirm();
  });
  canvas.addEventListener('pointerleave', () => { mouse.active = false; });

  // Smooth -1..1 axes for the flight model, keyboard winning over mouse.
  return {
    readAxes() {
      let bank = 0, pitch = 0, throttle = 0;
      if (held.has('ArrowLeft') || held.has('KeyA')) bank -= 1;
      if (held.has('ArrowRight') || held.has('KeyD')) bank += 1;
      if (held.has('ArrowUp') || held.has('KeyW')) pitch += 1;   // up arrow = climb
      if (held.has('ArrowDown') || held.has('KeyS')) pitch -= 1;
      if (held.has('ShiftLeft') || held.has('ShiftRight')) throttle += 1;
      if (held.has('ControlLeft') || held.has('ControlRight')) throttle -= 1;
      if (bank === 0 && mouse.active && Math.abs(mouse.offsetX) > 0.14) {
        bank = Math.max(-1, Math.min(1, mouse.offsetX * 1.5));
      }
      if (pitch === 0 && mouse.active && Math.abs(mouse.offsetY) > 0.16) {
        pitch = Math.max(-1, Math.min(1, -mouse.offsetY * 1.4));
      }
      return { bankInput: bank, pitchInput: pitch, throttleInput: throttle };
    },
  };
}
