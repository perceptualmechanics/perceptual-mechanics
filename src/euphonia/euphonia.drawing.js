// The engraved pictures: the rooftop's and the Reading's. Each is a file of its
// own, a quarter to half a megabyte, fetched when it is wanted and put in the
// page itself, since the theme's colours (--pic-*) don't reach inside an <img>.
const FILES = import.meta.glob(['./euphonia.rooftop.svg', './reading/*.svg'], { query: '?url', import: 'default', eager: true });

// The drawings asked for so far, so one fetched ahead isn't fetched again.
const asked = new Map();
// `file` is named from this folder. Resolves to the drawing, or to '' if it
// doesn't come, and then it may be asked for again.
export function fetchDrawing(file) {
  if (!asked.has(file)) {
    const drawing = fetch(FILES[`./${file}`]).then(r => (r.ok ? r.text() : ''), () => '');
    asked.set(file, drawing);
    drawing.then(svg => { if (!svg) asked.delete(file); });
  }
  return asked.get(file);
}

// Fills `frame`, which keeps the picture's space until it comes and gives it
// back if it never does.
export async function showDrawing(frame, file) {
  frame.hidden = false;
  const svg = await fetchDrawing(file);
  if (svg && !frame.firstChild) frame.innerHTML = svg;
  frame.hidden = !svg;
}
