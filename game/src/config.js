// Every tuning number and colour of Paper Isles in one place. The playfield is a fixed
// 1280x900 logical viewport over a much larger world; the renderer scales it to the window,
// so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 900 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The whole world, in world units. The camera never leaves these bounds. */
export const WORLD = { width: 4000, height: 3000 };

/** A wide ring of open sea around the island; crossing it needs the boat. */
export const OCEAN_MARGIN = 220;

/** Walking (on foot) base speed in world units per second, per terrain multiplier below. */
export const FOOT_SPEED = 170;

/** Vehicle speeds, also scaled by terrain. */
export const VEHICLE_SPEEDS = { car: 340, boat: 260 };

/**
 * Terrain speed multipliers for feet, car and boat. Water blocks feet and the car entirely
 * (multiplier 0); the boat only moves on water; mountains slow everything.
 */
export const TERRAIN_MULT = {
  foot: { grass: 1.0, sand: 0.85, forest: 0.7, city: 1.05, mountain: 0.5, water: 0, snow: 0.6 },
  car:  { grass: 1.0, sand: 0.6, forest: 0.5, city: 1.25, mountain: 0.3, water: 0, snow: 0.4 },
  boat: { water: 1.0, grass: 0, sand: 0, forest: 0, city: 0, mountain: 0, snow: 0 },
};

/** Distance at which an NPC, vehicle or landmark prompt ("Press E") appears. */
export const INTERACT_RANGE = 70;

/** How close the player must come to a landmark for its visit to count. */
export const LANDMARK_RANGE = 90;

/** Day/night: a full cycle takes this many seconds of play; drawn as a cheap colour tint. */
export const DAY_LENGTH = 150;

/** Weather cycle: the state shifts through 'clear' -> 'cloudy' -> 'rain', then back. */
export const WEATHER_INTERVAL = 45;

export const PALETTE = {
  sky: '#8ecae6',
  water: '#4f9dd0',
  waterDeep: '#2f6f9f',
  grass: '#8fbf6a',
  forest: '#4e8f4a',
  sand: '#e7d191',
  city: '#c9c1b0',
  mountain: '#a8a29a',
  snow: '#eef2f5',
  ink: '#2b2b33',
  paper: '#fbf7ee',
  accent: '#e2554b',
  gold: '#f2c94c',
  panel: 'rgba(43,43,51,0.82)',
  text: '#fbf7ee',
  muted: '#a9a294',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const BEST_KEY = 'paper-isles.best';
