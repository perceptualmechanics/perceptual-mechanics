// A finger on a phone: one that lands on the globe turns it every way, up
// and down too, and the page holds still; one that lands beside it scrolls
// the page past. Swipes go through Chrome's own touch pipeline, where the
// browser decides whether the page may hold a touch or must scroll with it.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { open, PHONE } from './page.js';

// Where everything lettered on the globe stands, the regions' names and the
// circles': they move whenever the globe turns.
const names = () => [...document.querySelector('.map-labels').children].map(e => `${e.hidden}${e.style.transform}`).join();

describe('a finger on the globe, on a phone', () => {
  let page, errors, close, cdp, onGlobe, below;
  beforeAll(async () => {
    ({ page, errors, close } = await open('/euphonia/?theme=letters', PHONE));
    await page.click('#tab-map');
    await page.waitForFunction(() => document.querySelector('.map-stage.is-drawn'));
    await page.evaluate(() => scrollTo(0, document.querySelector('.map-stage').getBoundingClientRect().top + scrollY));
    // A point on the globe itself, not on a name: down from the globe's
    // centre to the first the globe's canvas takes. And one on the page
    // under the stage.
    ({ onGlobe, below } = await page.evaluate(() => {
      const disc = document.querySelector('.map-disc'), canvas = disc.querySelector('canvas:not([class])'), r = disc.getBoundingClientRect();
      const x = r.left + parseFloat(disc.style.getPropertyValue('--globe-x'));
      let y = r.top + parseFloat(disc.style.getPropertyValue('--globe-y'));
      while (document.elementFromPoint(x, y) !== canvas) y += 4;
      return { onGlobe: { x, y }, below: { x, y: r.bottom + 40 } };
    }));
    cdp = await page.createCDPSession();
  });
  afterAll(() => close());

  // A swipe the page doesn't hold is scrolled by the compositor, and the page
  // learns its new scroll only at its next frame; on a slow machine that is
  // well after the swipe ends. Two frames on, it has.
  const settled = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  const swipe = async ({ x, y }, dx, dy) => {
    const before = await page.evaluate(() => scrollY), turned = await page.evaluate(names);
    await cdp.send('Input.synthesizeScrollGesture', { x, y, xDistance: dx, yDistance: dy, gestureSourceType: 'touch', speed: 800, preventFling: true });
    await settled();
    return { scrolled: await page.evaluate(() => scrollY) - before, turned: await page.evaluate(names) !== turned };
  };

  test.each([['up', 0, -120], ['down', 0, 120], ['steeply aslant', -60, -120], ['sideways', -120, 0]])('%s turns the globe and leaves the page where it is', async (_, dx, dy) => {
    expect(await swipe(onGlobe, dx, dy)).toEqual({ scrolled: 0, turned: true });
  });
  test('up, beside the globe, scrolls the page', async () => {
    expect((await swipe(below, 0, -120)).scrolled).toBeGreaterThan(60);
  });
  test('no script errors', () => expect(errors).toEqual([]));
});
