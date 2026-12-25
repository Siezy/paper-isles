// Audio: a tiny WebAudio synth, all generated (no files, no network). A short arpeggio
// theme on the title screen, walk blips, quest-complete chimes, and a soft wind loop. The
// context starts on the first user gesture (browsers require it); every call is safe when
// audio is unavailable.

let ctx = null;
let enabled = true;

function ac() {
  if (!enabled) return null;
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch { enabled = false; return null; }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function blip(freq, dur = 0.12, type = 'triangle', gain = 0.06, when = 0) {
  const a = ac(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(gain, a.currentTime + when);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + when + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + when); o.stop(a.currentTime + when + dur + 0.02);
}

export const audio = {
  unlock() { ac(); },
  theme() {
    // Title arpeggio: a gentle pentatonic fold.
    const notes = [523, 659, 784, 659, 880, 784, 659, 523];
    notes.forEach((f, i) => blip(f, 0.22, 'sine', 0.05, i * 0.18));
  },
  step() { blip(180 + Math.random() * 60, 0.05, 'triangle', 0.02); },
  interact() { blip(660, 0.1, 'square', 0.04); blip(880, 0.1, 'square', 0.03, 0.08); },
  questDone() {
    [523, 659, 784, 1047].forEach((f, i) => blip(f, 0.3, 'sine', 0.07, i * 0.12));
  },
  pickup() { blip(988, 0.15, 'sine', 0.06); blip(1319, 0.2, 'sine', 0.05, 0.1); },
  engine(on) { if (on) blip(120, 0.08, 'sawtooth', 0.03); },
};
