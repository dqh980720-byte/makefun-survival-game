// Keyboard and mouse, read fresh each frame: which keys are held, which were
// just pressed, and where the pointer is in world coordinates.
export function createInput() {
  return {
    keys: new Set(),
    pressed: new Set(),
    mouseX: 0,
    mouseY: 0,
    mouseWorldX: 0,
    mouseWorldY: 0,
    mouseDown: false,
    mousePressed: false,
    wheel: 0,
  };
}

export function attachInput(input, canvas, toWorld) {
  const keyName = (event) => event.key.toLowerCase();
  window.addEventListener('keydown', (event) => {
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(keyName(event))) event.preventDefault();
    if (!event.repeat) input.pressed.add(keyName(event));
    input.keys.add(keyName(event));
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(keyName(event));
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.mouseDown = false;
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
    const world = toWorld(input.mouseX, input.mouseY);
    input.mouseWorldX = world.x;
    input.mouseWorldY = world.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    input.mouseDown = true;
    input.mousePressed = true;
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
    const world = toWorld(input.mouseX, input.mouseY);
    input.mouseWorldX = world.x;
    input.mouseWorldY = world.y;
  });
  window.addEventListener('mouseup', () => {
    input.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}

/** True while the key is held down. */
export function keyHeld(input, ...names) {
  return names.some((name) => input.keys.has(name));
}

/** True only on the frame the key went down. */
export function keyPressed(input, ...names) {
  return names.some((name) => input.pressed.has(name));
}

/** Clear the just-pressed edges at the end of each frame. */
export function endFrameInput(input) {
  input.pressed.clear();
  input.mousePressed = false;
}
