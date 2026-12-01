// Embervale tuning: every number that shapes the game lives here, so the
// balance of a day, a night and a wolf can be read (and changed) in one place.
export const VIEW = { width: 1280, height: 720 };

export const WORLD = { width: 2600, height: 1900, homeX: 1300, homeY: 950 };

export const DAY = {
  /** Seconds of daylight before dusk. */
  daySeconds: 78,
  /** Seconds of night before the next dawn. */
  nightSeconds: 48,
  /** Survive this many nights; dawn of the next day is the victory. */
  nightsToWin: 7,
};

export const PLAYER = {
  radius: 20,
  speed: 205,
  maxHealth: 100,
  maxHunger: 100,
  /** Hunger lost per second while walking the vale. */
  hungerDrain: 0.85,
  /** Health lost per second while starving. */
  starveDamage: 2.2,
  /** Health regained per second beside a lit campfire, while fed. */
  firesideHeal: 2.0,
  gatherRange: 96,
  gatherSeconds: 0.55,
  attackRange: 78,
  attackArc: 1.9,
  attackDamage: 34,
  attackCooldown: 0.42,
  axeDamage: 52,
  axeGatherSeconds: 0.34,
};

export const RESOURCE = {
  treeWood: 3,
  treeHits: 3,
  rockStone: 3,
  rockHits: 3,
  bushBerries: 2,
  /** Seconds before a picked berry bush fruits again. */
  bushRegrowSeconds: 40,
  /** New trees and rocks drift in at each dawn, up to these counts. */
  treeTarget: 26,
  rockTarget: 14,
  bushTarget: 12,
};

export const WOLF = {
  radius: 22,
  baseHealth: 55,
  healthPerNight: 14,
  speed: 148,
  speedPerNight: 7,
  damage: 9,
  attackCooldown: 1.1,
  attackRange: 46,
  /** Wolves keep this far from a lit campfire unless the night is late. */
  fireKeepAway: 150,
  /** From this night on, hunger drives wolves through the firelight. */
  fearlessNight: 5,
};

export const BUILD = {
  campfire: { wood: 5, stone: 3, radius: 26, light: 260 },
  wall: { wood: 4, radius: 24, health: 120 },
  workbench: { wood: 6, stone: 4, radius: 30 },
  torch: { wood: 2, berry: 1, light: 170 },
};

export const CRAFT = {
  /** Berries eaten raw. */
  berryHunger: 16,
  /** A meal cooked at a campfire: berries in, a hot supper out. */
  mealBerries: 2,
  mealHunger: 46,
  mealHeal: 12,
  /** Stone axe, made at a workbench. */
  axeWood: 4,
  axeStone: 8,
};

export const COLORS = {
  grassA: '#5d8a4a',
  grassB: '#527e42',
  grassC: '#6b9a55',
  dirt: '#8a6b46',
  water: '#3f7f9e',
  waterDeep: '#2f6a8a',
  night: 'rgba(10, 14, 44, 0.82)',
  dusk: 'rgba(64, 32, 64, 0.34)',
};
