// Where the bare /euphonia/ opens. A first visit, or a browser that can't
// remember one, gets the rooftop; a return goes back where the visitor was.
// Any other address names what it wants and is left alone.
export const LAST = 'pm-euphonia-last';
const ROOFTOP = '#rooftop', READING = '#reading', TONIGHT = '#reading-tonight', GLOBE = '#globe';

export function landing({ hash, search, last }) {
  if (hash || search) return null;
  // The rooftop starts again from the beginning. A reading under way resumes
  // from its first screen, which offers the way back in; one that reached its
  // character opens on that character.
  if (last === null || last.startsWith(ROOFTOP)) return ROOFTOP;
  if (last.startsWith(READING) && last !== TONIGHT) return READING;
  // The globe was kept as no address until it had one of its own.
  return last || GLOBE;
}

// The Reading's own memory, euphonia.reading.ui.js's to keep. The page holds
// both of its openings, the stranger's and the plain questions, and shows the
// one this reader last chose from the first paint.
export const KEPT = 'pm-euphonia-reading';
export function framed() {
  try { return JSON.parse(localStorage.getItem(KEPT) ?? '{}').framed !== false; } catch { return true; }
}
