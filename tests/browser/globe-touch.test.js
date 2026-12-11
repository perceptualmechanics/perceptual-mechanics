// A finger on a phone: one that lands on the globe turns it every way, up
// and down too, and the page holds still; one that lands beside it scrolls
// the page past. Swipes are touch events sent to Chrome's input pipeline,
// where the browser decides whether the page may hold a touch or must scroll
// with it. (Chrome's synthesized scroll gesture would do as well on a Mac, but
// on CI's Linux it never scrolls the page, held or not.)
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { open, PHONE } from './page.js';

// Where everything lettered on the globe stands, the regions' names and the
// circles': they move whenever the globe turns.
const names = () => [...document.querySelector('.map-labels').children].map(e => `${e.hidden}${e.style.transform}`).join();

// The stage scrolled to the top of the screen, as a reader brings it there.
const toStage = () => scrollTo(0, document.querySelector('.map-stage').getBoundingClientRect().top + scrollY);
// Until the page is still for five frames: a swipe it didn't hold flings on
// after the finger lifts.
const still = () => new Promise(done => {
  let y = NaN, same = 0;
  const look = () => {
    same = scrollY === y ? same + 1 : 0;
    y = scrollY;
    if (same >= 5) done(); else requestAnimationFrame(look);
  };
  look();
});

describe('a finger on the globe, on a phone', () => {
  let page, errors, close, onGlobe, below;
  beforeAll(async () => {
    ({ page, errors, close } = await open('/euphonia/?theme=letters', PHONE));
    await page.click('#tab-map');
    await page.waitForFunction(() => document.querySelector('.map-stage.is-drawn'));
    await page.evaluate(toStage);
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
  });
  afterAll(() => close());

  // From the stage at the top, still: a finger down, eight steps along
  // (dx, dy), and up; then two frames, by which the globe has lettered its
  // names afresh and the page has its scroll.
  const STEPS = 8;
  const settled = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  const swipe = async ({ x, y }, dx, dy) => {
    await page.evaluate(still);
    await page.evaluate(toStage);
    await settled();
    const before = await page.evaluate(() => scrollY), turned = await page.evaluate(names);
    await page.touchscreen.touchStart(x, y);
    for (let i = 1; i <= STEPS; i++) await page.touchscreen.touchMove(x + dx * i / STEPS, y + dy * i / STEPS);
    await page.touchscreen.touchEnd();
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
