// Rendering: everything is drawn as flat folded-paper facets on the canvas. One file, one
// camera; draws the world (biome cells as quads + decorations + landmarks + NPCs + vehicles
// + player), the HUD (minimap, quest tracker, speedometer, message toasts), the fullscreen
// map (M), and the title/victory screens.

import { FIELD, WORLD, PALETTE as C, FONT, DAY_LENGTH } from './config.js';
import { CELL, COLS, ROWS, LANDMARKS } from './world.js';
import { NPCS } from './world.js';
import { npcName, landmarkName } from './quests.js';

/** Soft ellipse shadow under standing objects — cheap grounded depth. */
function shadow(ctx, x, y, rx, ry, a = 0.16) {
  ctx.fillStyle = `rgba(30,40,60,${a})`;
  ctx.beginPath();
  ctx.ellipse(x, y + 3, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}


export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_MAP = 'map';
export const SCREEN_VICTORY = 'victory';

const BIOME_FILL = {
  grass: C.grass, forest: C.forest, sand: C.sand, city: C.city,
  mountain: C.mountain, snow: C.snow, water: C.water,
};

/** Facet shading: two gentle tones per cell so the terrain reads as folded paper. */
const BIOME_FILL2 = {
  grass: '#95c473', forest: '#569a53', sand: '#ecd69e', city: '#cfc7b6',
  mountain: '#b1aaa2', snow: '#f4f8fa', water: '#5fa9d8',
};

/** A third tone per biome: deterministic per-cell jitter so big fields never look flat.
 *  Tones are kept close together — texture without a harsh checkerboard. */
const BIOME_FILL3 = {
  grass: '#9cca7c', forest: '#63a75c', sand: '#f1dda8', city: '#d6cec0',
  mountain: '#b9b3ab', snow: '#ffffff', water: '#6fb6e0',
};

const TONES = {
  grass: [C.grass, BIOME_FILL2.grass, BIOME_FILL3.grass],
  forest: [C.forest, BIOME_FILL2.forest, BIOME_FILL3.forest],
  sand: [C.sand, BIOME_FILL2.sand, BIOME_FILL3.sand],
  city: ['#ddd2b8', '#d6cbb0', '#e0d6bd'],
  mountain: [C.mountain, BIOME_FILL2.mountain, BIOME_FILL3.mountain],
  snow: [C.snow, BIOME_FILL2.snow, BIOME_FILL3.snow],
  water: [C.water, BIOME_FILL2.water, BIOME_FILL3.water],
};

function fillFor(b, c, r) {
  const m = (c * 13 + r * 7) % 5;
  const t = TONES[b];
  if (m === 0) return t[2];
  return m < 3 ? t[0] : t[1];
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.scale = 1;
    this.offsetX = 0;
    this.offsetY = 0;
    this.time = 0;
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.canvas.width = w; this.canvas.height = h;
    this.scale = Math.max(w / FIELD.width, h / FIELD.height);
    this.offsetX = (w - FIELD.width * this.scale) / 2;
    this.offsetY = (h - FIELD.height * this.scale) / 2;
  }

  beginFrame(state, dt) {
    this.time += dt;
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Depth-graded sea: darker toward the horizon (top), lighter near the viewer.
    const sea = ctx.createLinearGradient(0, 0, 0, this.canvas.height);
    sea.addColorStop(0, '#1d4f78');
    sea.addColorStop(0.55, C.waterDeep);
    sea.addColorStop(1, '#3f83b4');
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const cam = state.camera;
    const s = this.scale;
    ctx.setTransform(s, 0, 0, s, this.offsetX - cam.x * s, this.offsetY - cam.y * s);
    this.ctx.save();
  }

  drawWorld(state) {
    const ctx = this.ctx, cam = state.camera;
    // Visible cell range only.
    const c0 = Math.max(0, Math.floor(cam.x / CELL));
    const r0 = Math.max(0, Math.floor(cam.y / CELL));
    const c1 = Math.min(COLS - 1, Math.ceil((cam.x + FIELD.width) / CELL));
    const r1 = Math.min(ROWS - 1, Math.ceil((cam.y + FIELD.height) / CELL));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const b = state.world.terrain[r][c];
        ctx.fillStyle = fillFor(b, c, r);
        ctx.fillRect(c * CELL, r * CELL, CELL + 1, CELL + 1);
        if (b === 'water') {
          // Layered animated wave crease lines: two frequencies glinting on the sea.
          const w1 = (c * 7 + r * 13) % 9 === 0, w2 = (c * 11 + r * 5) % 13 === 0;
          if (w1 || w2) {
            ctx.lineWidth = w1 ? 2 : 1.5;
            ctx.strokeStyle = w1 ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.24)';
            const ph = (this.time * (w1 ? 30 : 18) + (c * 5 + r * 9)) % CELL;
            ctx.beginPath();
            ctx.moveTo(c * CELL, r * CELL + ph);
            ctx.quadraticCurveTo(c * CELL + CELL / 2, r * CELL + ph - (w1 ? 6 : 4), c * CELL + CELL, r * CELL + ph);
            ctx.stroke();
          }
          // Sun glints: tiny bright dashes shimmering in the water.
          if ((c * 17 + r * 29) % 23 === 0) {
            const tw = 0.35 + 0.3 * Math.sin(this.time * 3 + c + r);
            ctx.fillStyle = `rgba(255,240,200,${tw.toFixed(2)})`;
            ctx.fillRect(c * CELL + CELL * 0.35, r * CELL + CELL * 0.5, 7, 2.5);
          }
        }
      }
    }
    // Shoreline foam: a soft light rim on water cells touching land — makes the coast read.
    for (let r = Math.max(0, r0 - 1); r <= Math.min(ROWS - 1, r1 + 1); r++) {
      for (let c = Math.max(0, c0 - 1); c <= Math.min(COLS - 1, c1 + 1); c++) {
        if (state.world.terrain[r][c] !== 'water') continue;
        const land = (dr, dc) => {
          const rr = r + dr, cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= ROWS || cc >= COLS) return false;
          const b = state.world.terrain[rr][cc];
          return b !== 'water' && b !== undefined;
        };
        const foam = 'rgba(255,255,255,0.30)';
        ctx.fillStyle = foam;
        const x = c * CELL, y = r * CELL;
        if (land(0, -1)) ctx.fillRect(x, y, 5, CELL);
        if (land(0, 1)) ctx.fillRect(x + CELL - 5, y, 5, CELL);
        if (land(-1, 0)) ctx.fillRect(x, y, CELL, 5);
        if (land(1, 0)) ctx.fillRect(x, y + CELL - 5, CELL, 5);
      }
    }
    // Dirt paths: soft tan strokes from Foldspire plaza to the villages and landmarks —
    // drawn under everything so the ground has visible structure.
    this.drawPaths(state);
    // Decorations, sorted with entities by y below.
    const drawables = [];
    const { trees, rocks, houses, props } = state.world.decorations;
    for (const t of trees) if (inView(t.x, t.y, cam)) drawables.push({ y: t.y, kind: 'tree', o: t });
    for (const t of rocks) if (inView(t.x, t.y, cam)) drawables.push({ y: t.y, kind: 'rock', o: t });
    for (const h of houses) if (inView(h.x, h.y, cam)) drawables.push({ y: h.y, kind: 'house', o: h });
    for (const p of props || []) if (inView(p.x, p.y, cam)) drawables.push({ y: p.y, kind: 'prop', o: p });
    for (const lm of LANDMARKS) drawables.push({ y: lm.y + 40, kind: 'landmark', o: lm });
    for (const n of NPCS) drawables.push({ y: n.y, kind: 'npc', o: n });
    for (const v of state.vehicles) drawables.push({ y: v.y, kind: 'vehicle', o: v });
    drawables.push({ y: state.player.y, kind: 'player', o: state.player });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) this['draw_' + d.kind](d.o, state);
    this.drawShoreGlow(state);
    this.drawAmbient(state);
    this.drawWeather(state);
    this.drawDayNight(state);
  }

  /** Weather overlay: grey wash when cloudy, slate wash + falling streaks when raining. */
  drawWeather(state) {
    const ctx = this.ctx, cam = state.camera;
    if (state.weather === 'cloudy') {
      ctx.fillStyle = 'rgba(120,130,150,0.16)';
      ctx.fillRect(cam.x - 10, cam.y - 10, FIELD.width + 20, FIELD.height + 20);
    } else if (state.weather === 'rain') {
      ctx.fillStyle = 'rgba(90,105,130,0.26)';
      ctx.fillRect(cam.x - 10, cam.y - 10, FIELD.width + 20, FIELD.height + 20);
      // Rain streaks: pooled, respawned in camera space, angled by a fixed slant.
      while (state.rainDrops.length < 130) {
        state.rainDrops.push({
          x: cam.x + Math.random() * FIELD.width,
          y: cam.y + Math.random() * FIELD.height,
          v: 420 + Math.random() * 220,
        });
      }
      ctx.strokeStyle = 'rgba(220,235,255,0.5)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (const d of state.rainDrops) {
        d.y += d.v * (1 / 60);
        d.x += d.v * 0.12 * (1 / 60);
        if (d.y > cam.y + FIELD.height + 20 || d.x > cam.x + FIELD.width + 20) {
          d.x = cam.x + Math.random() * FIELD.width;
          d.y = cam.y - 30;
        }
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - 3, d.y + 16);
      }
      ctx.stroke();
    }
  }

  /** Soft distance fog toward the horizon edge + a warm rim around the island shore. */
  drawShoreGlow(state) {
    const ctx = this.ctx, cam = state.camera;
    // Fog band: translucent wash at the top of the viewport (distant), paper-toned.
    const g = ctx.createLinearGradient(0, cam.y - 40, 0, cam.y + FIELD.height * 0.55);
    g.addColorStop(0, 'rgba(251,247,238,0.30)');
    g.addColorStop(1, 'rgba(251,247,238,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cam.x - 10, cam.y - 40, FIELD.width + 20, FIELD.height * 0.6 + 50);
  }

  /** Ambient life: drifting clouds (above), floating light motes + birds (world space). */
  drawAmbient(state) {
    const ctx = this.ctx, cam = state.camera, t = this.time;
    // Clouds: slow parallax paper shapes across the sky-space above the world.
    for (let i = 0; i < 7; i++) {
      const seed = i * 137.5;
      const cx = ((seed * 7 + t * 9) % (WORLD.width + 600)) - 300;
      const cy = 120 + ((seed * 3) % 900);
      if (cx < cam.x - 260 || cx > cam.x + FIELD.width + 260) continue;
      const w = 180 + (seed % 130), h = 44 + (seed % 22);
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - w * 0.3, cy + h * 0.15, w * 0.32, h * 0.42, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + w * 0.32, cy + h * 0.12, w * 0.3, h * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Light motes drifting up, golden-hour dust.
    for (let i = 0; i < 26; i++) {
      const px = cam.x + ((i * 613.7) % FIELD.width);
      const py = cam.y + ((i * 419.3 + t * 22) % FIELD.height);
      const a = 0.10 + 0.10 * Math.sin(t * 1.7 + i);
      ctx.fillStyle = `rgba(255,235,180,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Birds: small V flocks crossing occasionally.
    for (let i = 0; i < 5; i++) {
      const bx = ((i * 811 + t * 42) % (WORLD.width + 800)) - 400;
      const by = 200 + (i * 173) % 700;
      if (bx < cam.x - 60 || bx > cam.x + FIELD.width + 60) continue;
      const flap = Math.sin(t * 6 + i * 2) * 4;
      ctx.strokeStyle = 'rgba(43,43,51,0.55)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(bx - 9, by + flap);
      ctx.lineTo(bx, by);
      ctx.lineTo(bx + 9, by + flap);
      ctx.stroke();
    }
  }

  /** Dirt roads: warm tan ribbons linking the tower plaza, villages and landmarks. */
  drawPaths(state) {
    const ctx = this.ctx, cam = state.camera;
    const nodes = [
      { x: 1450, y: 1750 }, // Foldspire Tower plaza
      ...state.world.villages.map((v) => ({ x: v.x, y: v.y })),
      ...LANDMARKS.map((lm) => ({ x: lm.x, y: lm.y })),
    ];
    const links = [[0, 1], [0, 2], [1, 2], [0, 3], [3, 4], [1, 5], [2, 6], [4, 7]];
    ctx.lineCap = 'round';
    for (const [a, b] of links) {
      const A = nodes[a], B = nodes[b];
      if (!A || !B) continue;
      if (B.x + 200 < cam.x || B.x - 200 > cam.x + FIELD.width) continue;
      if (B.y + 200 < cam.y || B.y - 200 > cam.y + FIELD.height) continue;
      // Curve the road slightly with a perpendicular bow so it doesn't look ruler-straight.
      const mx = (A.x + B.x) / 2 + (B.y - A.y) * 0.12, my = (A.y + B.y) / 2 - (B.x - A.x) * 0.12;
      ctx.strokeStyle = 'rgba(214,186,138,0.75)';
      ctx.lineWidth = 26;
      ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.quadraticCurveTo(mx, my, B.x, B.y); ctx.stroke();
      ctx.strokeStyle = 'rgba(229,203,156,0.6)';
      ctx.lineWidth = 16;
      ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.quadraticCurveTo(mx, my, B.x, B.y); ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }

  draw_prop(p) {
    const ctx = this.ctx, s = p.s;
    if (p.kind === 'tent') {
      // Market tent: striped folded canopy on posts.
      shadow(ctx, p.x, p.y + 3, 34 * s, 9 * s, 0.15);
      ctx.strokeStyle = '#8a6232'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x - 26 * s, p.y); ctx.lineTo(p.x - 26 * s, p.y - 26 * s);
      ctx.moveTo(p.x + 26 * s, p.y); ctx.lineTo(p.x + 26 * s, p.y - 26 * s);
      ctx.stroke();
      ctx.fillStyle = '#e2554b';
      ctx.beginPath();
      ctx.moveTo(p.x - 34 * s, p.y - 24 * s); ctx.lineTo(p.x, p.y - 44 * s); ctx.lineTo(p.x + 34 * s, p.y - 24 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fbf7ee';
      ctx.beginPath();
      ctx.moveTo(p.x - 34 * s, p.y - 24 * s); ctx.lineTo(p.x - 14 * s, p.y - 34 * s); ctx.lineTo(p.x - 6 * s, p.y - 24 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f2c94c';
      ctx.beginPath();
      ctx.moveTo(p.x + 14 * s, p.y - 24 * s); ctx.lineTo(p.x + 22 * s, p.y - 34 * s); ctx.lineTo(p.x + 34 * s, p.y - 24 * s);
      ctx.closePath(); ctx.fill();
    } else if (p.kind === 'lamp') {
      // Street lamp: post with a warm glowing lantern head.
      ctx.strokeStyle = '#4a4438'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 46 * s); ctx.stroke();
      ctx.fillStyle = `rgba(255,214,120,${(0.55 + 0.2 * Math.sin(this.time * 2 + p.x)).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y - 50 * s, 8 * s, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#4a4438'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y - 50 * s, 8 * s, Math.PI, 0); ctx.stroke();
    } else {
      // Basket: a woven pot with rim.
      shadow(ctx, p.x, p.y + 2, 12 * s, 4 * s, 0.12);
      ctx.fillStyle = '#b58a4e';
      ctx.beginPath();
      ctx.moveTo(p.x - 11 * s, p.y); ctx.lineTo(p.x - 8 * s, p.y - 14 * s);
      ctx.lineTo(p.x + 8 * s, p.y - 14 * s); ctx.lineTo(p.x + 11 * s, p.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#946f3a';
      ctx.fillRect(p.x - 11 * s, p.y - 16 * s, 22 * s, 4 * s);
    }
  }

  draw_tree(t) {
    const ctx = this.ctx, s = 26 * t.s;
    shadow(ctx, t.x, t.y, s * 0.5, s * 0.16);
    if (t.kind === 'palm') {
      // Palm: curved trunk with fan fronds — desert/beach variety.
      ctx.strokeStyle = '#8a6232'; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(t.x, t.y);
      ctx.quadraticCurveTo(t.x + 6, t.y - s * 0.5, t.x + 9, t.y - s * 0.85);
      ctx.stroke();
      ctx.strokeStyle = '#3f9a4c'; ctx.lineWidth = 3.5;
      for (const ang of [-2.5, -1.4, -0.4, 0.6, 1.6]) {
        ctx.beginPath();
        ctx.moveTo(t.x + 9, t.y - s * 0.85);
        ctx.quadraticCurveTo(
          t.x + 9 + Math.cos(ang) * s * 0.42, t.y - s * 0.85 + Math.sin(ang) * s * 0.3 - 4,
          t.x + 9 + Math.cos(ang) * s * 0.62, t.y - s * 0.85 + Math.sin(ang) * s * 0.5 + 6);
        ctx.stroke();
      }
      return;
    }
    if (t.kind === 'pine') {
      // Tall alpine pine: three stacked tiers, darker.
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(t.x - 3, t.y - s * 0.5, 6, s * 0.55);
      for (const [y0, w] of [[-s * 1.5, 0.4], [-s * 1.05, 0.52], [-s * 0.62, 0.62]]) {
        ctx.fillStyle = '#2f6b33';
        ctx.beginPath();
        ctx.moveTo(t.x, y0);
        ctx.lineTo(t.x + s * w, y0 + s * 0.5);
        ctx.lineTo(t.x - s * w, y0 + s * 0.5);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#3f7d42';
        ctx.beginPath();
        ctx.moveTo(t.x, y0);
        ctx.lineTo(t.x + s * w * 0.4, y0 + s * 0.5);
        ctx.lineTo(t.x - s * w * 0.25, y0 + s * 0.5);
        ctx.closePath(); ctx.fill();
      }
      return;
    }
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(t.x - 3, t.y - s * 0.5, 6, s * 0.55);
    ctx.fillStyle = '#3f7a3c';
    ctx.beginPath();
    ctx.moveTo(t.x, t.y - s * 1.25);
    ctx.lineTo(t.x + s * 0.62, t.y - s * 0.42);
    ctx.lineTo(t.x - s * 0.62, t.y - s * 0.42);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#549b50';
    ctx.beginPath();
    ctx.moveTo(t.x, t.y - s * 1.25);
    ctx.lineTo(t.x + s * 0.3, t.y - s * 0.42);
    ctx.lineTo(t.x - s * 0.3, t.y - s * 0.42);
    ctx.closePath(); ctx.fill();
  }

  draw_rock(r) {
    const ctx = this.ctx, s = 14 * r.s;
    shadow(ctx, r.x, r.y, s * 0.9, s * 0.3);
    ctx.fillStyle = '#8d867d';
    ctx.beginPath();
    ctx.moveTo(r.x, r.y - s); ctx.lineTo(r.x + s, r.y);
    ctx.lineTo(r.x - s, r.y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a8a199';
    ctx.beginPath();
    ctx.moveTo(r.x, r.y - s); ctx.lineTo(r.x + s * 0.4, r.y);
    ctx.lineTo(r.x - s * 0.3, r.y); ctx.closePath(); ctx.fill();
  }

  draw_house(h) {
    const ctx = this.ctx;
    shadow(ctx, h.x, h.y + 4, h.w * 0.62, h.h * 0.22);
    ctx.fillStyle = '#e9e2d2';
    ctx.fillRect(h.x - h.w / 2, h.y - h.h, h.w, h.h);
    ctx.fillStyle = C.accent;
    ctx.beginPath();
    ctx.moveTo(h.x - h.w / 2 - 6, h.y - h.h);
    ctx.lineTo(h.x, h.y - h.h - h.w * 0.4);
    ctx.lineTo(h.x + h.w / 2 + 6, h.y - h.h);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.ink;
    ctx.fillRect(h.x - 5, h.y - 16, 10, 16);
  }

  draw_landmark(lm, state) {
    const ctx = this.ctx;
    const seen = state.quests.visited.has(lm.id);
    ctx.save();
    ctx.translate(lm.x, lm.y);
    switch (lm.kind) {
      case 'tower': { // Foldspire: a tall folded spire with lit windows and a drifting beacon beam
        shadow(ctx, 0, 6, 60, 18, 0.2);
        // Long golden-hour shadow cast across the plaza toward the south-east.
        const sunG = ctx.createLinearGradient(0, 0, 190, 60);
        sunG.addColorStop(0, 'rgba(150,120,80,0.22)');
        sunG.addColorStop(1, 'rgba(150,120,80,0)');
        ctx.fillStyle = sunG;
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(190, 56); ctx.lineTo(150, 96); ctx.lineTo(0, 30);
        ctx.closePath(); ctx.fill();
        // Wider stepped base: a stone plaza plinth under the spire.
        ctx.fillStyle = '#cfc4aa';
        ctx.fillRect(-52, -26, 104, 26);
        ctx.fillStyle = '#bdb49c';
        ctx.fillRect(-52, -26, 52, 26);
        ctx.fillStyle = '#e2d8c0';
        ctx.fillRect(-40, -44, 80, 20);
        ctx.fillStyle = '#d0c6ac';
        ctx.fillRect(-40, -44, 40, 20);
        // The spire body.
        ctx.fillStyle = '#f5efe2';
        ctx.beginPath();
        ctx.moveTo(0, -320); ctx.lineTo(40, -240); ctx.lineTo(26, -44);
        ctx.lineTo(-26, -44); ctx.lineTo(-40, -240); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ddd3bd';
        ctx.beginPath(); ctx.moveTo(0, -320); ctx.lineTo(40, -240); ctx.lineTo(0, -228); ctx.closePath(); ctx.fill();
        // Colour bands: warm accent creases ringing the spire as it folds upward.
        for (const [y0, hh, col] of [[-250, 12, C.accent], [-160, 10, C.gold], [-90, 12, C.accent]]) {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(-40 + (320 + y0) * 0.062, y0);
          ctx.lineTo(40 - (320 + y0) * 0.062, y0);
          ctx.lineTo(40 - (320 + y0 + hh) * 0.062, y0 + hh);
          ctx.lineTo(-40 + (320 + y0 + hh) * 0.062, y0 + hh);
          ctx.closePath(); ctx.fill();
        }
        // Windows: two columns of lit paper creases, glowing warm at this hour.
        const lit = 0.75 + 0.2 * Math.sin(this.time * 1.4);
        for (const [wx, wy] of [[-14, -270], [10, -270], [-14, -215], [10, -215], [-14, -140], [10, -140], [-14, -95], [10, -95], [-13, -65], [11, -65]]) {
          ctx.fillStyle = `rgba(255,205,110,${lit.toFixed(2)})`;
          ctx.fillRect(wx, wy, 7, 12);
          ctx.strokeStyle = 'rgba(43,43,51,0.55)';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(wx, wy, 7, 12);
        }
        ctx.fillStyle = C.accent;
        ctx.beginPath(); ctx.moveTo(0, -356); ctx.lineTo(13, -320); ctx.lineTo(-13, -320); ctx.closePath(); ctx.fill();
        // Beacon glow at the crown + a faint vertical light shaft.
        const pulse = 0.35 + 0.2 * Math.sin(this.time * 2.2);
        const beam = ctx.createLinearGradient(0, -330, 0, 60);
        beam.addColorStop(0, `rgba(255,214,120,${(pulse * 0.5).toFixed(2)})`);
        beam.addColorStop(1, 'rgba(255,214,120,0)');
        ctx.fillStyle = beam;
        ctx.fillRect(-9, -330, 18, 390);
        ctx.fillStyle = `rgba(255,224,150,${pulse.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(0, -326, 10, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'monument': { // Crane Monument: a giant origami crane
        shadow(ctx, 0, 6, 100, 22, 0.2);
        ctx.fillStyle = '#fdf6e5';
        ctx.beginPath();
        ctx.moveTo(-90, 0); ctx.lineTo(-10, -40); ctx.lineTo(20, -110);
        ctx.lineTo(60, -30); ctx.lineTo(90, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#eadfc6';
        ctx.beginPath(); ctx.moveTo(20, -110); ctx.lineTo(60, -30); ctx.lineTo(30, -28); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = C.ink; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(20, -110); ctx.lineTo(38, -140); ctx.stroke();
        break;
      }
      case 'ruins': { // Sunken Ruins: broken folded columns
        ctx.fillStyle = '#cfc7b2';
        for (const [dx, hh] of [[-44, 60], [-12, 92], [30, 50]]) {
          ctx.fillRect(dx, -hh, 18, hh);
          ctx.fillStyle = '#bdb49c'; ctx.fillRect(dx, -hh, 9, hh); ctx.fillStyle = '#cfc7b2';
        }
        break;
      }
      case 'lighthouse': {
        shadow(ctx, 0, 6, 30, 10, 0.18);
        ctx.fillStyle = '#fbf7ee';
        ctx.fillRect(-16, -120, 32, 120);
        ctx.fillStyle = C.accent;
        ctx.fillRect(-16, -120, 32, 26); ctx.fillRect(-16, -68, 32, 26);
        ctx.fillStyle = C.gold;
        ctx.beginPath(); ctx.arc(0, -132, 14, 0, Math.PI * 2); ctx.fill();
        // Rotating light sweep across the water when visited quest lit it.
        if (state.quests.visited.has(lm.id)) {
          ctx.save();
          ctx.rotate(Math.sin(this.time * 0.9) * 0.6);
          const sweep = ctx.createLinearGradient(0, -132, 260, -132);
          sweep.addColorStop(0, 'rgba(255,236,170,0.35)');
          sweep.addColorStop(1, 'rgba(255,236,170,0)');
          ctx.fillStyle = sweep;
          ctx.beginPath();
          ctx.moveTo(0, -132); ctx.lineTo(280, -132 - 46); ctx.lineTo(280, -132 + 46);
          ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        break;
      }
      case 'shrine': {
        ctx.fillStyle = '#e0554b';
        ctx.fillRect(-52, -96, 104, 12);
        ctx.fillRect(-40, -66, 80, 10);
        ctx.fillStyle = '#c9483f';
        ctx.fillRect(-14, -96, 10, 96); ctx.fillRect(12, -96, 10, 96);
        break;
      }
      case 'bridge': {
        ctx.strokeStyle = '#a9793f'; ctx.lineWidth = 10;
        ctx.beginPath(); ctx.moveTo(-110, 0); ctx.quadraticCurveTo(0, -46, 110, 0); ctx.stroke();
        ctx.strokeStyle = '#8a6232'; ctx.lineWidth = 3;
        for (const t of [-70, -30, 10, 50]) {
          ctx.beginPath(); ctx.moveTo(t, -10); ctx.lineTo(t, -30); ctx.stroke();
        }
        break;
      }
    }
    // Name + visited tick, always readable.
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'center';
    const label = seen ? `${lm.name} ✓` : lm.name;
    const w = ctx.measureText(label).width + 16;
    ctx.fillStyle = C.panel;
    ctx.fillRect(-w / 2, -216, w, 24);
    ctx.fillStyle = C.text;
    ctx.fillText(label, 0, -199);
    ctx.restore();
  }

  draw_npc(n, state) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(n.x, n.y);
    shadow(ctx, 0, 4, 15, 5, 0.14);
    // A folded paper figure: triangle body, circle head, bobbing.
    const bob = Math.sin(this.time * 2 + n.x) * 2;
    ctx.fillStyle = '#7a6cc8';
    ctx.beginPath();
    ctx.moveTo(0, -34 + bob); ctx.lineTo(16, 0); ctx.lineTo(-16, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f3d9b0';
    ctx.beginPath(); ctx.arc(0, -42 + bob, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.ink;
    ctx.beginPath(); ctx.arc(-3, -44 + bob, 1.6, 0, Math.PI * 2); ctx.arc(3, -44 + bob, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.font = `12px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillStyle = C.text;
    ctx.fillText(npcName(n.id), 0, 16);
    ctx.restore();
  }

  draw_vehicle(v, state) {
    if (v.riding) return; // the player sprite stands in for it while ridden
    const ctx = this.ctx;
    ctx.save(); ctx.translate(v.x, v.y);
    shadow(ctx, 0, 6, 36, 10, 0.16);
    if (v.id === 'car') {
      ctx.fillStyle = C.accent;
      ctx.fillRect(-30, -16, 60, 18);
      ctx.fillStyle = '#c9483f';
      ctx.fillRect(-14, -28, 28, 14);
      ctx.fillStyle = C.ink;
      ctx.fillRect(-22, 0, 12, 6); ctx.fillRect(10, 0, 12, 6);
    } else {
      ctx.fillStyle = '#e9e2d2';
      ctx.beginPath();
      ctx.moveTo(-36, -4); ctx.lineTo(0, -22); ctx.lineTo(36, -4); ctx.lineTo(0, 14);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#cfc7b2';
      ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(36, -4); ctx.lineTo(0, -2); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  draw_player(p, state) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(p.x, p.y);
    shadow(ctx, 0, 4, p.mode === 'foot' ? 14 : 34, p.mode === 'foot' ? 5 : 10, 0.16);
    if (p.mode === 'boat') { this.drawWake(p); this.draw_boatRider(); ctx.restore(); return; }
    const bob = Math.sin(p.walkPhase * Math.PI * 2) * 2.5;
    const step = Math.sin(p.walkPhase * Math.PI * 2) * 6;
    if (p.mode === 'car') {
      ctx.fillStyle = C.accent;
      ctx.fillRect(-30, -18, 60, 18);
      ctx.fillStyle = '#c9483f';
      ctx.fillRect(-14, -30, 28, 14);
      ctx.fillStyle = C.ink;
      ctx.fillRect(-22, 0, 12, 6); ctx.fillRect(10, 0, 12, 6);
      ctx.restore(); return;
    }
    // Walking crane: body triangle, folded wing, two legs waddling, faces p.facing.
    ctx.scale(p.facing, 1);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-4, -10); ctx.lineTo(-6 + step * 0.5, 0);
    ctx.moveTo(4, -10); ctx.lineTo(6 - step * 0.5, 0);
    ctx.stroke();
    ctx.fillStyle = '#fdf6e5';
    ctx.beginPath();
    ctx.moveTo(0, -44 + bob); ctx.lineTo(16, -12 + bob); ctx.lineTo(-12, -10 + bob);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e6dcbf';
    ctx.beginPath();
    ctx.moveTo(0, -44 + bob); ctx.lineTo(4, -20 + bob); ctx.lineTo(-10, -14 + bob);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -44 + bob); ctx.lineTo(9, -54 + bob); ctx.stroke();
    ctx.fillStyle = C.ink;
    ctx.beginPath(); ctx.arc(8, -53 + bob, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  /** Boat wake: V-shaped foam trail behind the moving boat, fading with distance. */
  drawWake(p) {
    const ctx = this.ctx;
    const speed = p.speedNow;
    if (speed < 10) return;
    const len = Math.min(140, speed * 0.5);
    ctx.save();
    ctx.rotate(Math.atan2(0, p.facing)); // keep wake behind along travel direction (x axis)
    for (let i = 0; i < 3; i++) {
      const d = len * (0.35 + i * 0.32);
      const spread = 10 + d * 0.35;
      const a = 0.4 - i * 0.11;
      ctx.strokeStyle = `rgba(255,255,255,${a.toFixed(2)})`;
      ctx.lineWidth = 4 - i;
      ctx.beginPath();
      ctx.moveTo(-d - 24, -spread * 0.4);
      ctx.lineTo(-d - 24 - 10, -spread);
      ctx.moveTo(-d - 24, spread * 0.4);
      ctx.lineTo(-d - 24 - 10, spread);
      ctx.stroke();
    }
    ctx.restore();
  }

  draw_boatRider() {
    const ctx = this.ctx;
    ctx.fillStyle = '#e9e2d2';
    ctx.beginPath();
    ctx.moveTo(-36, -4); ctx.lineTo(0, -22); ctx.lineTo(36, -4); ctx.lineTo(0, 14);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#cfc7b2';
    ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(36, -4); ctx.lineTo(0, -2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7a6cc8';
    ctx.beginPath();
    ctx.moveTo(0, -44); ctx.lineTo(10, -24); ctx.lineTo(-10, -24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f3d9b0';
    ctx.beginPath(); ctx.arc(0, -50, 7, 0, Math.PI * 2); ctx.fill();
  }

  drawDayNight(state) {
    // Cheap tint overlay: warm at noon, deep blue at night, handled per camera-space rect.
    const t = (state.clock % DAY_LENGTH) / DAY_LENGTH; // 0..1
    const night = Math.max(0, Math.cos(t * Math.PI * 2)); // 1 at midnight
    if (night > 0.05) {
      const ctx = this.ctx;
      ctx.fillStyle = `rgba(20,24,60,${night * 0.42})`;
      ctx.fillRect(state.camera.x - 10, state.camera.y - 10, FIELD.width + 20, FIELD.height + 20);
    }
  }

  // ---- HUD (drawn in screen space) ----

  drawHUD(state) {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const q = state.quests.current();
    // Quest tracker, top-left.
    ctx.font = `14px ${FONT}`;
    ctx.textAlign = 'left';
    const boxW = 420;
    let boxH = 66;
    if (q && q.need) boxH = 88;
    ctx.fillStyle = C.panel;
    ctx.fillRect(16, 16, boxW, boxH);
    ctx.fillStyle = C.gold;
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText(q ? `QUEST: ${q.title}` : 'ALL QUESTS COMPLETE', 28, 40);
    ctx.fillStyle = C.text;
    ctx.font = `14px ${FONT}`;
    ctx.fillText(q ? q.objective.slice(0, 46) + (q.progressNote ? ` (${q.progressNote})` : '') : 'The whole of Paper Isles is crossed.', 28, 62);
    if (q) { ctx.fillStyle = C.muted; ctx.fillText(q.hint.slice(0, 54), 28, 82); }
    // Crests + shards, right of tracker.
    ctx.fillStyle = C.panel;
    ctx.fillRect(16 + boxW + 12, 16, 220, 44);
    ctx.fillStyle = C.gold;
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText(`✦ ${state.quests.crests}`, 474, 44);
    ctx.fillStyle = C.text;
    ctx.fillText(`★ ${state.quests.shards}/3`, 574, 44);
    // Prompt.
    if (state.prompt) {
      ctx.font = `bold 16px ${FONT}`;
      ctx.textAlign = 'center';
      const w = ctx.measureText(state.prompt).width + 24;
      ctx.fillStyle = C.panel;
      ctx.fillRect(FIELD.width / 2 - w / 2, FIELD.height - 120, w, 34);
      ctx.fillStyle = C.gold;
      ctx.fillText(state.prompt, FIELD.width / 2, FIELD.height - 97);
    }
    // Speedometer while riding.
    if (state.player.mode !== 'foot') {
      ctx.fillStyle = C.panel;
      ctx.fillRect(FIELD.width - 220, FIELD.height - 90, 200, 60);
      ctx.fillStyle = C.gold;
      ctx.font = `bold 26px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(`${Math.round(state.player.speedNow / 10)}`, FIELD.width - 204, FIELD.height - 50);
      ctx.fillStyle = C.text;
      ctx.font = `13px ${FONT}`;
      ctx.fillText('paper-km/h', FIELD.width - 130, FIELD.height - 50);
      ctx.fillStyle = C.muted;
      ctx.fillText(`${state.player.mode === 'car' ? 'PAPER CAR' : 'PAPER BOAT'} — E to hop out`, FIELD.width - 204, FIELD.height - 40);
    }
    // Toast.
    if (state.quests.messageTimer > 0 && state.quests.message) {
      ctx.font = `15px ${FONT}`;
      ctx.textAlign = 'center';
      const lines = wrap(ctx, state.quests.message, 620);
      const h = lines.length * 22 + 20;
      ctx.fillStyle = C.panel;
      ctx.fillRect(FIELD.width / 2 - 330, FIELD.height - 60 - h, 660, h);
      ctx.fillStyle = C.text;
      lines.forEach((ln, i) => ctx.fillText(ln, FIELD.width / 2, FIELD.height - 40 - h + 24 + i * 22));
    }
    this.drawMinimap(state);
  }

  drawMinimap(state) {
    const ctx = this.ctx;
    const mw = 190, mh = 142, mx = FIELD.width - mw - 16, my = 16;
    const sx = mw / WORLD.width, sy = mh / WORLD.height;
    ctx.fillStyle = 'rgba(43,43,51,0.85)';
    ctx.fillRect(mx - 4, my - 4, mw + 8, mh + 8);
    ctx.fillStyle = C.water;
    ctx.fillRect(mx, my, mw, mh);
    ctx.save();
    ctx.beginPath(); ctx.rect(mx, my, mw, mh); ctx.clip();
    for (let r = 0; r < ROWS; r += 4) {
      for (let c = 0; c < COLS; c += 4) {
        const b = state.world.terrain[r][c];
        ctx.fillStyle = BIOME_FILL[b];
        ctx.fillRect(mx + c * CELL * sx, my + r * CELL * sy, CELL * 4 * sx + 1, CELL * 4 * sy + 1);
      }
    }
    // Landmarks + route + player.
    ctx.font = `bold 10px ${FONT}`;
    ctx.textAlign = 'center';
    for (const lm of LANDMARKS) {
      const x = mx + lm.x * sx, y = my + lm.y * sy;
      ctx.fillStyle = state.quests.visited.has(lm.id) ? C.gold : C.accent;
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    }
    const q = state.quests.current();
    if (q) {
      ctx.strokeStyle = C.gold; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(mx + state.player.x * sx, my + state.player.y * sy);
      ctx.lineTo(mx + q.target.x * sx, my + q.target.y * sy);
      ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(mx + state.player.x * sx, my + state.player.y * sy, 4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
    ctx.fillStyle = C.text;
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText('MINIMAP — M for full map', mx + mw, my + mh + 12);
  }

  // ---- Fullscreen map ----

  drawMap(state) {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = C.paper;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const mw = 1080, mh = 810, mx = (FIELD.width - mw) / 2, my = 40;
    const sx = mw / WORLD.width, sy = mh / WORLD.height;
    ctx.fillStyle = C.water;
    ctx.fillRect(mx, my, mw, mh);
    for (let r = 0; r < ROWS; r += 2) {
      for (let c = 0; c < COLS; c += 2) {
        const b = state.world.terrain[r][c];
        ctx.fillStyle = BIOME_FILL[b];
        ctx.fillRect(mx + c * CELL * sx, my + r * CELL * sy, CELL * 2 * sx + 1, CELL * 2 * sy + 1);
      }
    }
    // Villages.
    ctx.font = `bold 14px ${FONT}`; ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(251,247,238,0.9)';
    for (const v of state.world.villages) {
      const x = mx + v.x * sx, y = my + v.y * sy;
      ctx.fillStyle = C.ink;
      ctx.fillRect(x - 5, y - 5, 10, 10);
      ctx.strokeText(v.name, x, y - 12);
      ctx.fillText(v.name, x, y - 12);
    }
    // Landmarks: icon dot + name.
    for (const lm of LANDMARKS) {
      const x = mx + lm.x * sx, y = my + lm.y * sy;
      ctx.fillStyle = state.quests.visited.has(lm.id) ? C.gold : C.accent;
      ctx.beginPath();
      if (lm.kind === 'tower') { ctx.moveTo(x, y - 10); ctx.lineTo(x + 7, y + 6); ctx.lineTo(x - 7, y + 6); ctx.closePath(); ctx.fill(); }
      else if (lm.kind === 'shrine') { ctx.fillRect(x - 8, y - 4, 16, 8); ctx.fillRect(x - 2, y - 9, 4, 12); }
      else { ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = C.ink;
      ctx.strokeText(lm.name, x, y + 26);
      ctx.fillText(lm.name, x, y + 26);
    }
    // Route: player -> via -> target of the current quest, dashed gold.
    const q = state.quests.current();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(mx + state.player.x * sx, my + state.player.y * sy);
    if (q && q.via) ctx.lineTo(mx + q.via.x * sx, my + q.via.y * sy);
    if (q) ctx.lineTo(mx + q.target.x * sx, my + q.target.y * sy);
    ctx.stroke(); ctx.setLineDash([]);
    // Player marker.
    const px = mx + state.player.x * sx, py = my + state.player.y * sy;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(px, py, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = C.ink;
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillText('YOU', px, py + 26);
    // Objective card.
    ctx.fillStyle = C.panel;
    ctx.fillRect(mx, my + mh + 14, mw, 40);
    ctx.fillStyle = C.gold;
    ctx.font = `bold 16px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(q ? `ROUTE: ${q.objective}` : 'ROUTE: island crossed — explore freely!', mx + 14, my + mh + 40);
    ctx.fillStyle = C.text;
    ctx.font = `13px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText('Press M or Esc to close the map', mx + mw - 14, my + mh + 40);
  }

  drawTitle(state) {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Cinematic teaser: the real world, golden-hour, seen from above Foldspire Village.
    // We render the actual terrain + landmarks + NPCs at half scale through the camera.
    ctx.fillStyle = C.waterDeep;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const zoom = 0.68;
    const cx = 1450, cy = 1660; // Foldspire Tower plaza, framed high so the spire reads
    ctx.save();
    ctx.translate(FIELD.width / 2, FIELD.height / 2 - 60);
    ctx.scale(zoom, zoom);
    ctx.translate(-cx, -cy);
    const half = FIELD.width / zoom / 2, halfH = FIELD.height / zoom / 2;
    const c0 = Math.max(0, Math.floor((cx - half) / CELL)), r0 = Math.max(0, Math.floor((cy - halfH) / CELL));
    const c1 = Math.min(COLS - 1, Math.ceil((cx + half) / CELL)), r1 = Math.min(ROWS - 1, Math.ceil((cy + halfH) / CELL));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const b = state.world.terrain[r][c];
        ctx.fillStyle = fillFor(b, c, r);
        ctx.fillRect(c * CELL, r * CELL, CELL + 1, CELL + 1);
        if (b === 'water' && (c * 7 + r * 13) % 9 === 0) {
          ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
          const ph = (this.time * 30 + (c + r) * 5) % CELL;
          ctx.beginPath();
          ctx.moveTo(c * CELL, r * CELL + ph);
          ctx.quadraticCurveTo(c * CELL + CELL / 2, r * CELL + ph - 6, c * CELL + CELL, r * CELL + ph);
          ctx.stroke();
        }
      }
    }
    // Shoreline foam rim.
    for (let r = Math.max(0, r0 - 1); r <= Math.min(ROWS - 1, r1 + 1); r++) {
      for (let c = Math.max(0, c0 - 1); c <= Math.min(COLS - 1, c1 + 1); c++) {
        if (state.world.terrain[r][c] !== 'water') continue;
        const land = (dr, dc) => {
          const rr = r + dr, cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= ROWS || cc >= COLS) return false;
          return state.world.terrain[rr][cc] !== 'water';
        };
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        const x = c * CELL, y = r * CELL;
        if (land(0, -1)) ctx.fillRect(x, y, 5, CELL);
        if (land(0, 1)) ctx.fillRect(x + CELL - 5, y, 5, CELL);
        if (land(-1, 0)) ctx.fillRect(x, y, CELL, 5);
        if (land(1, 0)) ctx.fillRect(x, y + CELL - 5, CELL, 5);
      }
    }
    // Dirt paths first (under the scene), then trees, props, houses, NPCs.
    this.drawPaths({ camera: { x: cx - half, y: cy - halfH }, world: state.world });
    // Trees near the plaza.
    for (const t of state.world.decorations.trees) {
      if (Math.abs(t.x - cx) < half && Math.abs(t.y - cy) < halfH) this.draw_tree(t);
    }
    for (const p of (state.world.decorations.props || [])) {
      if (Math.abs(p.x - cx) < half && Math.abs(p.y - cy) < halfH) this.draw_prop(p);
    }
    for (const h of state.world.decorations.houses) {
      if (Math.abs(h.x - cx) < half && Math.abs(h.y - cy) < halfH) this.draw_house(h);
    }
    for (const n of NPCS) if (Math.abs(n.x - cx) < half && Math.abs(n.y - cy) < halfH) this.draw_npc(n, state);
    for (const lm of LANDMARKS) if (Math.abs(lm.x - cx) < half * 1.1 && Math.abs(lm.y - cy) < halfH * 1.1) this.draw_landmark(lm, state);
    // The hero crane standing before the tower.
    this.draw_player({ x: cx, y: cy + 130, facing: 1, mode: 'foot', walkPhase: 0 }, state);
    ctx.restore();
    // Golden-hour warm wash over the teaser.
    ctx.fillStyle = 'rgba(255,170,90,0.14)';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    // Clouds drift over the title scene too.
    this.drawAmbient({ camera: { x: cx - half, y: cy - halfH } });
    // Title banner.
    ctx.fillStyle = 'rgba(43,43,51,0.88)';
    ctx.fillRect(FIELD.width / 2 - 380, 40, 760, 130);
    ctx.fillStyle = C.gold;
    ctx.font = `bold 56px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('PAPER ISLES', FIELD.width / 2, 108);
    ctx.fillStyle = C.text;
    ctx.font = `italic 20px ${FONT}`;
    ctx.fillText('an origami open world — cross it on foot, by car and by boat', FIELD.width / 2, 142);
    ctx.fillStyle = C.panel;
    ctx.fillRect(FIELD.width / 2 - 300, 770, 600, 60);
    ctx.fillStyle = C.text;
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillText('WASD / arrows to move · E interact & vehicles · M map', FIELD.width / 2, 796);
    ctx.fillStyle = C.gold;
    ctx.fillText('Press ENTER to unfold the world', FIELD.width / 2, 820);
  }

  drawVictory(state) {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = C.paper;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = C.panel;
    ctx.fillRect(FIELD.width / 2 - 420, 250, 840, 380);
    ctx.fillStyle = C.gold;
    ctx.font = `bold 46px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('WORLD CROSSED!', FIELD.width / 2, 340);
    ctx.fillStyle = C.text;
    ctx.font = `20px ${FONT}`;
    ctx.fillText('Every quest complete — Paper Isles crossed on foot, by car and by boat.', FIELD.width / 2, 396);
    ctx.fillText(`Crests earned: ${state.quests.crests}   ·   Landmarks visited: ${state.quests.visited.size}/${LANDMARKS.length}`, FIELD.width / 2, 440);
    ctx.font = `16px ${FONT}`;
    ctx.fillText('Press ENTER to keep exploring the isles.', FIELD.width / 2, 560);
  }

  endFrame() {
    const ctx = this.ctx;
    ctx.restore(); // pop the camera transform saved in beginFrame
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const w = this.canvas.width, h = this.canvas.height;
    // Warm/saturate grade: a very light amber wash keeps the paper golden-hour feel.
    ctx.fillStyle = 'rgba(255,190,110,0.05)';
    ctx.fillRect(0, 0, w, h);
    // Vignette: soft dark edges pull the eye to the centre of the scene.
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(20,16,40,0.26)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

function inView(x, y, cam) {
  return x > cam.x - 80 && x < cam.x + FIELD.width + 80 && y > cam.y - 100 && y < cam.y + FIELD.height + 80;
}

function wrap(ctx, text, maxW) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; }
    else line = t;
  }
  if (line) lines.push(line);
  return lines;
}
