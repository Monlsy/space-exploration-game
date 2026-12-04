// Keyboard + mouse input: a key set, click-to-navigate, wheel zoom, and edge-triggered
// presses (E, Tab, P, Enter) the game loop consumes once per frame.
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    pressed: new Set(), // consumed by the game each frame
    mouse: { x: 0, y: 0, down: false },
    click: null, // {x, y} in canvas pixels, consumed by the game
    wheel: 0, // accumulated wheel delta, consumed by the game
  };

  const keyName = (e) => {
    const k = e.key.toLowerCase();
    return k === ' ' ? 'space' : k;
  };

  window.addEventListener('keydown', (e) => {
    const k = keyName(e);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(k.toLowerCase()) || k === 'Tab') {
      e.preventDefault();
    }
    if (!e.repeat) input.pressed.add(k);
    input.keys.add(k);
  });
  window.addEventListener('keyup', (e) => input.keys.delete(keyName(e)));
  window.addEventListener('blur', () => { input.keys.clear(); });

  const toCanvas = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
  };
  canvas.addEventListener('mousemove', (e) => {
    const p = toCanvas(e);
    input.mouse.x = p.x; input.mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = toCanvas(e);
    input.mouse.x = p.x; input.mouse.y = p.y;
    input.mouse.down = true;
    if (e.button === 0) input.click = p;
    if (e.button === 2) input.pressed.add('rightclick');
  });
  window.addEventListener('mouseup', () => { input.mouse.down = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); input.wheel += e.deltaY; }, { passive: false });

  return input;
}

export function consumePress(input, key) {
  if (input.pressed.has(key)) {
    input.pressed.delete(key);
    return true;
  }
  return false;
}

export function endFrame(input) {
  input.pressed.clear();
  input.click = null;
  input.wheel = 0;
}
