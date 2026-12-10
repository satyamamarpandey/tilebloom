// Journey screen and the shared path renderer for #gmap and #levels. DESIGN-v3 §3.2, §3.3.
// Owner: WP3. SKELETON STUB: the render functions return false so app.js keeps its v2 renderers.
let env = null; // { data, save, show, openIntro, startHunt, playMahjongLevel, events }

export function init(e) { env = e; }
// Fills #journey-list (with #journey-total and #jc-<id> cards). Returns true when it rendered.
export function renderJourney() { return false; }
// Renders the path map for a focus game into #gmap-list. Returns true when it rendered.
export function renderGmap(id) { return false; }
// Renders the Mahjong path map into #levels-list. env: { data, play(level) }. Returns true when it rendered.
export function renderMahjongMap(mapEnv) { return false; }
export const _env = () => env;
