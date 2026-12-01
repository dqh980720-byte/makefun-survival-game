// The world of Embervale: its terrain, what grows on it, what is built on it,
// and every living thing in it. Nothing here draws or steps the game; it only
// holds the state the other modules read and change.
import { BUILD, DAY, PLAYER, RESOURCE, WOLF, WORLD } from './config.js';
import { intRandom, makeRandom, rangeRandom } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_CAMPFIRE = 'campfire';
export const KIND_WALL = 'wall';
export const KIND_WORKBENCH = 'workbench';

/** A fresh player, standing at the old campfire ring where the game begins. */
export function createPlayer() {
  return {
    x: WORLD.homeX,
    y: WORLD.homeY,
    radius: PLAYER.radius,
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    facing: -Math.PI / 2,
    moving: false,
    swing: 0,
    swingTime: 0,
    attackCooldown: 0,
    hurtFlash: 0,
    hasAxe: false,
    hasTorch: false,
    gatherTarget: null,
    gatherProgress: 0,
  };
}

/** A fresh inventory: everything the player carries, counted, never weighed. */
export function createInventory() {
  return { wood: 0, stone: 0, berry: 0, meal: 0, torch: 0 };
}

/** The whole game state, built from one seed. */
export function createWorld(seed) {
  const rng = makeRandom(seed);
  const world = {
    seed,
    rng,
    day: 1,
    /** Seconds since this day began (daylight first, then night). */
    clock: 8,
    time: 0,
    state: 'title',
    player: createPlayer(),
    inventory: createInventory(),
    nodes: [],
    buildings: [],
    wolves: [],
    pickups: [],
    floaters: [],
    embers: [],
    fireflies: [],
    clouds: [],
    messages: [],
    messageTime: 0,
    kills: 0,
    gathered: 0,
    built: 0,
    wolvesSpawnedTonight: 0,
    nightAnnounced: false,
    dawnAnnounced: false,
    buildOpen: false,
    buildChoice: 'campfire',
    ghost: null,
    over: null,
    stats: { treesFelled: 0, rocksMined: 0, berriesPicked: 0, mealsCooked: 0, wallsRaised: 0 },
  };
  scatterTerrain(world);
  scatterClouds(world);
  scatterFireflies(world);
  // The old campfire ring: one lit fire to start beside, already built.
  world.buildings.push({
    kind: KIND_CAMPFIRE, x: WORLD.homeX, y: WORLD.homeY - 70,
    radius: BUILD.campfire.radius, lit: true, flame: rng() * 10,
  });
  return world;
}

/** Grass tufts, flowers and the pond are decoration; trees, rocks and bushes are gathered. */
function scatterTerrain(world) {
  const { rng } = world;
  world.pond = { x: 560, y: 1420, rx: 260, ry: 150 };
  world.decor = [];
  for (let i = 0; i < 420; i += 1) {
    world.decor.push({
      x: rangeRandom(rng, 60, WORLD.width - 60),
      y: rangeRandom(rng, 60, WORLD.height - 60),
      kind: rng() < 0.72 ? 'tuft' : 'flower',
      hue: rng(),
      size: rangeRandom(rng, 3, 7),
    });
  }
  for (let i = 0; i < RESOURCE.treeTarget; i += 1) world.nodes.push(makeTree(world));
  for (let i = 0; i < RESOURCE.rockTarget; i += 1) world.nodes.push(makeRock(world));
  for (let i = 0; i < RESOURCE.bushTarget; i += 1) world.nodes.push(makeBush(world));
}

export function makeTree(world) {
  const { rng } = world;
  const spot = openSpot(world, 70);
  return {
    kind: KIND_TREE, x: spot.x, y: spot.y, radius: 26,
    hits: RESOURCE.treeHits, sway: rng() * Math.PI * 2,
    tint: 0.85 + rng() * 0.3, size: rangeRandom(rng, 0.85, 1.25),
  };
}

export function makeRock(world) {
  const { rng } = world;
  const spot = openSpot(world, 70);
  return {
    kind: KIND_ROCK, x: spot.x, y: spot.y, radius: 24,
    hits: RESOURCE.rockHits, tint: 0.8 + rng() * 0.35, size: rangeRandom(rng, 0.8, 1.3),
  };
}

export function makeBush(world) {
  const { rng } = world;
  const spot = openSpot(world, 70);
  return {
    kind: KIND_BUSH, x: spot.x, y: spot.y, radius: 22,
    berries: RESOURCE.bushBerries, regrow: 0, size: rangeRandom(rng, 0.85, 1.2),
  };
}

/** A spot clear of the pond, the home camp and other nodes. */
function openSpot(world, margin) {
  const { rng } = world;
  for (let tries = 0; tries < 60; tries += 1) {
    const x = rangeRandom(rng, margin + 40, WORLD.width - margin - 40);
    const y = rangeRandom(rng, margin + 40, WORLD.height - margin - 40);
    const dx = (x - world.pond.x) / (world.pond.rx + margin);
    const dy = (y - world.pond.y) / (world.pond.ry + margin);
    if (dx * dx + dy * dy < 1) continue;
    if (Math.hypot(x - WORLD.homeX, y - WORLD.homeY) < 190) continue;
    if (world.nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 110)) continue;
    return { x, y };
  }
  return { x: rangeRandom(rng, 200, WORLD.width - 200), y: rangeRandom(rng, 200, WORLD.height - 200) };
}

function scatterClouds(world) {
  const { rng } = world;
  for (let i = 0; i < 7; i += 1) {
    world.clouds.push({
      x: rangeRandom(rng, 0, WORLD.width), y: rangeRandom(rng, 0, WORLD.height),
      speed: rangeRandom(rng, 6, 14), size: rangeRandom(rng, 130, 260), shade: rng(),
    });
  }
}

function scatterFireflies(world) {
  const { rng } = world;
  for (let i = 0; i < 46; i += 1) {
    world.fireflies.push({
      x: rangeRandom(rng, 0, WORLD.width), y: rangeRandom(rng, 0, WORLD.height),
      phase: rng() * Math.PI * 2, speed: rangeRandom(rng, 0.4, 1.1),
    });
  }
}

/** How much of the day is gone, 0 at dawn and 1 at the next dawn. */
export function dayProgress(world) {
  return world.clock / (DAY.daySeconds + DAY.nightSeconds);
}

export function isNight(world) {
  return world.clock >= DAY.daySeconds;
}

export function isDusk(world) {
  return world.clock >= DAY.daySeconds - 10 && world.clock < DAY.daySeconds;
}

/** Wolves abroad tonight: more of them, and bolder, with every night survived. */
export function wolvesTonight(world) {
  return 2 + world.day;
}

export function wolfHealth(world) {
  return WOLF.baseHealth + (world.day - 1) * WOLF.healthPerNight;
}

export function wolfSpeed(world) {
  return WOLF.speed + (world.day - 1) * WOLF.speedPerNight;
}

/** A gloomwolf, spawned at the dark edge of the world, hunting the player. */
export function spawnWolf(world, nearPlayer) {
  const { rng } = world;
  const angle = rng() * Math.PI * 2;
  const distance = nearPlayer ? rangeRandom(rng, 420, 620) : rangeRandom(rng, 700, 900);
  const x = Math.max(60, Math.min(WORLD.width - 60, world.player.x + Math.cos(angle) * distance));
  const y = Math.max(60, Math.min(WORLD.height - 60, world.player.y + Math.sin(angle) * distance));
  const wolf = {
    x, y, radius: WOLF.radius,
    health: wolfHealth(world), maxHealth: wolfHealth(world),
    speed: wolfSpeed(world), attackCooldown: 0, hurtFlash: 0,
    lunge: 0, phase: rng() * Math.PI * 2,
    brute: world.day >= 4 && rng() < 0.3,
  };
  if (wolf.brute) {
    wolf.radius = 30;
    wolf.health *= 1.8;
    wolf.maxHealth = wolf.health;
  }
  world.wolves.push(wolf);
  world.wolvesSpawnedTonight += 1;
  return wolf;
}

/** A short line of news at the top of the screen. */
export function announce(world, text) {
  world.messages.push(text);
  if (world.messages.length > 3) world.messages.shift();
  world.messageTime = 4;
}

/** The nearest lit campfire, or null when the player stands in the cold dark. */
export function nearestCampfire(world) {
  let best = null;
  let bestDistance = Infinity;
  for (const building of world.buildings) {
    if (building.kind !== KIND_CAMPFIRE || !building.lit) continue;
    const distance = Math.hypot(building.x - world.player.x, building.y - world.player.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = building;
    }
  }
  return best === null ? null : { building: best, distance: bestDistance };
}

/** The nearest workbench, or null. */
export function nearestWorkbench(world) {
  let best = null;
  let bestDistance = Infinity;
  for (const building of world.buildings) {
    if (building.kind !== KIND_WORKBENCH) continue;
    const distance = Math.hypot(building.x - world.player.x, building.y - world.player.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = building;
    }
  }
  return best === null ? null : { building: best, distance: bestDistance };
}

export { intRandom };
