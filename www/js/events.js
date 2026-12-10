// Tiny pub/sub so feature modules never edit each other's files. DESIGN-v3 §9.3.
// Owner: WP1. Events: session, workout, screen, results-shown, wdone-shown, mahjong-win-shown, xp.
const subs = new Map(); // name -> Set<fn>

export function on(name, fn) {
  if (!subs.has(name)) subs.set(name, new Set());
  subs.get(name).add(fn);
  return () => off(name, fn);
}
export function off(name, fn) {
  const s = subs.get(name);
  if (s) s.delete(fn);
}
export function emit(name, payload) {
  const s = subs.get(name);
  if (!s) return;
  for (const fn of [...s]) { try { fn(payload); } catch (e) { console.error(`[events] ${name}:`, e); } }
}
