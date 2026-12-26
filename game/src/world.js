// World generation: one big origami island (4000x3000 world units) with distinct biomes,
// folded-paper terrain drawn as layered facets, five iconic landmarks, villages, trees and
// NPCs. Everything is generated from a fixed seed, so the island is the same every run.
//
// Terrain model: a coarse grid of cells (64 world units), each assigned a biome by a smooth
// island shape (distance from centre) plus seeded noise. Water fills the ocean ring and a
// lake; a mountain ridge crosses the north-west. Biomes: city, village-less grass, forest,
// sand (beach + desert east), water, mountain, snow (peaks).

import { WORLD, OCEAN_MARGIN } from './config.js';
import { mulberry32, WORLD_SEED } from './random.js';

export const CELL = 64;
export const COLS = Math.floor(WORLD.width / CELL);
export const ROWS = Math.floor(WORLD.height / CELL);

export const LANDMARKS = [
  { id: 'tower',    name: 'Foldspire Tower',   x: 1450, y: 1750, kind: 'tower' },
  { id: 'monument', name: 'Crane Monument',    x: 3000, y: 1650, kind: 'monument' },
  { id: 'ruins',    name: 'Sunken Ruins',      x: 800,  y: 700,  kind: 'ruins' },
  { id: 'lighthouse', name: 'Gullwing Light',  x: 3550, y: 2450, kind: 'lighthouse' },
  { id: 'shrine',   name: 'Peak Shrine',       x: 1150, y: 550,  kind: 'shrine' },
  { id: 'bridge',   name: 'Ribbon Bridge',     x: 2250, y: 900,  kind: 'bridge' },
];

/** The six quest NPCs, each with a name, a home position and a quest to hand out. */
export const NPCS = [
  { id: 'elder',  name: 'Elder Origami', x: 1450, y: 1870, dialog: 'Welcome to Paper Isles, traveller. Our great Foldspire has lost its creases. Bring me 3 folded star shards from the ruins and I will chart your course.' },
  { id: 'monk',   name: 'Brother Valley', x: 1180, y: 640,  dialog: 'The Peak Shrine hums when a shard is near. Take one shard up the mountain for me — the climb is steep, walk carefully.' },
  { id: 'sailor', name: 'Captain Crease', x: 3520, y: 2400, dialog: 'My boat waits at the shore. Take it across the strait and light the Gullwing Light — the paper seas are dark without it.' },
  { id: 'kid',    name: 'Pip the Folder', x: 3000, y: 1750, dialog: 'Race you to the Crane Monument! Actually… please just visit it. Grandpa says its wings remember every traveller.' },
  { id: 'farmer', name: 'Fielda', x: 2300, y: 2100, dialog: 'The desert east hides an old engine under the palms. Find the paper car and drive it — it crosses the island twice as fast as any foot.' },
  { id: 'child',  name: 'Small Square', x: 2280, y: 950,  dialog: 'From the Ribbon Bridge you can see the whole island. What a world we live in, right? Cross it end to end one day!' },
];

/** Parked vehicles: the boat sits at the eastern shore, the car at the desert edge. */
export const VEHICLES = [
  { id: 'car', x: 2620, y: 1900 },
  { id: 'boat', x: 3480, y: 2560 },
];

function valueNoise(rng, cols, rows) {
  // Seeded coarse noise: random lattice, bilinear-sampled.
  const lat = [];
  for (let r = 0; r <= rows / 8 + 2; r++) {
    const row = [];
    for (let c = 0; c <= cols / 8 + 2; c++) row.push(rng());
    lat.push(row);
  }
  return (gx, gy) => {
    const x = gx / 8, y = gy / 8;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const a = lat[y0]?.[x0] ?? 0, b = lat[y0]?.[x0 + 1] ?? 0;
    const c2 = lat[y0 + 1]?.[x0] ?? 0, d = lat[y0 + 1]?.[x0 + 1] ?? 0;
    const top = a + (b - a) * fx, bot = c2 + (d - c2) * fx;
    return top + (bot - top) * fy;
  };
}

export class World {
  constructor() {
    const rng = mulberry32(WORLD_SEED);
    this.noise1 = valueNoise(rng, COLS, ROWS);
    this.noise2 = valueNoise(rng, COLS, ROWS);
    // Lake: a disc in the south-west; mountain ridge: a band across the north-west.
    this.lake = { x: 620, y: 2300, r: 300 };
    this.villages = [
      { x: 1450, y: 1850, name: 'Foldspire Village' },
      { x: 3000, y: 1700, name: 'Crane Town' },
      { x: 2280, y: 960, name: 'Bridge Hamlet' },
    ];
    this.buildTerrain();
    this.decorations = this.buildDecorations(rng);
  }

  buildTerrain() {
    const cx = WORLD.width / 2, cy = WORLD.height / 2;
    const rx = WORLD.width / 2 - OCEAN_MARGIN, ry = WORLD.height / 2 - OCEAN_MARGIN;
    this.terrain = new Array(ROWS);
    for (let r = 0; r < ROWS; r++) {
      const row = new Array(COLS);
      for (let c = 0; c < COLS; c++) {
        const wx = c * CELL + CELL / 2, wy = r * CELL + CELL / 2;
        // Island ellipse; edges taper into sea with noise so the coast is organic.
        const nx = (wx - cx) / rx, ny = (wy - cy) / ry;
        const d = Math.hypot(nx, ny);
        const n = this.noise1(c, r) * 0.35 + this.noise2(c, r) * 0.2;
        let biome;
        if (d + n * 0.25 > 1.0) biome = 'water';
        else if (d + n * 0.2 > 0.86) biome = 'sand';
        else {
          // Mountain ridge band across the north-west, with snow at the crest.
          const ridge = Math.abs((wx * 0.6 + wy * 1.4) - 1900);
          const inNW = wx < 1900 && wy < 1300;
          if (inNW && ridge < 180 + n * 220) biome = ridge < 90 ? 'snow' : 'mountain';
          else if (this.nearLake(wx, wy)) biome = 'water';
          else if (this.nearLake(wx, wy, 90)) biome = 'sand';
          else {
            const f = this.noise2(c + 40, r + 40);
            if (wx > 2500 && wy > 1350 && wy < 2200 && f > 0.35) biome = 'forest'; // east woods
            else if (wx > 1280 && wx < 1780 && wy > 1560 && wy < 2080) biome = 'city'; // capital region, compact around Foldspire
            else if (f > 0.62) biome = 'forest';
            else biome = 'grass';
          }
          if (d > 0.78 && biome === 'forest') biome = 'grass';
        }
        row[c] = biome;
      }
      this.terrain[r] = row;
    }
    // Carve flat city pads under the villages so buildings never float on water.
    for (const v of this.villagePads()) this.stamp(v.x, v.y, 4, 4, 'city');
    this.stamp(3540, 2440, 4, 3, 'sand'); // lighthouse shore
    this.stamp(3480, 2560, 2, 2, 'water'); // boat mooring stays water
    this.stamp(2620, 1900, 3, 3, 'sand'); // car park
  }

  villagePads() {
    return [
      { x: 1450, y: 1830 }, { x: 3000, y: 1730 }, { x: 2280, y: 980 },
    ];
  }

  nearLake(x, y, pad = 0) {
    return Math.hypot(x - this.lake.x, y - this.lake.y) < this.lake.r + pad;
  }

  stamp(x, y, cols, rows, biome) {
    const c0 = Math.floor(x / CELL), r0 = Math.floor(y / CELL);
    for (let r = r0; r < r0 + rows && r < ROWS; r++) {
      for (let c = c0; c < c0 + cols && c < COLS; c++) {
        if (r >= 0 && c >= 0) this.terrain[r][c] = biome;
      }
    }
  }

  biomeAt(x, y) {
    const c = Math.min(COLS - 1, Math.max(0, Math.floor(x / CELL)));
    const r = Math.min(ROWS - 1, Math.max(0, Math.floor(y / CELL)));
    return this.terrain[r][c];
  }

  /** True when a world point is inside the island (not open sea). */
  isLand(x, y) {
    const b = this.biomeAt(x, y);
    return b !== 'water' || this.nearLake(x, y);
  }

  buildDecorations(rng) {
    const trees = [], rocks = [], houses = [];
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const biome = this.terrain[r][c];
        const wx = c * CELL + rng() * CELL, wy = r * CELL + rng() * CELL;
        const f = rng();
        if (biome === 'forest' && f < 0.75) trees.push({ x: wx, y: wy, s: 0.8 + rng() * 0.5, kind: rng() < 0.25 ? 'pine' : 'round' });
        else if (biome === 'grass' && f < 0.1) trees.push({ x: wx, y: wy, s: 0.7 + rng() * 0.4, kind: 'round' });
        else if (biome === 'sand' && f >= 0.05 && f < 0.11) trees.push({ x: wx, y: wy, s: 0.7 + rng() * 0.4, kind: 'palm' });
        else if (biome === 'mountain' && f < 0.2) rocks.push({ x: wx, y: wy, s: 0.6 + rng() * 0.8 });
        else if (biome === 'sand' && f < 0.05) rocks.push({ x: wx, y: wy, s: 0.4 + rng() * 0.4 });
        else if (biome === 'snow' && f < 0.12) rocks.push({ x: wx, y: wy, s: 0.5 + rng() * 0.5 });
      }
    }
    for (const v of this.villages) {
      for (let i = 0; i < 10; i++) {
        houses.push({
          x: v.x + (rng() - 0.5) * 360,
          y: v.y + (rng() - 0.5) * 300,
          w: 62 + rng() * 40, h: 46 + rng() * 34,
        });
      }
    }
    // Village props: market tents, baskets and street lamps cluster around the village
    // centre so a village reads as a lived-in square instead of scattered dots.
    const props = [];
    for (const v of this.villages) {
      const kinds = ['tent', 'lamp', 'basket', 'lamp', 'tent', 'basket'];
      for (let i = 0; i < kinds.length; i++) {
        const ang = (i / kinds.length) * Math.PI * 2 + (i % 2) * 0.7;
        const rad = 110 + (i % 3) * 55;
        props.push({ x: v.x + Math.cos(ang) * rad, y: v.y + Math.sin(ang) * rad * 0.7, kind: kinds[i], s: 0.9 + (i % 2) * 0.25 });
      }
    }
    return { trees, rocks, houses, props };
  }
}
