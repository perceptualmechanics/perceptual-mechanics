// What a link to Euphonia shows where it's posted (Patreon and most sites read
// the page's Open Graph tags): the page's own title, address and description,
// and a picture that loads, at the size the tags give.
import { test, expect } from 'vitest';
import { open, DESKTOP } from './page.js';

test('the link preview names the page as its head does, and its picture loads at its stated size', async () => {
  const { page, errors, close } = await open('/euphonia/', DESKTOP);
  try {
    const got = await page.evaluate(async () => {
      const tag = k => document.querySelector(`meta[property="${k}"], meta[name="${k}"]`)?.content;
      // The picture's address is the live site's; here it's fetched from this
      // server at the same path.
      const at = new URL(new URL(tag('og:image')).pathname, location.origin);
      const res = await fetch(at), img = new Image();
      img.src = at;
      await img.decode();
      return {
        head: { title: document.title.split(' — ')[0], url: document.querySelector('link[rel=canonical]').href, description: tag('description') },
        og: { title: tag('og:title'), url: tag('og:url'), description: tag('og:description') },
        card: tag('twitter:card'), alt: tag('og:image:alt'),
        image: tag('og:image'), status: res.status, type: res.headers.get('content-type'),
        stated: [+tag('og:image:width'), +tag('og:image:height')], drawn: [img.naturalWidth, img.naturalHeight],
      };
    });
    expect(got.og).toEqual(got.head);
    expect(got.image).toBe('https://perceptualmechanics.com/euphonia/link-card.png');
    expect(got).toMatchObject({ card: 'summary_large_image', status: 200, type: 'image/png' });
    expect(got.alt.length).toBeGreaterThan(20);
    // The size sites expect for a large preview, 1.91 : 1.
    expect(got.drawn).toEqual(got.stated);
    expect(got.drawn).toEqual([1200, 630]);
    expect(errors).toEqual([]);
  } finally { await close(); }
});
