// The Reading's own memory, euphonia.reading.ui.js's to keep. The page holds
// both of its openings, the stranger's and the plain questions, and shows the
// one this reader last chose from the first paint.
export const KEPT = 'pm-euphonia-reading';
export function framed() {
  try { return JSON.parse(localStorage.getItem(KEPT) ?? '{}').framed !== false; } catch { return true; }
}
