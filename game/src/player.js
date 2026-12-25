// The player: an origami crane folded from paper, walking on foot or driving the boat/car.
// Movement speed comes from the terrain the mover stands on (TERRAIN_MULT); water blocks
// feet and car at the coast but the boat crosses it. Simple walk animation (leg waddle +
// bob) driven by distance travelled.

import { FOOT_SPEED, VEHICLE_SPEEDS, TERRAIN_MULT, WORLD } from './config.js';

export class Player {
  constructor(world) {
    this.world = world;
    this.x = 1450; this.y = 1950; // starts in Foldspire Village
    this.facing = 1;
    this.walkPhase = 0;
    this.mode = 'foot';           // 'foot' | 'car' | 'boat'
    this.vehicle = null;          // vehicle object while riding
    this.speedNow = 0;            // last applied speed, for the HUD speedometer
  }

  /** Terrain multiplier for the current mode at the player's position. */
  multAt(x, y) {
    const biome = this.world.biomeAt(x, y);
    return TERRAIN_MULT[this.mode][biome] ?? 0;
  }

  enterVehicle(vehicle) {
    this.vehicle = vehicle;
    this.mode = vehicle.id;
    this.x = vehicle.x; this.y = vehicle.y;
  }

  exitVehicle() {
    if (!this.vehicle) return;
    // Step out onto the nearest walkable spot; if in open sea, refuse (stay aboard).
    for (const [dx, dy] of [[0, -60], [0, 60], [-60, 0], [60, 0], [-40, -40], [40, 40]]) {
      if (this.multAt(this.x + dx, this.y + dy) > 0) {
        this.vehicle.x = this.x; this.vehicle.y = this.y;
        this.x += dx; this.y += dy;
        this.mode = 'foot';
        this.vehicle.riding = false;
        this.vehicle = null;
        return true;
      }
    }
    return false;
  }

  update(dt, axisX, axisY) {
    const base = this.mode === 'foot' ? FOOT_SPEED : VEHICLE_SPEEDS[this.mode];
    let vx = axisX, vy = axisY;
    const len = Math.hypot(vx, vy);
    if (len === 0) { this.speedNow = 0; return; }
    vx /= len; vy /= len;
    if (axisX !== 0) this.facing = axisX > 0 ? 1 : -1;

    // Move each axis separately so sliding along the shore works.
    const mult = this.multAt(this.x, this.y);
    const speed = base * (mult > 0 ? 1 : 0) * (0.6 + 0.4 * Math.min(1, Math.max(mult, 0)));
    let moved = 0;
    const tryMove = (dx, dy) => {
      const nx = Math.min(WORLD.width - 8, Math.max(8, this.x + dx));
      const ny = Math.min(WORLD.height - 8, Math.max(8, this.y + dy));
      if (this.mode === 'boat') {
        const b = this.world.biomeAt(nx, ny);
        if (b === 'water') { this.x = nx; this.y = ny; moved += Math.hypot(dx, dy); }
      } else if (this.multAt(nx, ny) > 0) {
        this.x = nx; this.y = ny; moved += Math.hypot(dx, dy);
      }
    };
    tryMove(vx * speed * dt, 0);
    tryMove(0, vy * speed * dt);
    this.speedNow = moved / Math.max(dt, 1e-6);
    this.walkPhase += this.speedNow * dt * 0.09;
    if (this.vehicle) { this.vehicle.x = this.x; this.vehicle.y = this.y; }
  }
}
