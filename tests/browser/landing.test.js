// The landing's previews start before they're seen: a tile within a screen
// below the fold is drawn without scrolling, so it is already moving when the
// reader arrives; one further down waits, so a phone pays for nothing it
// hasn't come near. The tiles scroll inside #landing, which a look-ahead
// measured from the window doesn't reach (7.10.0, live: quiz and medium sat
// empty on a desktop until scrolled to).
import { describe, test, expect } from 'vitest';
import { open, PHONE, DESKTOP } from './page.js';

// Each scene tile's place and whether its preview has been made, sorted into
// above the fold, within a screen below it, and further.
const TILES = `window.tiles = () => {
  const landing = document.getElementById('landing'), screen = landing.clientHeight;
  return [...document.querySelectorAll('.preview-wrapper[data-scene] .preview-container')].map(c => {
    const top = c.getBoundingClientRect().top - landing.getBoundingClientRect().top;
    return { id: c.id, made: c.children.length > 0, where: top < screen ? 'seen' : top < 2 * screen ? 'near' : 'far' };
  });
}`;

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the landing on a %s', (_, size) => {
  test('previews a screen below the fold start unscrolled; further ones wait', async () => {
    const { page, errors, close } = await open('/', size);
    try {
      await page.evaluate(TILES);
      const tiles = await page.evaluate(() => window.tiles());
      // Without a tile below the fold this would check nothing.
      expect(tiles.some(t => t.where === 'near')).toBe(true);
      await page.waitForFunction(() => window.tiles().every(t => t.where === 'far' || t.made), { timeout: 30_000 });
      expect((await page.evaluate(() => window.tiles())).filter(t => t.where === 'far' && t.made)).toEqual([]);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  // Safari allows a page 16 WebGL contexts and goes on counting released ones
  // until they are collected; with a context per preview, a few scene visits
  // filled it and tiles came back blank (7.14.6). Apollo's preview draws in
  // raw WebGL2 and keeps its own, inside its tile.
  test('its three.js previews share one WebGL context', async () => {
    const { page, errors, close } = await open('/', size, {
      before: () => {
        window.contexts = [];
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
          const made = getContext.call(this, type, ...rest);
          if (made && type.startsWith('webgl') && !window.contexts.includes(this)) window.contexts.push(this);
          return made;
        };
        // The tiles that draw from an off-page WebGL canvas: the shared one's.
        window.sharers = new Set();
        const drawImage = CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.drawImage = function (source, ...rest) {
          if (window.contexts.includes(source) && !source.isConnected) window.sharers.add(this.canvas);
          return drawImage.call(this, source, ...rest);
        };
      },
    });
    try {
      await page.evaluate(TILES);
      await page.waitForFunction(() => window.tiles().every(t => t.where === 'far' || t.made), { timeout: 30_000 });
      const got = await page.evaluate(() => ({
        sharers: window.sharers.size,
        contexts: window.contexts.filter(c => !c.closest('#preview-apollo')).length,
      }));
      // At least two tiles drawing, or sharing would go unchecked.
      expect(got.sharers).toBeGreaterThanOrEqual(2);
      expect(got.contexts).toBe(1);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});
