// Trophies screen (#trophy-grid) and the tab dot. DESIGN-v3 §3.9. Owner: WP4. SKELETON STUB.
let env = null;
export function init(e) { env = e; }
// Renders #trophy-grid. Called by app.show('trophies').
export function render() {}
// → true when an earned badge has not been seen yet (Trophies tab dot)
export function hasNew(data) { return false; }
export const _env = () => env;
