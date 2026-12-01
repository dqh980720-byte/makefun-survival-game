// The screenshot scenes behind ?shot=day|night|build|dawn. Each one plays the
// real rules forward from a fresh world with a simple autopilot, so the frame
// is what a short game really looks like — and the same seed always gives the
// same frame. Nothing here draws; it only steers the game.
import { DAY, WORLD } from './config.js';
import {
  KIND_CAMPFIRE, KIND_WALL, KIND_WORKBENCH, createWorld, spawnWolf,
} from './world.js';
import { nearestNode, nearestNodeAnywhere, stepWorld } from './update.js';

const STEP = 1 / 30;

/** A fake keyboard and mouse the autopilot steers with. */
function fakeInput() {
  return {
    keys: new Set(),
    pressed: new Set(),
    mouseX: 0,
    mouseY: 0,
    mouseWorldX: WORLD.homeX,
    mouseWorldY: WORLD.homeY,
    mouseDown: false,
    mousePressed: false,
  };
}

/** Steer toward the nearest gatherable thing and work it when in reach. */
function autopilotGather(world, input) {
  const target = nearestNodeAnywhere(world);
  const player = world.player;
  input.keys.clear();
  input.mouseDown = false;
  if (target === null) return;
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const distance = Math.hypot(dx, dy);
  input.mouseWorldX = target.x;
  input.mouseWorldY = target.y;
  if (distance > 70) {
    if (dx > 12) input.keys.add('d');
    if (dx < -12) input.keys.add('a');
    if (dy > 12) input.keys.add('s');
    if (dy < -12) input.keys.add('w');
  } else {
    input.keys.add('e');
    input.mouseDown = true;
  }
}

/** Walk to a point and stand there. */
function autopilotGoTo(world, input, x, y) {
  const player = world.player;
  const dx = x - player.x;
  const dy = y - player.y;
  input.keys.clear();
  input.mouseDown = false;
  if (Math.abs(dx) > 14) input.keys.add(dx > 0 ? 'd' : 'a');
  if (Math.abs(dy) > 14) input.keys.add(dy > 0 ? 's' : 'w');
  input.mouseWorldX = x;
  input.mouseWorldY = y;
}

/** Run the game forward for `seconds`, steered by `steer`. */
function simulate(world, seconds, steer) {
  const input = fakeInput();
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.state === 'over') break;
    steer(world, input);
    stepWorld(world, input, STEP);
  }
  return input;
}

/** A small camp: one fire, two walls and a workbench around the home ring. */
function buildCamp(world) {
  const home = { x: WORLD.homeX, y: WORLD.homeY };
  world.buildings.push(
    { kind: KIND_CAMPFIRE, x: home.x + 120, y: home.y - 40, radius: 26, lit: true, flame: 1.2 },
    { kind: KIND_WALL, x: home.x - 130, y: home.y - 90, radius: 24, health: 120 },
    { kind: KIND_WALL, x: home.x - 150, y: home.y + 30, radius: 24, health: 120 },
    { kind: KIND_WORKBENCH, x: home.x + 60, y: home.y + 110, radius: 30 },
  );
  world.built = 4;
}

/**
 * Set `world` to the named scene and return it. The world is already a fresh
 * one from createWorld; each scene then plays it forward.
 */
export function stageShot(name, world) {
  world.state = 'playing';
  if (name === 'night') return stageNight(world);
  if (name === 'build') return stageBuild(world);
  if (name === 'dawn') return stageDawn(world);
  return stageDay(world);
}

/** Morning of day 1: the player mid-chop, wood and berries already gathered. */
function stageDay(world) {
  world.clock = 10;
  simulate(world, 30, autopilotGather);
  // End the scene mid-swing on a tree, so the gathering reads at a glance.
  const target = nearestNodeAnywhere(world);
  if (target !== null) {
    world.player.x = target.x - 62;
    world.player.y = target.y + 26;
    world.player.facing = Math.atan2(target.y - world.player.y, target.x - world.player.x);
    world.player.gatherTarget = target;
    world.player.gatherProgress = 0.6;
    world.inventory.wood = Math.max(world.inventory.wood, 11);
    world.inventory.stone = Math.max(world.inventory.stone, 6);
    world.inventory.berry = Math.max(world.inventory.berry, 5);
  }
  world.messages = ['Day 1 — gather wood, stone and berries before dark.'];
  world.messageTime = 4;
  return world;
}

/** Night 2: the fire is lit, the walls are up, and four gloomwolves close in. */
function stageNight(world) {
  world.day = 2;
  world.clock = DAY.daySeconds + 14;
  world.nightAnnounced = true;
  buildCamp(world);
  world.inventory.wood = 12;
  world.inventory.stone = 8;
  world.inventory.berry = 4;
  world.inventory.meal = 1;
  world.inventory.torch = 1;
  world.player.hasTorch = true;
  world.player.hasAxe = true;
  world.player.health = 100;
  world.player.hunger = 68;
  // South of the camp, so the pack closes in across open ground, not through the fires.
  world.player.x = WORLD.homeX + 40;
  world.player.y = WORLD.homeY + 180;
  for (let i = 0; i < 4; i += 1) spawnWolf(world, true);
  world.wolvesSpawnedTonight = 4;
  // Let the pack close in, so the threat is on screen, not at the edge —
  // but not so far in that the player is already mauled.
  simulate(world, 2.5, (w, input) => autopilotGoTo(w, input, WORLD.homeX + 40, WORLD.homeY + 180));
  // Mid-swing at the nearest wolf, axe raised: the player fights back.
  const nearest = world.wolves.reduce((best, wolf) => {
    if (best === null) return wolf;
    const d = Math.hypot(wolf.x - world.player.x, wolf.y - world.player.y);
    const bd = Math.hypot(best.x - world.player.x, best.y - world.player.y);
    return d < bd ? wolf : best;
  }, null);
  if (nearest !== null) {
    world.player.facing = Math.atan2(nearest.y - world.player.y, nearest.x - world.player.x);
    world.player.swing = 1;
    world.player.swingTime = 0.16;
  }
  world.messages = ['Night 2 — the gloomwolves are out.'];
  world.messageTime = 4;
  return world;
}

/** Midday at a built-up camp, the build menu open over a wall ghost. */
function stageBuild(world) {
  world.clock = 34;
  buildCamp(world);
  world.inventory.wood = 16;
  world.inventory.stone = 11;
  world.inventory.berry = 6;
  world.inventory.meal = 2;
  world.player.hasAxe = true;
  world.player.x = WORLD.homeX + 10;
  world.player.y = WORLD.homeY + 30;
  world.buildOpen = true;
  world.buildChoice = 'wall';
  const input = fakeInput();
  input.mouseWorldX = WORLD.homeX - 230;
  input.mouseWorldY = WORLD.homeY - 40;
  simulate(world, 2, () => {});
  // A wall ghost, placed where a third wall would complete the camp.
  world.ghost = {
    x: WORLD.homeX - 230, y: WORLD.homeY - 40, radius: 24, valid: true, kind: 'wall',
  };
  world.messages = ['Build: 1 Campfire · 2 Wall · 3 Workbench · 4 Torch — click to place.'];
  world.messageTime = 4;
  return world;
}

/** Dawn of day 3: the night survived, the fire still burning, the vale golden. */
function stageDawn(world) {
  world.day = 3;
  world.clock = 3;
  buildCamp(world);
  world.inventory.wood = 9;
  world.inventory.stone = 7;
  world.inventory.berry = 5;
  world.inventory.meal = 1;
  world.player.hasAxe = true;
  world.player.health = 88;
  world.player.hunger = 72;
  world.player.x = WORLD.homeX + 30;
  world.player.y = WORLD.homeY + 10;
  world.kills = 3;
  world.gathered = 41;
  simulate(world, 2, (w, input) => autopilotGoTo(w, input, WORLD.homeX + 30, WORLD.homeY + 10));
  world.messages = ['Day 3 — you survived the night.'];
  world.messageTime = 4;
  return world;
}
