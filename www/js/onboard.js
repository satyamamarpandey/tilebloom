// First-run onboarding overlay (#onboard) and the welcome tour. DESIGN-v3 §7. Owner: WP5. SKELETON STUB.
let env = null;
// Called at start-up after the hub is shown; shows #onboard when shouldShow(data). Stub: never shows.
export function init(e) { env = e; }
// → true only for a fresh save (§7.1)
export function shouldShow(data) { return false; }
// Opens the overlay. opts.tour: from Settings → "Replay the welcome tour" (#ob-start reads "Done").
export function open(opts = {}) {}
export function close() {}
export const _env = () => env;
