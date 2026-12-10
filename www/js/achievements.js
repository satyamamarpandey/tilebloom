// Achievements (37 badges). DESIGN-v3 §6.2. Owner: WP4. Pure module. SKELETON STUB.
// Entries: { id, name, desc, tier: 1|2|3, group, target, value: (data) => number }
export const ACHIEVEMENTS = [];
// → { value, target, done }
export function progressOf(data, id) { return { value: 0, target: 0, done: false }; }
// → ids that are done and not yet in data.v3.ach
export function evaluate(data) { return []; }
// → newly granted ids (writes data.v3.ach[id] = day)
export function grant(data, day) { return []; }
