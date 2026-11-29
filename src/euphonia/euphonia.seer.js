// Whether a Revelator is in view: the character the reader last built, or the
// person last drawn in the Reading, whichever they came from last. The map
// shows the Plenum behind the globe while one is (euphonia.plenum.ambient.js).
// Kept on this device so a return to the map remembers; storage can refuse
// (a private window), and then it lasts as long as the page.
const KEY = 'pm-euphonia-seer';
export const REVELATOR = 'Revelator';
let held = null;

// `from` names the source, 'builder' or 'reading'; `build` is the character
// the reader came from (a builder state), or null. A Revelator's road is its
// pathway, the subclass of its Revelator class, and the plane its first
// voyage walked (Soul's Journey) is its own choice: only the Revelator's keys
// are read, so a class the character left behind can't speak for it.
export function saw(from, build) {
  const r = build?.classes?.find(c => c.class === REVELATOR);
  const walked = r ? Object.entries(build.walked ?? {}).find(([key]) => key.startsWith(`${REVELATOR} `))?.[1] ?? null : null;
  held = { from, revelator: Boolean(r), road: r?.subclass || null, walked };
  try { localStorage.setItem(KEY, JSON.stringify(held)); } catch { /* as above */ }
  document.dispatchEvent(new CustomEvent('euphonia:seer', { detail: held }));
}
export function lastSeen() {
  try { held ??= JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { /* as above */ }
  return held;
}
