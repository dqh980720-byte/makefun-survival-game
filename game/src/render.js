// Everything Embervale shows: the painted vale, its creatures and fires, the
// day-night light, and a HUD drawn in the same art as the world.
import { BUILD, COLORS, DAY, PLAYER, VIEW, WORLD } from './config.js';
import {
  KIND_BUSH, KIND_CAMPFIRE, KIND_ROCK, KIND_TREE, KIND_WALL, KIND_WORKBENCH,
  dayProgress, isDusk, isNight, nearestCampfire, nearestWorkbench,
} from './world.js';
import { nearestNode, timeLabel } from './update.js';

const lightCanvas = document.createElement('canvas');
lightCanvas.width = VIEW.width;
lightCanvas.height = VIEW.height;
const lightCtx = lightCanvas.getContext('2d');

/** Draw one frame: the world through the camera, then the light, then the HUD. */
export function render(ctx, world, camera) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawGround(ctx, world, camera);
  drawPond(ctx, world, camera);
  drawDecor(ctx, world, camera);
  drawCloudShadows(ctx, world, camera);
  drawEntities(ctx, world, camera);
  drawEmbers(ctx, world, camera);
  drawFireflies(ctx, world, camera);
  drawLighting(ctx, world, camera);
  drawFloaters(ctx, world, camera);
  drawHud(ctx, world);
  if (world.state === 'title') drawTitle(ctx, world);
  else if (world.state === 'over') drawEnding(ctx, world);
  else if (world.paused) drawPaused(ctx);
  if (world.player.hurtFlash > 0) {
    ctx.fillStyle = `rgba(200, 30, 30, ${world.player.hurtFlash * 0.35})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}

function toScreen(camera, x, y) {
  return { x: x - camera.x, y: y - camera.y };
}

function inView(camera, x, y, margin) {
  return x > camera.x - margin && x < camera.x + VIEW.width + margin
    && y > camera.y - margin && y < camera.y + VIEW.height + margin;
}

/** The grass: two greens in soft patches, darker toward the world's edge. */
function drawGround(ctx, world, camera) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  g.addColorStop(0, COLORS.grassA);
  g.addColorStop(1, COLORS.grassB);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
  for (let i = 0; i < 26; i += 1) {
    const px = ((i * 397) % WORLD.width) - camera.x;
    const py = ((i * 251) % WORLD.height) - camera.y;
    if (px < -160 || px > VIEW.width + 160 || py < -120 || py > VIEW.height + 120) continue;
    ctx.beginPath();
    ctx.ellipse(px, py, 150 + (i % 5) * 22, 90 + (i % 3) * 18, (i % 7) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // The world's edge fades into wildwood dark.
  ctx.strokeStyle = 'rgba(20, 40, 16, 0.55)';
  ctx.lineWidth = 26;
  ctx.strokeRect(-camera.x - 13, -camera.y - 13, WORLD.width + 26, WORLD.height + 26);
}

function drawPond(ctx, world, camera) {
  const pond = world.pond;
  const s = toScreen(camera, pond.x, pond.y);
  if (!inView(camera, pond.x, pond.y, 320)) return;
  ctx.fillStyle = COLORS.waterDeep;
  ctx.beginPath();
  ctx.ellipse(s.x, s.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.water;
  ctx.beginPath();
  ctx.ellipse(s.x, s.y - 6, pond.rx - 16, pond.ry - 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 2;
  const t = world.time;
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.ellipse(s.x - 60 + i * 55, s.y - 20 + Math.sin(t * 0.8 + i * 2) * 8, 34 - i * 6, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawDecor(ctx, world, camera) {
  for (const d of world.decor) {
    if (!inView(camera, d.x, d.y, 20)) continue;
    const s = toScreen(camera, d.x, d.y);
    if (d.kind === 'tuft') {
      ctx.strokeStyle = 'rgba(30, 70, 25, 0.6)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(s.x - 4, s.y);
      ctx.lineTo(s.x - 6, s.y - d.size);
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x, s.y - d.size - 2);
      ctx.moveTo(s.x + 4, s.y);
      ctx.lineTo(s.x + 6, s.y - d.size);
      ctx.stroke();
    } else {
      ctx.fillStyle = d.hue < 0.33 ? '#e8a2c0' : d.hue < 0.66 ? '#f2e394' : '#c9b8f0';
      ctx.beginPath();
      ctx.arc(s.x, s.y - 3, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2f6b2a';
      ctx.fillRect(s.x - 0.8, s.y - 3, 1.6, 5);
    }
  }
}

function drawCloudShadows(ctx, world, camera) {
  if (isNight(world)) return;
  ctx.fillStyle = 'rgba(20, 40, 60, 0.10)';
  for (const cloud of world.clouds) {
    if (!inView(camera, cloud.x, cloud.y, cloud.size)) continue;
    const s = toScreen(camera, cloud.x, cloud.y);
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, cloud.size, cloud.size * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Trees, rocks, bushes, buildings, wolves and the player, sorted by depth. */
function drawEntities(ctx, world, camera) {
  const drawables = [];
  for (const node of world.nodes) drawables.push({ y: node.y, draw: () => drawNode(ctx, world, camera, node) });
  for (const building of world.buildings) drawables.push({ y: building.y, draw: () => drawBuilding(ctx, world, camera, building) });
  for (const pickup of world.pickups) drawables.push({ y: pickup.y, draw: () => drawPickup(ctx, world, camera, pickup) });
  for (const wolf of world.wolves) drawables.push({ y: wolf.y, draw: () => drawWolf(ctx, world, camera, wolf) });
  drawables.push({ y: world.player.y, draw: () => drawPlayer(ctx, world, camera) });
  drawables.sort((a, b) => a.y - b.y);
  for (const item of drawables) item.draw();
  if (world.ghost !== null) drawGhost(ctx, world, camera);
  // Gathering progress ring above the target.
  const target = world.state === 'playing' ? nearestNode(world) : null;
  const player = world.player;
  if (target !== null && player.gatherProgress > 0) {
    const s = toScreen(camera, target.x, target.y - target.radius - 14);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffd27a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 13, -Math.PI / 2, -Math.PI / 2 + player.gatherProgress * Math.PI * 2);
    ctx.stroke();
  }
}

function shadow(ctx, x, y, rx, ry) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawNode(ctx, world, camera, node) {
  if (!inView(camera, node.x, node.y, 120)) return;
  const s = toScreen(camera, node.x, node.y);
  const sway = Math.sin(world.time * 0.9 + node.sway) * 2.5;
  if (node.kind === KIND_TREE) {
    shadow(ctx, s.x, s.y + 8, 30 * node.size, 10);
    ctx.fillStyle = '#6b4a2c';
    ctx.fillRect(s.x - 5, s.y - 8, 10, 18);
    const greens = ['#2e6b2f', '#3a7d38', '#2a5f2c'];
    for (let i = 0; i < 3; i += 1) {
      const width = (58 - i * 15) * node.size;
      const top = s.y - 18 - i * 30 * node.size;
      ctx.fillStyle = greens[i];
      ctx.beginPath();
      ctx.moveTo(s.x - width / 2 + sway * (i + 1) * 0.3, top + 34 * node.size);
      ctx.lineTo(s.x + sway * (i + 1) * 0.3, top);
      ctx.lineTo(s.x + width / 2 + sway * (i + 1) * 0.3, top + 34 * node.size);
      ctx.closePath();
      ctx.fill();
    }
    if (node.hits < 3) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s.x - 8, s.y - 2);
      ctx.lineTo(s.x + 8, s.y - 12);
      ctx.stroke();
    }
  } else if (node.kind === KIND_ROCK) {
    shadow(ctx, s.x, s.y + 6, 30 * node.size, 9);
    ctx.fillStyle = '#8d97a0';
    ctx.beginPath();
    ctx.moveTo(s.x - 26 * node.size, s.y + 8);
    ctx.lineTo(s.x - 14 * node.size, s.y - 18 * node.size);
    ctx.lineTo(s.x + 8 * node.size, s.y - 24 * node.size);
    ctx.lineTo(s.x + 26 * node.size, s.y + 4);
    ctx.lineTo(s.x + 12 * node.size, s.y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.beginPath();
    ctx.moveTo(s.x - 14 * node.size, s.y - 18 * node.size);
    ctx.lineTo(s.x + 8 * node.size, s.y - 24 * node.size);
    ctx.lineTo(s.x + 2 * node.size, s.y - 6);
    ctx.closePath();
    ctx.fill();
    if (node.hits < 3) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s.x - 6, s.y - 14);
      ctx.lineTo(s.x + 10, s.y - 2);
      ctx.stroke();
    }
  } else if (node.kind === KIND_BUSH) {
    shadow(ctx, s.x, s.y + 6, 26 * node.size, 8);
    ctx.fillStyle = '#3f7d33';
    ctx.beginPath();
    ctx.arc(s.x - 10, s.y - 4, 14 * node.size, 0, Math.PI * 2);
    ctx.arc(s.x + 10, s.y - 4, 14 * node.size, 0, Math.PI * 2);
    ctx.arc(s.x, s.y - 14, 16 * node.size, 0, Math.PI * 2);
    ctx.fill();
    if (node.berries > 0) {
      ctx.fillStyle = '#ff4d6d';
      for (let i = 0; i < node.berries * 2; i += 1) {
        const angle = (i / (node.berries * 2)) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(s.x + Math.cos(angle) * 13, s.y - 8 + Math.sin(angle) * 8, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawBuilding(ctx, world, camera, building) {
  if (!inView(camera, building.x, building.y, 160)) return;
  const s = toScreen(camera, building.x, building.y);
  if (building.kind === KIND_CAMPFIRE) {
    shadow(ctx, s.x, s.y + 8, 34, 10);
    ctx.fillStyle = '#7d838a';
    for (let i = 0; i < 7; i += 1) {
      const angle = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(s.x + Math.cos(angle) * 22, s.y + Math.sin(angle) * 12, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#6b4a2c';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(s.x - 14, s.y - 4);
    ctx.lineTo(s.x + 14, s.y + 4);
    ctx.moveTo(s.x + 14, s.y - 4);
    ctx.lineTo(s.x - 14, s.y + 4);
    ctx.stroke();
    if (building.lit) drawFlame(ctx, s.x, s.y - 8, 1 + Math.sin(building.flame * 9) * 0.12, world.time);
  } else if (building.kind === KIND_WALL) {
    shadow(ctx, s.x, s.y + 8, 28, 8);
    ctx.fillStyle = '#8a6b46';
    ctx.fillRect(s.x - 24, s.y - 34, 48, 40);
    ctx.fillStyle = '#6e5439';
    for (let i = 0; i < 3; i += 1) ctx.fillRect(s.x - 24 + i * 16, s.y - 34, 3, 40);
    ctx.fillStyle = '#a8875e';
    ctx.beginPath();
    ctx.moveTo(s.x - 26, s.y - 34);
    ctx.lineTo(s.x, s.y - 46);
    ctx.lineTo(s.x + 26, s.y - 34);
    ctx.closePath();
    ctx.fill();
    if (building.health < 120) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(s.x - 20, s.y - 56, 40, 5);
      ctx.fillStyle = '#ff5d5d';
      ctx.fillRect(s.x - 20, s.y - 56, 40 * (building.health / 120), 5);
    }
  } else if (building.kind === KIND_WORKBENCH) {
    shadow(ctx, s.x, s.y + 8, 34, 9);
    ctx.fillStyle = '#7a5a35';
    ctx.fillRect(s.x - 30, s.y - 18, 60, 12);
    ctx.fillStyle = '#5d4426';
    ctx.fillRect(s.x - 26, s.y - 6, 8, 16);
    ctx.fillRect(s.x + 18, s.y - 6, 8, 16);
    ctx.fillStyle = '#c9a86a';
    ctx.fillRect(s.x - 12, s.y - 26, 24, 8);
    ctx.fillStyle = '#8d97a0';
    ctx.beginPath();
    ctx.arc(s.x + 16, s.y - 24, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFlame(ctx, x, y, scale, time) {
  const flicker = Math.sin(time * 11) * 2 + Math.sin(time * 23) * 1.2;
  const outer = 20 * scale + flicker * 0.4;
  const g = ctx.createRadialGradient(x, y, 2, x, y, outer * 1.8);
  g.addColorStop(0, 'rgba(255, 190, 80, 0.85)');
  g.addColorStop(0.5, 'rgba(255, 110, 30, 0.45)');
  g.addColorStop(1, 'rgba(255, 110, 30, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, outer * 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff7a1e';
  ctx.beginPath();
  ctx.moveTo(x - 11 * scale, y + 4);
  ctx.quadraticCurveTo(x - 13 * scale, y - 16 * scale + flicker, x, y - outer);
  ctx.quadraticCurveTo(x + 13 * scale, y - 16 * scale - flicker, x + 11 * scale, y + 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.moveTo(x - 6 * scale, y + 4);
  ctx.quadraticCurveTo(x - 7 * scale, y - 8 * scale + flicker * 0.5, x, y - outer * 0.55);
  ctx.quadraticCurveTo(x + 7 * scale, y - 8 * scale - flicker * 0.5, x + 6 * scale, y + 4);
  ctx.closePath();
  ctx.fill();
}

function drawPickup(ctx, world, camera, pickup) {
  const s = toScreen(camera, pickup.x, pickup.y);
  if (!inView(camera, pickup.x, pickup.y, 40)) return;
  const bob = Math.sin(world.time * 3 + pickup.x) * 3;
  shadow(ctx, s.x, s.y + 6, 14, 4);
  ctx.fillStyle = '#a85c38';
  ctx.beginPath();
  ctx.ellipse(s.x, s.y + bob, 13, 9, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#efe3c8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(s.x + 10, s.y - 6 + bob);
  ctx.lineTo(s.x + 18, s.y - 12 + bob);
  ctx.stroke();
  ctx.fillStyle = '#efe3c8';
  ctx.beginPath();
  ctx.arc(s.x + 19, s.y - 13 + bob, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawWolf(ctx, world, camera, wolf) {
  if (!inView(camera, wolf.x, wolf.y, 90)) return;
  const s = toScreen(camera, wolf.x, wolf.y);
  const angle = Math.atan2(world.player.y - wolf.y, world.player.x - wolf.x);
  const scale = wolf.brute ? 1.35 : 1;
  const bob = Math.sin(wolf.phase * 2) * 2;
  shadow(ctx, s.x, s.y + 12 * scale, 26 * scale, 8);
  ctx.save();
  ctx.translate(s.x, s.y + bob);
  ctx.rotate(Math.sin(wolf.phase) * 0.06);
  ctx.scale(scale, scale);
  // Tail, body, head: a low dark shape built for the night.
  ctx.fillStyle = wolf.hurtFlash > 0 ? '#8a8f9e' : '#3a3f52';
  ctx.beginPath();
  ctx.moveTo(-20, -2);
  ctx.quadraticCurveTo(-34, -10, -30, 2);
  ctx.quadraticCurveTo(-22, 6, -18, 2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 0, 24, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  const hx = Math.cos(angle) * 20;
  const hy = Math.sin(angle) * 10;
  ctx.beginPath();
  ctx.arc(hx, hy - 6, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(hx - 8, hy - 14);
  ctx.lineTo(hx - 5, hy - 24);
  ctx.lineTo(hx, hy - 13);
  ctx.moveTo(hx + 8, hy - 14);
  ctx.lineTo(hx + 5, hy - 24);
  ctx.lineTo(hx, hy - 13);
  ctx.fill();
  // The eyes are the threat you see first.
  ctx.fillStyle = wolf.brute ? '#ff3b30' : '#ffd94d';
  ctx.beginPath();
  ctx.arc(hx + Math.cos(angle - 0.4) * 6, hy - 8 + Math.sin(angle - 0.4) * 4, 2.6, 0, Math.PI * 2);
  ctx.arc(hx + Math.cos(angle + 0.4) * 6, hy - 8 + Math.sin(angle + 0.4) * 4, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (wolf.health < wolf.maxHealth) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(s.x - 20, s.y - 34 * scale, 40, 5);
    ctx.fillStyle = '#ff5d5d';
    ctx.fillRect(s.x - 20, s.y - 34 * scale, 40 * (wolf.health / wolf.maxHealth), 5);
  }
}

function drawPlayer(ctx, world, camera) {
  const player = world.player;
  const s = toScreen(camera, player.x, player.y);
  const walk = player.moving ? Math.sin(world.time * 11) * 2.5 : 0;
  shadow(ctx, s.x, s.y + 12, 20, 7);
  ctx.save();
  ctx.translate(s.x, s.y + walk * 0.3);
  // Cloak, hood and the small brave face inside it.
  ctx.fillStyle = player.hurtFlash > 0 ? '#e8e8e8' : '#2e7d5b';
  ctx.beginPath();
  ctx.moveTo(-14, 12);
  ctx.quadraticCurveTo(-17, -8, -8, -14);
  ctx.quadraticCurveTo(0, -18, 8, -14);
  ctx.quadraticCurveTo(17, -8, 14, 12);
  ctx.quadraticCurveTo(0, 16, -14, 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#256b4e';
  ctx.beginPath();
  ctx.arc(0, -12, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath();
  ctx.arc(Math.cos(player.facing) * 3, -12 + Math.sin(player.facing) * 3, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2e7d5b';
  ctx.beginPath();
  ctx.arc(Math.cos(player.facing) * 2, -15 + Math.sin(player.facing) * 2, 7.5, Math.PI * 0.15, Math.PI * 0.85, true);
  ctx.fill();
  // The axe, swinging when the player swings.
  const swingAngle = player.swing > 0 ? (1 - player.swingTime / 0.22) * 2.4 - 1.2 : -0.5;
  ctx.save();
  ctx.rotate(player.facing + swingAngle);
  ctx.strokeStyle = '#7a5a35';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(30, 0);
  ctx.stroke();
  ctx.fillStyle = player.hasAxe ? '#b9c2c9' : '#8d97a0';
  ctx.beginPath();
  ctx.moveTo(30, -8);
  ctx.lineTo(40, 0);
  ctx.lineTo(30, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // A torch in the other hand lights the dark.
  if (player.hasTorch) {
    ctx.save();
    ctx.rotate(player.facing + Math.PI * 0.6);
    ctx.strokeStyle = '#7a5a35';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-8, 6);
    ctx.lineTo(-20, 14);
    ctx.stroke();
    ctx.restore();
    drawFlame(ctx, s.x + Math.cos(player.facing + Math.PI * 0.6) * -22, s.y + Math.sin(player.facing + Math.PI * 0.6) * -22 + 14, 0.45, world.time);
  }
  ctx.restore();
  if (player.gatherTarget !== null && world.state === 'playing') {
    const t = toScreen(camera, player.gatherTarget.x, player.gatherTarget.y);
    ctx.strokeStyle = 'rgba(255, 210, 122, 0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(t.x, t.y, player.gatherTarget.radius + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawGhost(ctx, world, camera) {
  const ghost = world.ghost;
  const s = toScreen(camera, ghost.x, ghost.y);
  ctx.fillStyle = ghost.valid ? 'rgba(120, 220, 120, 0.35)' : 'rgba(220, 80, 80, 0.35)';
  ctx.strokeStyle = ghost.valid ? '#7edc7e' : '#ff5d5d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(s.x, s.y, ghost.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = ghost.valid ? '#eaffea' : '#ffe1e1';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const name = ghost.kind === 'campfire' ? 'Campfire' : ghost.kind === 'wall' ? 'Wall' : 'Workbench';
  ctx.fillText(name, s.x, s.y - ghost.radius - 8);
}

function drawEmbers(ctx, world, camera) {
  for (const ember of world.embers) {
    if (!inView(camera, ember.x, ember.y, 10)) continue;
    const s = toScreen(camera, ember.x, ember.y);
    const alpha = Math.max(0, ember.life / ember.maxLife);
    ctx.fillStyle = ember.color ?? `rgba(255, ${140 + Math.floor(60 * alpha)}, 40, ${alpha})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, ember.size * alpha + 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFireflies(ctx, world, camera) {
  if (!isNight(world) && !isDusk(world)) return;
  for (const firefly of world.fireflies) {
    if (!inView(camera, firefly.x, firefly.y, 10)) continue;
    const s = toScreen(camera, firefly.x, firefly.y);
    const glow = (Math.sin(firefly.phase * 2) + 1) / 2;
    ctx.fillStyle = `rgba(190, 255, 120, ${0.25 + glow * 0.6})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Night falls over the vale; fires and the player punch holes in the dark. */
function drawLighting(ctx, world, camera) {
  const progress = dayProgress(world);
  let darkness = 0;
  if (progress >= 0.62 && progress < 0.68) darkness = (progress - 0.62) / 0.06;
  else if (progress >= 0.68) darkness = 1;
  if (isDusk(world)) {
    ctx.fillStyle = 'rgba(120, 60, 90, 0.16)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  if (darkness <= 0) return;
  lightCtx.clearRect(0, 0, VIEW.width, VIEW.height);
  lightCtx.globalCompositeOperation = 'source-over';
  lightCtx.fillStyle = `rgba(8, 12, 40, ${0.78 * darkness})`;
  lightCtx.fillRect(0, 0, VIEW.width, VIEW.height);
  lightCtx.globalCompositeOperation = 'destination-out';
  const punch = (x, y, radius, strength) => {
    const g = lightCtx.createRadialGradient(x, y, 4, x, y, radius);
    g.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
    g.addColorStop(0.7, `rgba(0, 0, 0, ${strength * 0.55})`);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    lightCtx.fillStyle = g;
    lightCtx.beginPath();
    lightCtx.arc(x, y, radius, 0, Math.PI * 2);
    lightCtx.fill();
  };
  const player = toScreen(camera, world.player.x, world.player.y);
  punch(player.x, player.y, 130, 0.85);
  if (world.player.hasTorch) punch(player.x, player.y, 210, 0.9);
  for (const building of world.buildings) {
    if (building.kind !== KIND_CAMPFIRE || !building.lit) continue;
    const s = toScreen(camera, building.x, building.y);
    if (!inView(camera, building.x, building.y, 320)) continue;
    punch(s.x, s.y, 300 + Math.sin(building.flame * 9) * 14, 0.96);
  }
  ctx.drawImage(lightCanvas, 0, 0);
  // The moon, high and cold, when the dark is full — clear of the HUD panels.
  if (darkness > 0.6) {
    ctx.fillStyle = `rgba(240, 240, 210, ${0.9 * darkness})`;
    ctx.beginPath();
    ctx.arc(VIEW.width - 470, 66, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(200, 200, 170, ${0.7 * darkness})`;
    ctx.beginPath();
    ctx.arc(VIEW.width - 478, 60, 6, 0, Math.PI * 2);
    ctx.arc(VIEW.width - 458, 74, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFloaters(ctx, world, camera) {
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const floater of world.floaters) {
    if (!inView(camera, floater.x, floater.y, 60)) continue;
    const s = toScreen(camera, floater.x, floater.y);
    ctx.globalAlpha = Math.min(1, floater.life);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.lineWidth = 3;
    ctx.strokeText(floater.text, s.x, s.y);
    ctx.fillStyle = floater.color;
    ctx.fillText(floater.text, s.x, s.y);
    ctx.globalAlpha = 1;
  }
}

/* ------------------------------- the HUD ------------------------------- */

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12, 20, 14, 0.62)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawHud(ctx, world) {
  if (world.state === 'title') return;
  drawStatusPanel(ctx, world);
  drawObjectivePanel(ctx, world);
  drawHotbar(ctx, world);
  if (world.buildOpen) drawBuildBar(ctx, world);
  drawMessages(ctx, world);
  drawHint(ctx, world);
}

function drawStatusPanel(ctx, world) {
  const player = world.player;
  panel(ctx, 16, 14, 268, 108);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText(timeLabel(world), 30, 40);
  drawClockDial(ctx, world, 252, 40);
  // Health.
  ctx.fillStyle = '#ffb3c0';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('♥', 30, 70);
  bar(ctx, 52, 58, 200, 13, player.health / PLAYER.maxHealth, '#ff5d6e', '#3a1518');
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(`${Math.ceil(player.health)}`, 256, 70);
  // Hunger.
  ctx.fillStyle = '#ffc46b';
  ctx.fillText('🍖', 30, 96);
  bar(ctx, 52, 84, 200, 13, player.hunger / PLAYER.maxHunger, '#ff9f2e', '#3a2a12');
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${Math.ceil(player.hunger)}`, 256, 96);
  if (player.hunger < 25) {
    ctx.fillStyle = '#ff8a8a';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('Hungry! Press Q to eat', 30, 114);
  }
}

function bar(ctx, x, y, w, h, fraction, color, back) {
  ctx.fillStyle = back;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(h, w * Math.max(0, fraction)), h, h / 2);
  ctx.fill();
}

/** A little sun-and-moon dial that shows where the day stands. */
function drawClockDial(ctx, world, x, y) {
  const progress = dayProgress(world);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 13, 0, Math.PI * 2);
  ctx.stroke();
  const angle = -Math.PI / 2 + progress * Math.PI * 2;
  const night = isNight(world);
  ctx.fillStyle = night ? '#f0eec8' : '#ffd94d';
  ctx.beginPath();
  ctx.arc(x + Math.cos(angle) * 13, y + Math.sin(angle) * 13, night ? 5 : 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(night ? 'NIGHT' : 'DAY', x + 20, y + 4);
}

function drawObjectivePanel(ctx, world) {
  const goal = world.day > DAY.nightsToWin
    ? 'You survived!'
    : `Survive until dawn of Day ${DAY.nightsToWin + 1} — Night ${world.day} of ${DAY.nightsToWin}`;
  panel(ctx, VIEW.width - 392, 14, 376, 66);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('EMBERVALE', VIEW.width - 30, 38);
  ctx.fillStyle = '#ffffff';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(goal, VIEW.width - 30, 60);
  if (isNight(world) && world.wolves.length > 0) {
    ctx.fillStyle = '#ff8a8a';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(`⚠ ${world.wolves.length} gloomwol${world.wolves.length === 1 ? 'f' : 'ves'} hunting`, VIEW.width - 30, 96);
  }
}

function drawHotbar(ctx, world) {
  const inv = world.inventory;
  const slots = [
    { key: 'Wood', count: inv.wood, color: '#a8763e', icon: 'wood' },
    { key: 'Stone', count: inv.stone, color: '#9aa5ad', icon: 'stone' },
    { key: 'Berries', count: inv.berry, color: '#ff4d6d', icon: 'berry' },
    { key: 'Meal', count: inv.meal, color: '#d97b2e', icon: 'meal' },
    { key: 'Torch', count: inv.torch, color: '#ffb03a', icon: 'torch' },
  ];
  const slotW = 92;
  const totalW = slots.length * slotW + (slots.length - 1) * 8;
  let x = (VIEW.width - totalW) / 2;
  const y = VIEW.height - 66;
  ctx.textAlign = 'center';
  for (const slot of slots) {
    panel(ctx, x, y, slotW, 52);
    drawMiniIcon(ctx, slot.icon, x + 24, y + 27);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(String(slot.count), x + 44, y + 33);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(slot.key, x + 10, y + 47);
    ctx.textAlign = 'center';
    x += slotW + 8;
  }
}

function drawMiniIcon(ctx, icon, x, y) {
  ctx.save();
  ctx.translate(x, y);
  if (icon === 'wood') {
    ctx.fillStyle = '#8a5a2e';
    ctx.beginPath();
    ctx.roundRect(-11, -6, 22, 12, 5);
    ctx.fill();
    ctx.fillStyle = '#c99a5b';
    ctx.beginPath();
    ctx.arc(11, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a5a2e';
    ctx.beginPath();
    ctx.arc(11, 0, 3, 0, Math.PI * 2);
    ctx.stroke();
  } else if (icon === 'stone') {
    ctx.fillStyle = '#9aa5ad';
    ctx.beginPath();
    ctx.moveTo(-11, 6);
    ctx.lineTo(-6, -9);
    ctx.lineTo(7, -7);
    ctx.lineTo(11, 5);
    ctx.closePath();
    ctx.fill();
  } else if (icon === 'berry') {
    ctx.fillStyle = '#ff4d6d';
    ctx.beginPath();
    ctx.arc(-4, 2, 5.5, 0, Math.PI * 2);
    ctx.arc(5, -2, 5.5, 0, Math.PI * 2);
    ctx.arc(4, 6, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f7d33';
    ctx.beginPath();
    ctx.ellipse(0, -8, 6, 3, -0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (icon === 'meal') {
    ctx.fillStyle = '#a85c38';
    ctx.beginPath();
    ctx.ellipse(0, 1, 10, 7, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#efe3c8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(8, -4);
    ctx.lineTo(14, -9);
    ctx.stroke();
  } else if (icon === 'torch') {
    ctx.strokeStyle = '#7a5a35';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-4, 10);
    ctx.lineTo(4, -4);
    ctx.stroke();
    ctx.fillStyle = '#ff9f2e';
    ctx.beginPath();
    ctx.arc(6, -8, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(6, -8, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBuildBar(ctx, world) {
  const options = [
    { key: '1', name: 'Campfire', cost: `${BUILD.campfire.wood} wood · ${BUILD.campfire.stone} stone`, choice: 'campfire' },
    { key: '2', name: 'Wall', cost: `${BUILD.wall.wood} wood`, choice: 'wall' },
    { key: '3', name: 'Workbench', cost: `${BUILD.workbench.wood} wood · ${BUILD.workbench.stone} stone`, choice: 'workbench' },
    { key: '4', name: 'Torch', cost: `${BUILD.torch.wood} wood · ${BUILD.torch.berry} berry`, choice: 'torch' },
  ];
  const w = 200;
  const totalW = options.length * w + (options.length - 1) * 8;
  let x = (VIEW.width - totalW) / 2;
  const y = VIEW.height - 132;
  for (const option of options) {
    const selected = world.buildChoice === option.choice;
    ctx.fillStyle = selected ? 'rgba(255, 210, 122, 0.9)' : 'rgba(12, 20, 14, 0.72)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, 52, 10);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd27a' : 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = selected ? 2.5 : 1.5;
    ctx.stroke();
    ctx.fillStyle = selected ? '#2a1c05' : '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`[${option.key}] ${option.name}`, x + 12, y + 22);
    ctx.fillStyle = selected ? '#5d4426' : 'rgba(255, 255, 255, 0.75)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(option.cost, x + 12, y + 41);
    x += w + 8;
  }
}

function drawMessages(ctx, world) {
  if (world.messages.length === 0) return;
  ctx.textAlign = 'center';
  ctx.font = 'bold 16px system-ui, sans-serif';
  world.messages.forEach((message, i) => {
    const y = 140 + i * 26;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.lineWidth = 4;
    ctx.strokeText(message, VIEW.width / 2, y);
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(message, VIEW.width / 2, y);
  });
}

function drawHint(ctx, world) {
  if (world.state !== 'playing' || world.paused) return;
  const player = world.player;
  let hint = 'WASD move · E gather · Space swing axe · B build · Q eat';
  const fire = nearestCampfire(world);
  const bench = nearestWorkbench(world);
  const target = nearestNode(world);
  if (isNight(world)) hint = 'Night! Stay near firelight — wolves fear the flames. Space to fight.';
  else if (fire !== null && fire.distance < 150 && world.inventory.berry >= 2) hint = 'C — Cook a meal at the campfire (2 berries)';
  else if (bench !== null && bench.distance < 150 && !player.hasAxe) hint = 'F — Forge a stone axe at the workbench (4 wood · 8 stone)';
  else if (target !== null) hint = 'Hold E — Gather (wood · stone · berries)';
  ctx.textAlign = 'left';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.lineWidth = 3;
  // Above the build bar when it is open, so the two never overlap.
  const hintY = world.buildOpen ? VIEW.height - 150 : VIEW.height - 84;
  ctx.strokeText(hint, 18, hintY);
  ctx.fillText(hint, 18, hintY);
}

/* ------------------------------ the screens ------------------------------ */

function dimWorld(ctx) {
  ctx.fillStyle = 'rgba(8, 16, 10, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawTitle(ctx, world) {
  dimWorld(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd27a';
  ctx.font = 'bold 84px Georgia, serif';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.lineWidth = 8;
  ctx.strokeText('EMBERVALE', VIEW.width / 2, 210);
  ctx.fillText('EMBERVALE', VIEW.width / 2, 210);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 26px Georgia, serif';
  ctx.fillText('Seven nights in the wildwood. One small fire against the dark.', VIEW.width / 2, 258);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#ffe9b0';
  const lines = [
    'Gather wood, stone and berries by day — build campfires, walls and a workbench.',
    'When night falls the gloomwolves hunt. Eat, keep your fire lit, and fight back.',
    'Survive until the dawn of Day 8.',
    '',
    'WASD move · Mouse aim · E gather · Space / Click swing · B build · Q eat · C cook · F forge',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 330 + i * 30));
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  const pulse = 0.65 + Math.sin(world.time * 3) * 0.35;
  ctx.globalAlpha = pulse;
  ctx.fillText('— Click or press Enter to begin —', VIEW.width / 2, 560);
  ctx.globalAlpha = 1;
}

function drawEnding(ctx, world) {
  dimWorld(ctx);
  const over = world.over;
  ctx.textAlign = 'center';
  ctx.fillStyle = over.won ? '#ffd27a' : '#ff8a8a';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText(over.won ? 'THE EIGHTH DAWN' : 'THE VALE CLAIMS YOU', VIEW.width / 2, 220);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 24px Georgia, serif';
  ctx.fillText(over.reason, VIEW.width / 2, 268);
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillStyle = '#ffe9b0';
  const lines = [
    `Days survived: ${over.days}  ·  Wolves slain: ${over.kills}`,
    `Gathered: ${over.gathered}  ·  Things built: ${over.built}`,
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 340 + i * 32));
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press R to play again', VIEW.width / 2, 470);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8, 16, 10, 0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 48px Georgia, serif';
  ctx.fillText('Paused', VIEW.width / 2, VIEW.height / 2 - 10);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Press P to carry on', VIEW.width / 2, VIEW.height / 2 + 34);
}
