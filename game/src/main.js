// Main: boots the game, runs the fixed-step simulation, owns the camera and the interaction
// rules (E to talk / board / collect / activate landmarks, M for the map), and stages the
// screenshot scenes behind ?shot=... for deterministic captures. Screens: title -> play
// (with map overlay) -> victory when every quest is done.

import { FIELD, STEP, INTERACT_RANGE, LANDMARK_RANGE, DAY_LENGTH, WEATHER_INTERVAL } from './config.js';
import { World, NPCS, LANDMARKS } from './world.js';
import { Player } from './player.js';
import { makeVehicles } from './vehicles.js';
import { QuestLog } from './quests.js';
import { Input } from './input.js';
import { Renderer, SCREEN_TITLE, SCREEN_PLAY, SCREEN_MAP, SCREEN_VICTORY } from './render.js';
import { audio } from './audio.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');

export class Game {
  constructor() {
    this.world = new World();
    this.player = new Player(this.world);
    this.vehicles = makeVehicles([{ id: 'car', x: 2620, y: 1900 }, { id: 'boat', x: 3480, y: 2560 }]);
    this.quests = new QuestLog();
    this.input = new Input();
    this.renderer = new Renderer(canvas);
    this.camera = { x: 0, y: 0 };
    this.screen = SCREEN_TITLE;
    this.clock = 0;
    this.stepCount = 0;
    this.prompt = '';
    this.promptAction = null;
    this.walkBlip = 0;
    // Weather: cycles clear -> cloudy -> rain -> clear; drawn as tint + rain streaks.
    this.weather = 'clear';
    this.weatherTimer = WEATHER_INTERVAL;
    this.rainDrops = [];
    this.centerCamera();
    this.renderer.resize();
    window.addEventListener('resize', () => this.renderer.resize());
    window.addEventListener('keydown', () => audio.unlock(), { once: true });
  }

  centerCamera() {
    this.camera.x = Math.min(Math.max(0, this.player.x - FIELD.width / 2), Math.max(0, 4000 - FIELD.width));
    this.camera.y = Math.min(Math.max(0, this.player.y - FIELD.height / 2), Math.max(0, 3000 - FIELD.height));
  }

  start() {
    this.last = performance.now();
    let acc = 0;
    const loop = (now) => {
      acc += Math.min(0.25, (now - this.last) / 1000);
      this.last = now;
      while (acc >= STEP) { this.step(STEP); acc -= STEP; }
      this.draw(0);
      this.input.endFrame();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /** One fixed simulation step. `autopilot` is a move vector injected by the shot stager. */
  step(dt, move = null, interact = false) {
    this.stepCount += 1;
    if (this.screen === SCREEN_TITLE) {
      if (move === null && (this.input.tapped('enter', ' ') || interact)) this.screen = SCREEN_PLAY;
      return;
    }
    this.clock += dt;
    this.quests.update(dt);
    // Weather cycle: clear -> cloudy -> rain -> clear.
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      const order = ['clear', 'cloudy', 'rain'];
      this.weather = order[(order.indexOf(this.weather) + 1) % 3];
      this.weatherTimer = WEATHER_INTERVAL;
      if (this.weather === 'rain') this.rainDrops = [];
    }
    // NPCs wander: slow drift around home, never into water, never far from home.
    for (const n of NPCS) {
      if (n.wt === undefined) { n.wt = 0; n.hx = n.x; n.hy = n.y; n.vx = 0; n.vy = 0; }
      n.wt -= dt;
      if (n.wt <= 0) {
        n.wt = 1.5 + (Math.sin(n.x * 0.13) + 1) * 1.5;
        const ang = Math.sin(n.x * 7.1 + n.y * 3.3 + this.clock * 0.35) * Math.PI;
        n.vx = Math.cos(ang) * 24;
        n.vy = Math.sin(ang) * 24;
        if (Math.hypot(n.x + n.vx - n.hx, n.y + n.vy - n.hy) > 90) { n.vx *= -1; n.vy *= -1; }
      }
      const nx2 = n.x + n.vx * dt, ny2 = n.y + n.vy * dt;
      if (this.world.biomeAt(nx2, ny2) !== 'water') { n.x = nx2; n.y = ny2; }
      else { n.vx *= -1; n.vy *= -1; }
    }

    if (move === null && this.input.tapped('m')) {
      this.screen = this.screen === SCREEN_MAP ? SCREEN_PLAY : SCREEN_MAP;
    }
    if (this.screen === SCREEN_MAP) {
      if (move === null && this.input.tapped('escape')) this.screen = SCREEN_PLAY;
      return;
    }

    const p = this.player;
    const ax = move ? move[0] : this.input.axisX();
    const ay = move ? move[1] : this.input.axisY();
    const before = { x: p.x, y: p.y };
    p.update(dt, ax, ay);
    if (p.mode === 'foot' && (Math.abs(p.x - before.x) + Math.abs(p.y - before.y)) > 0.5) {
      this.walkBlip -= dt;
      if (this.walkBlip <= 0) { audio.step(); this.walkBlip = 0.32; }
    }
    this.centerCamera();

    if (this.screen === SCREEN_VICTORY) {
      if (move === null && (this.input.tapped('enter') || interact)) this.screen = SCREEN_PLAY;
      return;
    }

    // Interaction target: nearest of NPC / vehicle / landmark within range.
    this.prompt = '';
    this.promptAction = null;
    const wantE = move ? interact : this.input.tapped('e');
    const near = this.nearestInteractable();
    if (near) {
      if (near.kind === 'npc') {
        this.prompt = `E — talk to ${near.o.id === 'elder' ? 'Elder Origami' : near.o.name || ''}`.trim();
        if (wantE) {
          audio.interact();
          this.quests.talkTo(near.o.id);
          statusLine.textContent = `Talked to ${near.o.name}`;
        }
      } else if (near.kind === 'vehicle') {
        this.prompt = `E — board the paper ${near.o.id}`;
        if (wantE) {
          audio.interact();
          p.enterVehicle(near.o);
          near.o.riding = true;
          statusLine.textContent = `Boarded the paper ${near.o.id}`;
        }
      } else if (near.kind === 'landmark') {
        this.prompt = `E — ${near.o.name}`;
        if (wantE) this.activateLandmark(near.o);
      }
    }
    if (p.mode !== 'foot') {
      this.prompt = 'E — hop out';
      if (wantE) {
        if (p.exitVehicle()) audio.interact();
      }
    }
    // Landmark visits complete quests by proximity, no key needed.
    for (const lm of LANDMARKS) {
      if (Math.hypot(p.x - lm.x, p.y - lm.y) < LANDMARK_RANGE) this.quests.noteVisit(lm.id, this.world, p, dt);
    }
    if (this.quests.allDone && this.screen === SCREEN_PLAY) this.screen = SCREEN_VICTORY;
  }

  activateLandmark(lm) {
    audio.interact();
    const q = this.quests.current();
    if (q && q.id === 'q2' && lm.id === 'ruins') {
      if (this.quests.collectShard()) audio.pickup();
      else this.quests.say('The ruins give up no more shards — you have all three.');
      return;
    }
    if (q && q.landmark === lm.id && !q.need) {
      // Proximity already completes it; E just confirms.
      this.quests.say(`${lm.name} — ${q.reward}`);
    }
  }

  nearestInteractable() {
    const p = this.player;
    let best = null, bestD = INTERACT_RANGE;
    if (p.mode !== 'foot') return null; // busy driving
    for (const n of NPCS) {
      const d = Math.hypot(p.x - n.x, p.y - n.y);
      if (d < bestD) { best = { kind: 'npc', o: n }; bestD = d; }
    }
    for (const v of this.vehicles) {
      if (v.riding) continue;
      const d = Math.hypot(p.x - v.x, p.y - v.y);
      if (d < bestD) { best = { kind: 'vehicle', o: v }; bestD = d; }
    }
    for (const lm of LANDMARKS) {
      const d = Math.hypot(p.x - lm.x, p.y - lm.y);
      if (d < Math.max(bestD, LANDMARK_RANGE) && d < 120) { best = { kind: 'landmark', o: lm }; bestD = d; }
    }
    return best;
  }

  draw(dt) {
    const r = this.renderer;
    if (this.screen === SCREEN_TITLE) { r.drawTitle(this); return; }
    if (this.screen === SCREEN_VICTORY) { r.drawVictory(this); return; }
    r.beginFrame(this, dt);
    r.drawWorld(this);
    if (this.screen === SCREEN_MAP) r.drawMap(this);
    else r.drawHUD(this);
    r.endFrame();
  }
}

const game = new Game();
game.start();

// Exposed for the Playwright driver and the ?shot= stager.
window.__game = game;
