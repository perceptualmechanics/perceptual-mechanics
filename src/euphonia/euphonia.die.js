// The dice as they are drawn: the tray's under a sheet (euphonia.roll.ui.js),
// the Reading's and the Rooftop's, which is in the page as it is built. Each is
// its solid seen from the front, on a field 100 wide and 108 tall: the outline,
// the side the light falls on, the side it doesn't, and the edges between.
const SHAPES = {
  4: { outline: '46,4 99,90 74,102 1,92', lit: '46,4 99,90 74,102', edges: 'M46 4L74 102' },
  6: { outline: '8,10 92,10 92,96 8,96', lit: '8,10 92,10 84,18 16,18', shaded: '8,96 92,96 84,88 16,88', edges: 'M16 18H84V88H16ZM8 10L16 18M92 10L84 18M92 96L84 88M8 96L16 88' },
  8: { outline: '50,2 95,54 50,106 5,54', lit: '50,2 95,54 50,54', shaded: '5,54 95,54 50,106', edges: 'M5 54H95' },
  10: { outline: '50,2 98,60 50,106 2,60', lit: '50,2 98,60 78,66', shaded: '2,60 22,66 50,82 78,66 98,60 50,106', edges: 'M50 2L78 66L50 82L22 66ZM2 60L22 66M98 60L78 66M50 106V82' },
  12: { outline: '50,3 98,40 80,100 20,100 2,40', lit: '50,3 98,40 78,47 50,25', shaded: '33,80 67,80 80,100 20,100', edges: 'M50 25L78 47L67 80H33L22 47ZM50 3V25M98 40L78 47M80 100L67 80M20 100L33 80M2 40L22 47' },
  20: { outline: '50,2 97,28 97,80 50,106 3,80 3,28', lit: '50,2 97,28 82,78 50,18', shaded: '18,78 82,78 97,80 50,106 3,80', edges: 'M50 18L82 78H18ZM50 2V18M3 28L18 78M97 28L82 78M50 106L18 78L3 80M50 106L82 78L97 80M50 18L3 28M50 18L97 28' },
};
export const SIDES = Object.keys(SHAPES).map(Number);

// A die, showing `face`. What it is painted with is its `fill` and its `color`
// (euphonia.css).
export function dieHtml(sides, face = '') {
  const { outline, lit, shaded, edges } = SHAPES[sides];
  return `<span class="die" data-sides="${sides}"><svg viewBox="0 0 100 108" aria-hidden="true" focusable="false"><polygon points="${outline}"/><polygon class="die-lit" points="${lit}"/>${shaded ? `<polygon class="die-shaded" points="${shaded}"/>` : ''}<path class="die-edges" d="M${outline.replaceAll(' ', 'L')}Z${edges}"/></svg><span class="die-face">${face}</span></span>`;
}

// A die turns over this many times, this far apart, before it lands.
export const TURNS = 9, TURN_MS = 55;
