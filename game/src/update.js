// One step of Embervale: the clock, the hunger, the wolves, the gathering,
// the building and the crafting. Pure logic — it never draws a pixel.
import {
  BUILD, CRAFT, DAY, PLAYER, RESOURCE, WOLF, WORLD,
} from './config.js';
import {
  KIND_BUSH, KIND_CAMPFIRE, KIND_ROCK, KIND_TREE, KIND_WALL, KIND_WORKBENCH,
  announce, isDusk, isNight, makeBush, makeRock, makeTree, nearestCampfire,
  nearestWorkbench, spawnWolf, wolvesTonight,
} from './world.js';
import { endFrameInput, keyHeld, keyPressed } from './input.js';
import { sfx } from './audio.js';

const TWO_PI = Math.PI * 2;

/** One frame of play. `input` is the live keyboard/mouse state. */
export function stepWorld(world, input, dt) {
  if (world.state === 'title') {
    if (keyPressed(input, 'enter', ' ') || input.mousePressed) {
      world.state = 'playing';
      announce(world, 'Day 1 — gather wood, stone and berries before dark.');
      sfx.dawn();
    }
    endFrameInput(input);
    return;
  }
  if (world.state === 'over') {
    if (keyPressed(input, 'r')) world.restart = true;
    endFrameInput(input);
    return;
  }
  if (keyPressed(input, 'p', 'escape')) world.paused = !world.paused;
  if (world.paused) {
    endFrameInput(input);
    return;
  }

  world.time += dt;
  stepClock(world, dt);
  stepPlayer(world, input, dt);
  stepGathering(world, input, dt);
  stepAttack(world, input, dt);
  stepBuilding(world, input, dt);
  stepCrafting(world, input, dt);
  stepWolves(world, dt);
  stepNeeds(world, dt);
  stepPickups(world, dt);
  stepAmbience(world, dt);
  stepMessages(world, dt);
  endFrameInput(input);
}

/** Advance the day; dusk, nightfall and dawn each change the game. */
function stepClock(world, dt) {
  const before = world.clock;
  world.clock += dt;
  const total = DAY.daySeconds + DAY.nightSeconds;
  if (!world.duskAnnounced && world.clock >= DAY.daySeconds - 10 && before < DAY.daySeconds - 10) {
    world.duskAnnounced = true;
    announce(world, 'Dusk — night is coming. Get back to your fire.');
  }
  if (!world.nightAnnounced && world.clock >= DAY.daySeconds && before < DAY.daySeconds) {
    world.nightAnnounced = true;
    world.wolvesSpawnedTonight = 0;
    world.spawnTimer = 0;
    announce(world, `Night ${world.day} — the gloomwolves are out.`);
    sfx.night();
    spawnWolf(world, true);
    spawnWolf(world, true);
  }
  if (world.clock >= total) {
    world.clock = 0;
    world.day += 1;
    world.duskAnnounced = false;
    world.nightAnnounced = false;
    if (world.day > DAY.nightsToWin) {
      endGame(world, true, 'You lived to see the eighth dawn.');
      return;
    }
    announce(world, `Day ${world.day} — you survived the night.`);
    sfx.dawn();
    regrowAtDawn(world);
  }
}

/** Fresh trees and rocks drift in with the dawn; bushes fruit again. */
function regrowAtDawn(world) {
  const count = (kind) => world.nodes.filter((n) => n.kind === kind).length;
  while (count(KIND_TREE) < RESOURCE.treeTarget) world.nodes.push(makeTree(world));
  while (count(KIND_ROCK) < RESOURCE.rockTarget) world.nodes.push(makeRock(world));
  for (const node of world.nodes) {
    if (node.kind === KIND_BUSH && node.berries === 0) {
      node.berries = RESOURCE.bushBerries;
      node.regrow = 0;
    }
  }
}

/** Walk with WASD or arrows; the mouse aims the axe. */
function stepPlayer(world, input, dt) {
  const player = world.player;
  let dx = 0;
  let dy = 0;
  if (keyHeld(input, 'w', 'arrowup')) dy -= 1;
  if (keyHeld(input, 's', 'arrowdown')) dy += 1;
  if (keyHeld(input, 'a', 'arrowleft')) dx -= 1;
  if (keyHeld(input, 'd', 'arrowright')) dx += 1;
  const length = Math.hypot(dx, dy);
  player.moving = length > 0;
  if (length > 0) {
    dx /= length;
    dy /= length;
    player.facing = Math.atan2(dy, dx);
    moveCircle(world, player, dx * PLAYER.speed * dt, dy * PLAYER.speed * dt, true);
  }
  const mouseDx = input.mouseWorldX - player.x;
  const mouseDy = input.mouseWorldY - player.y;
  if (Math.hypot(mouseDx, mouseDy) > 30) player.facing = Math.atan2(mouseDy, mouseDx);
  player.attackCooldown = Math.max(0, player.attackCooldown - dt);
  player.hurtFlash = Math.max(0, player.hurtFlash - dt);
  player.swingTime = Math.max(0, player.swingTime - dt);
  if (player.swingTime <= 0) player.swing = 0;
}

/** Move a circle, then push it out of trees, rocks, buildings, the pond and the world's edge. */
export function moveCircle(world, body, dx, dy, isPlayer) {
  body.x += dx;
  body.y += dy;
  body.x = Math.max(body.radius + 20, Math.min(WORLD.width - body.radius - 20, body.x));
  body.y = Math.max(body.radius + 20, Math.min(WORLD.height - body.radius - 20, body.y));
  for (const node of world.nodes) {
    if (node.kind === KIND_BUSH) continue;
    pushOut(body, node);
  }
  collideBuildings(world, body);
}

/** Resolve one circle against one obstacle, by pushing the mover out. */
function pushOut(mover, obstacle) {
  const dx = mover.x - obstacle.x;
  const dy = mover.y - obstacle.y;
  const distance = Math.hypot(dx, dy);
  const min = mover.radius + obstacle.radius;
  if (distance >= min || distance === 0) return;
  const push = (min - distance) / distance;
  mover.x += dx * push;
  mover.y += dy * push;
}

/** Walls, campfires and workbenches are solid for the player and the wolves. */
export function collideBuildings(world, body) {
  for (const building of world.buildings) {
    pushOut(body, building);
  }
  // The pond is cold and deep: nobody walks on it.
  const pond = world.pond;
  const dx = (body.x - pond.x) / (pond.rx + body.radius);
  const dy = (body.y - pond.y) / (pond.ry + body.radius);
  if (dx * dx + dy * dy < 1) {
    const angle = Math.atan2(body.y - pond.y, body.x - pond.x);
    body.x = pond.x + Math.cos(angle) * (pond.rx + body.radius);
    body.y = pond.y + Math.sin(angle) * (pond.ry + body.radius);
  }
}

/** The nearest thing the player can gather, within reach. */
export function nearestNode(world) {
  const player = world.player;
  let best = null;
  let bestDistance = Infinity;
  for (const node of world.nodes) {
    if (node.kind === KIND_BUSH && node.berries === 0) continue;
    const distance = Math.hypot(node.x - player.x, node.y - player.y);
    if (distance < PLAYER.gatherRange + node.radius && distance < bestDistance) {
      bestDistance = distance;
      best = node;
    }
  }
  return best;
}

/** The nearest gatherable thing anywhere in the vale, however far away. */
export function nearestNodeAnywhere(world) {
  const player = world.player;
  let best = null;
  let bestDistance = Infinity;
  for (const node of world.nodes) {
    if (node.kind === KIND_BUSH && node.berries === 0) continue;
    const distance = Math.hypot(node.x - player.x, node.y - player.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = node;
    }
  }
  return best;
}

function stepGathering(world, input, dt) {
  const player = world.player;
  const target = nearestNode(world);
  player.gatherTarget = target;
  const gathering = target !== null
    && (keyHeld(input, 'e') || (input.mouseDown && input.mouseWorldX !== undefined
      && Math.hypot(input.mouseWorldX - target.x, input.mouseWorldY - target.y) < target.radius + 60));
  if (!gathering) {
    player.gatherProgress = 0;
    return;
  }
  const seconds = player.hasAxe ? PLAYER.axeGatherSeconds : PLAYER.gatherSeconds;
  player.gatherProgress += dt / seconds;
  if (player.gatherProgress >= 1) {
    player.gatherProgress = 0;
    harvestNode(world, target);
  }
}

function harvestNode(world, node) {
  const inv = world.inventory;
  if (node.kind === KIND_TREE) {
    inv.wood += RESOURCE.treeWood;
    node.hits -= 1;
    world.gathered += RESOURCE.treeWood;
    world.stats.treesFelled += node.hits === 0 ? 1 : 0;
    floater(world, node.x, node.y - 40, `+${RESOURCE.treeWood} Wood`, '#ffd27a');
    sfx.chop();
    if (node.hits <= 0) {
      world.nodes = world.nodes.filter((n) => n !== node);
      burstEmbers(world, node.x, node.y, 10, '#7ec850');
    }
  } else if (node.kind === KIND_ROCK) {
    inv.stone += RESOURCE.rockStone;
    node.hits -= 1;
    world.gathered += RESOURCE.rockStone;
    world.stats.rocksMined += node.hits === 0 ? 1 : 0;
    floater(world, node.x, node.y - 40, `+${RESOURCE.rockStone} Stone`, '#cfd6dd');
    sfx.chop();
    if (node.hits <= 0) {
      world.nodes = world.nodes.filter((n) => n !== node);
      burstEmbers(world, node.x, node.y, 10, '#b9c2c9');
    }
  } else if (node.kind === KIND_BUSH) {
    inv.berry += node.berries;
    world.gathered += node.berries;
    world.stats.berriesPicked += node.berries;
    floater(world, node.x, node.y - 40, `+${node.berries} Berries`, '#ff7a9e');
    node.berries = 0;
    node.regrow = RESOURCE.bushRegrowSeconds;
    sfx.pickup();
  }
}

/** Space, or a click on a wolf, swings the axe. */
function stepAttack(world, input, dt) {
  const player = world.player;
  const clickedWolf = input.mousePressed && nearestWolfInRange(world, PLAYER.attackRange + 40) !== null;
  if (!keyPressed(input, ' ') && !clickedWolf) return;
  if (player.attackCooldown > 0) return;
  player.attackCooldown = PLAYER.attackCooldown;
  player.swing = 1;
  player.swingTime = 0.22;
  const damage = player.hasAxe ? PLAYER.axeDamage : PLAYER.attackDamage;
  let hitAny = false;
  for (const wolf of [...world.wolves]) {
    const distance = Math.hypot(wolf.x - player.x, wolf.y - player.y);
    if (distance > PLAYER.attackRange + wolf.radius) continue;
    const angle = Math.atan2(wolf.y - player.y, wolf.x - player.x);
    let diff = Math.abs(angle - player.facing) % TWO_PI;
    if (diff > Math.PI) diff = TWO_PI - diff;
    if (diff > PLAYER.attackArc) continue;
    hitAny = true;
    damageWolf(world, wolf, damage, angle);
  }
  if (hitAny) sfx.chop();
}

export function nearestWolfInRange(world, range) {
  const player = world.player;
  let best = null;
  let bestDistance = Infinity;
  for (const wolf of world.wolves) {
    const distance = Math.hypot(wolf.x - player.x, wolf.y - player.y);
    if (distance < range + wolf.radius && distance < bestDistance) {
      bestDistance = distance;
      best = wolf;
    }
  }
  return best;
}

function damageWolf(world, wolf, damage, angle) {
  wolf.health -= damage;
  wolf.hurtFlash = 0.25;
  wolf.x += Math.cos(angle) * 26;
  wolf.y += Math.sin(angle) * 26;
  floater(world, wolf.x, wolf.y - 34, `-${damage}`, '#ff5d5d');
  burstEmbers(world, wolf.x, wolf.y, 6, '#ff5d5d');
  if (wolf.health <= 0) {
    world.wolves = world.wolves.filter((w) => w !== wolf);
    world.kills += 1;
    world.pickups.push({ x: wolf.x, y: wolf.y, kind: 'haunch', life: 25 });
    floater(world, wolf.x, wolf.y - 50, 'Wolf down! +1 haunch', '#ffd27a');
    announce(world, 'A gloomwolf falls — it dropped a haunch. Cook it at a fire.');
    sfx.wolfDie();
  }
}

/** The build menu: choose with 1-4, place with a click, cancel with B or right-click. */
function stepBuilding(world, input, dt) {
  if (keyPressed(input, 'b')) {
    world.buildOpen = !world.buildOpen;
    if (world.buildOpen) announce(world, 'Build: 1 Campfire · 2 Wall · 3 Workbench · 4 Torch — click to place.');
  }
  if (world.buildOpen) {
    if (keyPressed(input, '1')) world.buildChoice = 'campfire';
    if (keyPressed(input, '2')) world.buildChoice = 'wall';
    if (keyPressed(input, '3')) world.buildChoice = 'workbench';
    if (keyPressed(input, '4')) {
      craftTorch(world);
      world.buildOpen = false;
    }
    updateGhost(world, input);
    if (input.mousePressed && world.ghost !== null) placeBuilding(world);
  } else {
    world.ghost = null;
  }
}

function updateGhost(world, input) {
  const choice = world.buildChoice;
  const radius = choice === 'campfire' ? BUILD.campfire.radius : choice === 'wall' ? BUILD.wall.radius : BUILD.workbench.radius;
  const x = input.mouseWorldX;
  const y = input.mouseWorldY;
  let valid = canAfford(world, choice) && x > 60 && x < WORLD.width - 60 && y > 60 && y < WORLD.height - 60;
  if (valid) {
    const pond = world.pond;
    const dx = (x - pond.x) / (pond.rx + radius);
    const dy = (y - pond.y) / (pond.ry + radius);
    if (dx * dx + dy * dy < 1) valid = false;
    if (valid && world.nodes.some((n) => Math.hypot(n.x - x, n.y - y) < n.radius + radius + 8)) valid = false;
    if (valid && world.buildings.some((b) => Math.hypot(b.x - x, b.y - y) < b.radius + radius + 8)) valid = false;
    if (valid && Math.hypot(world.player.x - x, world.player.y - y) < radius + 30) valid = false;
  }
  world.ghost = { x, y, radius, valid, kind: choice };
}

function canAfford(world, choice) {
  const inv = world.inventory;
  if (choice === 'campfire') return inv.wood >= BUILD.campfire.wood && inv.stone >= BUILD.campfire.stone;
  if (choice === 'wall') return inv.wood >= BUILD.wall.wood;
  if (choice === 'workbench') return inv.wood >= BUILD.workbench.wood && inv.stone >= BUILD.workbench.stone;
  return false;
}

function placeBuilding(world) {
  const ghost = world.ghost;
  if (ghost === null || !ghost.valid) return;
  const inv = world.inventory;
  const kind = ghost.kind;
  if (kind === 'campfire') {
    inv.wood -= BUILD.campfire.wood;
    inv.stone -= BUILD.campfire.stone;
    world.buildings.push({ kind: KIND_CAMPFIRE, x: ghost.x, y: ghost.y, radius: BUILD.campfire.radius, lit: true, flame: 0 });
  } else if (kind === 'wall') {
    inv.wood -= BUILD.wall.wood;
    world.buildings.push({ kind: KIND_WALL, x: ghost.x, y: ghost.y, radius: BUILD.wall.radius, health: BUILD.wall.health });
    world.stats.wallsRaised += 1;
  } else if (kind === 'workbench') {
    inv.wood -= BUILD.workbench.wood;
    inv.stone -= BUILD.workbench.stone;
    world.buildings.push({ kind: KIND_WORKBENCH, x: ghost.x, y: ghost.y, radius: BUILD.workbench.radius });
  }
  world.built += 1;
  burstEmbers(world, ghost.x, ghost.y, 14, '#ffd27a');
  floater(world, ghost.x, ghost.y - 44, kind === 'wall' ? 'Wall raised!' : kind === 'campfire' ? 'Campfire lit!' : 'Workbench built!', '#ffd27a');
  sfx.build();
}

function craftTorch(world) {
  const inv = world.inventory;
  if (inv.wood < BUILD.torch.wood || inv.berry < BUILD.torch.berry) {
    announce(world, 'A torch needs 2 wood and 1 berry.');
    return;
  }
  inv.wood -= BUILD.torch.wood;
  inv.berry -= BUILD.torch.berry;
  inv.torch += 1;
  world.player.hasTorch = true;
  announce(world, 'Torch crafted — its light follows you into the dark.');
  sfx.craft();
}

/** Eat with Q, cook at a fire with C, forge an axe at a workbench with F. */
function stepCrafting(world, input, dt) {
  const inv = world.inventory;
  if (keyPressed(input, 'q')) {
    if (inv.berry > 0) {
      inv.berry -= 1;
      world.player.hunger = Math.min(PLAYER.maxHunger, world.player.hunger + CRAFT.berryHunger);
      floater(world, world.player.x, world.player.y - 46, `+${CRAFT.berryHunger} Hunger`, '#ff7a9e');
      sfx.eat();
    } else if (inv.meal > 0) {
      inv.meal -= 1;
      world.player.hunger = Math.min(PLAYER.maxHunger, world.player.hunger + CRAFT.mealHunger);
      world.player.health = Math.min(PLAYER.maxHealth, world.player.health + CRAFT.mealHeal);
      floater(world, world.player.x, world.player.y - 46, `+${CRAFT.mealHunger} Hunger`, '#ffd27a');
      sfx.eat();
    } else {
      announce(world, 'Nothing to eat — pick berries from the bushes.');
    }
  }
  if (keyPressed(input, 'c')) {
    const fire = nearestCampfire(world);
    if (fire === null || fire.distance > 150) {
      announce(world, 'Cooking needs a lit campfire nearby.');
    } else if (inv.berry < CRAFT.mealBerries) {
      announce(world, `A cooked meal needs ${CRAFT.mealBerries} berries.`);
    } else {
      inv.berry -= CRAFT.mealBerries;
      inv.meal += 1;
      world.stats.mealsCooked += 1;
      floater(world, world.player.x, world.player.y - 46, 'Cooked meal!', '#ffd27a');
      sfx.cook();
    }
  }
  if (keyPressed(input, 'f')) {
    const bench = nearestWorkbench(world);
    if (bench === null || bench.distance > 150) {
      announce(world, 'Forging needs a workbench nearby — build one with B.');
    } else if (world.player.hasAxe) {
      announce(world, 'You already carry the stone axe.');
    } else if (inv.wood < CRAFT.axeWood || inv.stone < CRAFT.axeStone) {
      announce(world, `A stone axe needs ${CRAFT.axeWood} wood and ${CRAFT.axeStone} stone.`);
    } else {
      inv.wood -= CRAFT.axeWood;
      inv.stone -= CRAFT.axeStone;
      world.player.hasAxe = true;
      announce(world, 'Stone axe forged — faster gathering, harder hits.');
      sfx.craft();
    }
  }
}

/** Wolves hunt at night: they trickle in, circle the firelight, and close in. */
function stepWolves(world, dt) {
  if (!isNight(world)) return;
  world.spawnTimer = (world.spawnTimer ?? 0) + dt;
  if (world.wolvesSpawnedTonight < wolvesTonight(world) && world.spawnTimer > 6) {
    world.spawnTimer = 0;
    spawnWolf(world, true);
    if (world.wolves.length > 0) sfx.snarl();
  }
  const player = world.player;
  const fearless = world.day >= WOLF.fearlessNight;
  for (const wolf of [...world.wolves]) {
    wolf.attackCooldown = Math.max(0, wolf.attackCooldown - dt);
    wolf.hurtFlash = Math.max(0, wolf.hurtFlash - dt);
    wolf.phase += dt * 3;
    const dx = player.x - wolf.x;
    const dy = player.y - wolf.y;
    const distance = Math.hypot(dx, dy) || 1;
    let mx = dx / distance;
    let my = dy / distance;
    // Firelight holds them back — until the later nights, when hunger wins.
    if (!fearless) {
      for (const building of world.buildings) {
        if (building.kind !== KIND_CAMPFIRE || !building.lit) continue;
        const fireDx = wolf.x - building.x;
        const fireDy = wolf.y - building.y;
        const fireDistance = Math.hypot(fireDx, fireDy);
        if (fireDistance < WOLF.fireKeepAway) {
          const push = (WOLF.fireKeepAway - fireDistance) / WOLF.fireKeepAway;
          mx += (fireDx / (fireDistance || 1)) * push * 1.6;
          my += (fireDy / (fireDistance || 1)) * push * 1.6;
        }
      }
    }
    // Wolves keep their distance from each other.
    for (const other of world.wolves) {
      if (other === wolf) continue;
      const ox = wolf.x - other.x;
      const oy = wolf.y - other.y;
      const od = Math.hypot(ox, oy);
      if (od > 0 && od < 56) {
        mx += (ox / od) * 0.7;
        my += (oy / od) * 0.7;
      }
    }
    const moveLength = Math.hypot(mx, my) || 1;
    const step = wolf.speed * dt;
    wolf.x += (mx / moveLength) * step;
    wolf.y += (my / moveLength) * step;
    collideBuildings(world, wolf);
    wolf.x = Math.max(40, Math.min(WORLD.width - 40, wolf.x));
    wolf.y = Math.max(40, Math.min(WORLD.height - 40, wolf.y));
    // Chew through a wall that stands between wolf and supper.
    const wall = nearestWall(world, wolf, 72);
    if (wall !== null && distance > 160 && wolf.attackCooldown <= 0) {
      wall.health -= 25;
      wolf.attackCooldown = 1;
      burstEmbers(world, wall.x, wall.y, 5, '#c98f4a');
      if (wall.health <= 0) {
        world.buildings = world.buildings.filter((b) => b !== wall);
        announce(world, 'A wall was torn down!');
      }
    }
    // Bite the player.
    if (distance < WOLF.attackRange + wolf.radius * 0.4 && wolf.attackCooldown <= 0) {
      wolf.attackCooldown = WOLF.attackCooldown;
      wolf.lunge = 0.25;
      hurtPlayer(world, WOLF.damage);
    }
    wolf.lunge = Math.max(0, wolf.lunge - dt);
  }
}

function nearestWall(world, wolf, range) {
  let best = null;
  let bestDistance = Infinity;
  for (const building of world.buildings) {
    if (building.kind !== KIND_WALL) continue;
    const distance = Math.hypot(building.x - wolf.x, building.y - wolf.y);
    if (distance < range + building.radius && distance < bestDistance) {
      bestDistance = distance;
      best = building;
    }
  }
  return best;
}

function hurtPlayer(world, damage) {
  const player = world.player;
  player.health -= damage;
  player.hurtFlash = 0.4;
  floater(world, player.x, player.y - 46, `-${damage}`, '#ff5d5d');
  sfx.hurt();
  if (player.health <= 0) {
    player.health = 0;
    endGame(world, false, `The gloomwolves got you on night ${world.day}.`);
  }
}

/** Hunger always falls; a fed player heals by the fire; a starving one fades. */
function stepNeeds(world, dt) {
  const player = world.player;
  player.hunger = Math.max(0, player.hunger - PLAYER.hungerDrain * dt);
  const fire = nearestCampfire(world);
  if (player.hunger <= 0) {
    player.health -= PLAYER.starveDamage * dt;
    if (player.health <= 0) {
      player.health = 0;
      endGame(world, false, 'Hunger took you before the wolves could.');
    }
  } else if (fire !== null && fire.distance < 170 && player.hunger > 30) {
    player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.firesideHeal * dt);
  }
  for (const node of world.nodes) {
    if (node.kind === KIND_BUSH && node.berries === 0) {
      node.regrow -= dt;
      if (node.regrow <= 0) node.berries = RESOURCE.bushBerries;
    }
  }
}

/** Walk over a dropped haunch to pick it up: supper, once it is cooked. */
function stepPickups(world, dt) {
  if (!world.pickups) world.pickups = [];
  const player = world.player;
  for (const pickup of [...world.pickups]) {
    pickup.life -= dt;
    if (pickup.life <= 0) {
      world.pickups = world.pickups.filter((p) => p !== pickup);
      continue;
    }
    if (Math.hypot(pickup.x - player.x, pickup.y - player.y) < 44) {
      world.pickups = world.pickups.filter((p) => p !== pickup);
      world.inventory.meal += 1;
      floater(world, player.x, player.y - 46, '+1 Cooked haunch', '#ffd27a');
      sfx.pickup();
    }
  }
}

/** Embers rise from fires, fireflies drift, clouds cross the sun. */
function stepAmbience(world, dt) {
  for (const building of world.buildings) {
    if (building.kind === KIND_CAMPFIRE && building.lit) {
      building.flame += dt;
      if (world.rng() < dt * 14) {
        world.embers.push({
          x: building.x + (world.rng() - 0.5) * 26,
          y: building.y - 6,
          vy: -(26 + world.rng() * 30),
          vx: (world.rng() - 0.5) * 10,
          life: 0.7 + world.rng() * 0.6,
          maxLife: 1.3,
          size: 1.5 + world.rng() * 2,
        });
      }
    }
  }
  for (const ember of [...world.embers]) {
    ember.life -= dt;
    ember.x += ember.vx * dt;
    ember.y += ember.vy * dt;
    if (ember.life <= 0) world.embers = world.embers.filter((e) => e !== ember);
  }
  if (world.embers.length > 220) world.embers.splice(0, world.embers.length - 220);
  for (const cloud of world.clouds) {
    cloud.x += cloud.speed * dt;
    if (cloud.x - cloud.size > WORLD.width) cloud.x = -cloud.size;
  }
  for (const firefly of world.fireflies) {
    firefly.phase += dt * firefly.speed;
    firefly.x += Math.sin(firefly.phase * 0.7) * 12 * dt;
    firefly.y += Math.cos(firefly.phase * 0.9) * 10 * dt;
  }
  for (const floaterItem of [...world.floaters ?? []]) {
    floaterItem.life -= dt;
    floaterItem.y -= 26 * dt;
    if (floaterItem.life <= 0) world.floaters = world.floaters.filter((f) => f !== floaterItem);
  }
}

function stepMessages(world, dt) {
  if (world.messageTime > 0) {
    world.messageTime -= dt;
    if (world.messageTime <= 0) world.messages = [];
  }
}

/** A little rising label where something happened. */
export function floater(world, x, y, text, color) {
  if (!world.floaters) world.floaters = [];
  world.floaters.push({ x, y, text, color: color ?? '#ffffff', life: 1.4 });
}

export function burstEmbers(world, x, y, count, color) {
  for (let i = 0; i < count; i += 1) {
    const angle = world.rng() * TWO_PI;
    const speed = 30 + world.rng() * 70;
    world.embers.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 20,
      life: 0.4 + world.rng() * 0.4,
      maxLife: 0.8,
      size: 2 + world.rng() * 2.5,
      color,
    });
  }
}

function endGame(world, won, reason) {
  world.state = 'over';
  world.over = {
    won,
    reason,
    days: world.day,
    kills: world.kills,
    gathered: world.gathered,
    built: world.built,
  };
  if (won) sfx.win();
  else sfx.lose();
}

/** "Day 3 — Night" and friends, for the HUD. */
export function timeLabel(world) {
  if (isNight(world)) return `Day ${world.day} — Night`;
  if (isDusk(world)) return `Day ${world.day} — Dusk`;
  if (world.clock < 18) return `Day ${world.day} — Morning`;
  return `Day ${world.day} — Afternoon`;
}
