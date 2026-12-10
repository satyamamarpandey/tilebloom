// Tiny Web Audio synth: no sound files to ship, works offline.
let ctx = null;
let enabled = true;
export function setSound(on) { enabled = on; }

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, start, dur, type = 'sine', gain = 0.15) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + start;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  tap() { if (enabled) tone(880, 0, 0.06, 'triangle', 0.08); },
  match(combo = 0) {
    if (!enabled) return;
    const base = 523.25 * Math.pow(2, Math.min(combo, 7) / 12);
    tone(base, 0, 0.18, 'sine', 0.16);
    tone(base * 1.5, 0.07, 0.22, 'sine', 0.12);
  },
  wrong() { if (enabled) { tone(180, 0, 0.12, 'square', 0.05); tone(150, 0.06, 0.14, 'square', 0.05); } },
  hint() { if (enabled) tone(1046, 0, 0.12, 'sine', 0.1); },
  shuffle() { if (enabled) [0, 1, 2, 3].forEach((i) => tone(400 + i * 90, i * 0.04, 0.08, 'triangle', 0.06)); },
  win() { if (enabled) [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, i * 0.11, 0.35, 'sine', 0.14)); },
  // focus games
  good(combo = 0) { sfx.match(combo); },
  bad() { sfx.wrong(); },
  tick() { if (enabled) tone(1320, 0, 0.04, 'square', 0.04); },
  switch() { if (enabled) { tone(660, 0, 0.07, 'triangle', 0.08); tone(990, 0.05, 0.08, 'triangle', 0.08); } },
  star(i = 1) { if (enabled) tone(784 * Math.pow(2, (i - 1) * 4 / 12), 0, 0.22, 'sine', 0.13); },
  levelUp() { if (enabled) [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.08, 0.28, 'triangle', 0.1)); },
  fail() { if (enabled) { tone(392, 0, 0.3, 'sine', 0.1); tone(294, 0.18, 0.4, 'sine', 0.1); } },
  go() { if (enabled) tone(988, 0, 0.12, 'sine', 0.1); },
  // v3 (DESIGN-v3 §1.6)
  tabTick() { if (enabled) tone(1560, 0, 0.03, 'triangle', 0.035); },
  count(i = 0) { if (enabled) tone(1200 + 40 * Math.min(i, 8), 0, 0.025, 'triangle', 0.025); },
  fill() {
    const c = enabled && ac();
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(330, t);
    o.frequency.exponentialRampToValueAtTime(880, t + 0.6);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + 0.65);
  },
  stage() { if (enabled) [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.1, 0.3, 'triangle', 0.11)); },
  campaign() { if (enabled) [392, 523, 659, 784, 659, 784, 1046, 1318].forEach((f, i) => tone(f, i * 0.12, i === 7 ? 0.7 : 0.3, 'triangle', 0.11)); },
  badge() { if (enabled) { tone(1046, 0, 0.18, 'sine', 0.11); tone(1568, 0.1, 0.32, 'sine', 0.1); } },
  quest() { if (enabled) { tone(1318, 0, 0.5, 'sine', 0.09); tone(2637, 0, 0.25, 'sine', 0.025); } },
};

// Haptics: the native Capacitor plugin on phones, vibrate() on the web.
let haptics = true;
export function setHaptics(on) { haptics = on; }
let native = null;
try {
  const C = window.Capacitor;
  if (C && C.isNativePlatform && C.isNativePlatform() && C.registerPlugin) native = C.registerPlugin('Haptics');
} catch { native = null; }
export function buzz(kind = 'light') {
  if (!haptics) return;
  try {
    if (native) {
      if (kind === 'error') native.notification({ type: 'ERROR' });
      else if (kind === 'success') native.notification({ type: 'SUCCESS' });
      else native.impact({ style: kind === 'medium' ? 'MEDIUM' : 'LIGHT' });
    } else if (navigator.vibrate) {
      navigator.vibrate(kind === 'error' ? [30, 40, 30] : kind === 'success' ? [20, 30, 60] : 12);
    }
  } catch { /* haptics are best-effort */ }
}
