// Whether a Revelator is in view: the character the reader last built, or the
// person last drawn in the Reading, whichever they came from last. The map
// shows the Plenum behind the globe while one is (euphonia.plenum.ambient.js).
// Kept on this device so a return to the map remembers; storage can refuse
// (a private window), and then it lasts as long as the page.
const KEY = 'pm-euphonia-seer';
export const REVELATOR = 'Revelator';
let held = null;

// `from` names the source, 'builder' or 'reading'.
export function saw(from, revelator) {
  held = { from, revelator: Boolean(revelator) };
  try { localStorage.setItem(KEY, JSON.stringify(held)); } catch { /* as above */ }
  document.dispatchEvent(new CustomEvent('euphonia:seer', { detail: held }));
}
export function lastSeen() {
  try { held ??= JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { /* as above */ }
  return held;
}
