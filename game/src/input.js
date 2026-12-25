// Input: keyboard (WASD/arrows to move, E to interact, M for the map, Enter to start) plus
// mouse for the map. Exposed as a simple pressed-keys set the world reads each step.

export class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set(); // keys pressed since the last read
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!this.keys.has(k)) this.pressed.add(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
  }

  down(...names) { return names.some((n) => this.keys.has(n)); }

  axisX() { return (this.down('d', 'arrowright') ? 1 : 0) - (this.down('a', 'arrowleft') ? 1 : 0); }
  axisY() { return (this.down('s', 'arrowdown') ? 1 : 0) - (this.down('w', 'arrowup') ? 1 : 0); }

  /** True once for each key in `names` since the last consume. */
  tapped(...names) {
    const hit = names.some((n) => this.pressed.has(n));
    if (hit) for (const n of names) this.pressed.delete(n);
    return hit;
  }

  endFrame() { this.pressed.clear(); }
}
