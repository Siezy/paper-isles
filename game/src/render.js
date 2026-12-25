// Rendering: everything is drawn as flat folded-paper facets on the canvas. One file, one
// camera; draws the world (biome cells as quads + decorations + landmarks + NPCs + vehicles
// + player), the HUD (minimap, quest tracker, speedometer, message toasts), the fullscreen
// map (M), and the title/victory screens.

import { FIELD, WORLD, PALETTE as C, FONT, DAY_LENGTH } from './config.js';
import { CELL, COLS, ROWS, LANDMARKS } from './world.js';
import { NPCS } from './world.js';
import { npcName, landmarkName } from './quests.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_MAP = 'map';
export const SCREEN_VICTORY = 'victory';

const BIOME_FILL = {
  grass: C.grass, forest: C.forest, sand: C.sand, city: C.city,
  mountain: C.mountain, snow: C.snow, water: C.water,
};

/** Facet shading: alternate two tones per cell so the terrain reads as folded paper. */
const BIOME_FILL2 = {
  grass: '#9cc978', forest: '#5a9d56', sand: '#f0dc9e', city: '#d5cdbd',
  mountain: '#b6b0a8', snow: '#f8fbfd', water: '#5fa9d8',
};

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
    ctx.fillStyle = C.waterDeep;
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
        ctx.fillStyle = (c + r) % 2 === 0 ? BIOME_FILL[b] : BIOME_FILL2[b];
        ctx.fillRect(c * CELL, r * CELL, CELL + 1, CELL + 1);
        if (b === 'water') {
          // Cheap wave crease lines on some cells.
          if ((c * 7 + r * 13) % 9 === 0) {
            ctx.strokeStyle = 'rgba(255,255,255,0.35)';
            ctx.lineWidth = 2;
            const ph = (this.time * 30 + (c + r) * 5) % CELL;
            ctx.beginPath();
            ctx.moveTo(c * CELL, r * CELL + ph);
            ctx.quadraticCurveTo(c * CELL + CELL / 2, r * CELL + ph - 6, c * CELL + CELL, r * CELL + ph);
            ctx.stroke();
          }
        }
      }
    }
    // Decorations, sorted with entities by y below.
    const drawables = [];
    const { trees, rocks, houses } = state.world.decorations;
    for (const t of trees) if (inView(t.x, t.y, cam)) drawables.push({ y: t.y, kind: 'tree', o: t });
    for (const t of rocks) if (inView(t.x, t.y, cam)) drawables.push({ y: t.y, kind: 'rock', o: t });
    for (const h of houses) if (inView(h.x, h.y, cam)) drawables.push({ y: h.y, kind: 'house', o: h });
    for (const lm of LANDMARKS) drawables.push({ y: lm.y + 40, kind: 'landmark', o: lm });
    for (const n of NPCS) drawables.push({ y: n.y, kind: 'npc', o: n });
    for (const v of state.vehicles) drawables.push({ y: v.y, kind: 'vehicle', o: v });
    drawables.push({ y: state.player.y, kind: 'player', o: state.player });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) this['draw_' + d.kind](d.o, state);
    this.drawDayNight(state);
  }

  draw_tree(t) {
    const ctx = this.ctx, s = 26 * t.s;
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
      case 'tower': { // Foldspire: a tall folded spire
        ctx.fillStyle = '#f5efe2';
        ctx.beginPath();
        ctx.moveTo(0, -170); ctx.lineTo(34, -120); ctx.lineTo(22, 0);
        ctx.lineTo(-22, 0); ctx.lineTo(-34, -120); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ddd3bd';
        ctx.beginPath(); ctx.moveTo(0, -170); ctx.lineTo(34, -120); ctx.lineTo(0, -110); ctx.closePath(); ctx.fill();
        ctx.fillStyle = C.accent;
        ctx.beginPath(); ctx.moveTo(0, -196); ctx.lineTo(10, -170); ctx.lineTo(-10, -170); ctx.closePath(); ctx.fill();
        break;
      }
      case 'monument': { // Crane Monument: a giant origami crane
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
        ctx.fillStyle = '#fbf7ee';
        ctx.fillRect(-16, -120, 32, 120);
        ctx.fillStyle = C.accent;
        ctx.fillRect(-16, -120, 32, 26); ctx.fillRect(-16, -68, 32, 26);
        ctx.fillStyle = C.gold;
        ctx.beginPath(); ctx.arc(0, -132, 14, 0, Math.PI * 2); ctx.fill();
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
    if (p.mode === 'boat') { this.draw_boatRider(); ctx.restore(); return; }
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
    for (const v of state.world.villages) {
      const x = mx + v.x * sx, y = my + v.y * sy;
      ctx.fillStyle = C.ink;
      ctx.fillRect(x - 5, y - 5, 10, 10);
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
      ctx.fillText(lm.name, x, y + 24);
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
    // Teaser: the island seen small behind the title.
    ctx.fillStyle = C.water;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const mw = 900, mh = 640, mx = (FIELD.width - mw) / 2, my = 90;
    const sx = mw / WORLD.width, sy = mh / WORLD.height;
    ctx.save();
    ctx.translate(mx, my);
    ctx.scale(1, 1);
    for (let r = 0; r < ROWS; r += 3) {
      for (let c = 0; c < COLS; c += 3) {
        const b = state.world.terrain[r][c];
        ctx.fillStyle = BIOME_FILL[b];
        ctx.fillRect(c * CELL * sx, r * CELL * sy, CELL * 3 * sx + 1, CELL * 3 * sy + 1);
      }
    }
    for (const lm of LANDMARKS) {
      ctx.fillStyle = C.accent;
      ctx.beginPath(); ctx.arc(lm.x * sx, lm.y * sy, 6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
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

  endFrame() { this.ctx.restore(); }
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
