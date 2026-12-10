// Opt-in daily reminder (local notifications). DESIGN-v3 §8.2. Owner: WP5. SKELETON STUB.
export const NOTIF_IDS = [1001, 1002, 1003, 1004, 1005, 1006, 1007];
let env = null;
// → up to 7 fire times (Date) at hour:minute, skipping today when the workout is done or the time has passed
export function plan(now, { hour, minute }, workoutDoneToday) { return []; }
// cancel NOTIF_IDS and schedule plan() when data.v3.remind.on. Resolves when done.
export async function sync() {}
// Called at start-up; subscribes to wdone-shown for the #wd-remind offer.
export function init(e) { env = e; }
export const _env = () => env;
