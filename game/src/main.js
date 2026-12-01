// Embervale: the bootstrap. It opens the canvas, reads ?shot= and ?seed=,
// runs the game loop, and keeps the camera on the player.
import { VIEW, WORLD } from './config.js';
import { createWorld } from './world.js';
import { attachInput, createInput } from './input.js';
import { stepWorld } from './update.js';
import { render } from './render.js';
import { stageShot } from './shots.js';
import { initAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? '7') || 7;

let world = createWorld(seed);
const input = createInput();
const camera = { x: 0, y: 0 };

/** The camera follows the player, clamped to the vale. */
function updateCamera() {
  const player = world.player;
  camera.x = Math.max(0, Math.min(WORLD.width - VIEW.width, player.x - VIEW.width / 2));
  camera.y = Math.max(0, Math.min(WORLD.height - VIEW.height, player.y - VIEW.height / 2));
}

function toWorld(screenX, screenY) {
  return { x: screenX + camera.x, y: screenY + camera.y };
}

attachInput(input, canvas, toWorld);
window.addEventListener('pointerdown', initAudio, { once: true });
window.addEventListener('keydown', initAudio, { once: true });

if (shotName !== null) {
  world = stageShot(shotName, world);
  updateCamera();
  render(ctx, world, camera);
  // A few frames of flame and firefly motion, then the frame is ready.
  let frames = 0;
  const settle = () => {
    frames += 1;
    world.time += 1 / 30;
    render(ctx, world, camera);
    if (frames < 12) requestAnimationFrame(settle);
    else window.__shotReady = true;
  };
  requestAnimationFrame(settle);
} else {
  let last = performance.now();
  let statusTimer = 0;
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (world.restart) {
      world = createWorld(seed);
      world.state = 'playing';
    }
    stepWorld(world, input, dt);
    updateCamera();
    render(ctx, world, camera);
    statusTimer += dt;
    if (statusTimer > 1 && status !== null) {
      statusTimer = 0;
      status.textContent = world.state === 'playing'
        ? `Day ${world.day}, health ${Math.ceil(world.player.health)}, hunger ${Math.ceil(world.player.hunger)}, wood ${world.inventory.wood}, stone ${world.inventory.stone}, berries ${world.inventory.berry}.`
        : world.state;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

window.__embervale = { get world() { return world; } };
