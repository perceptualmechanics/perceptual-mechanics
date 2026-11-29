// The builder with the books' own species (A Player's Companion): the
// elemental-blood and the divine-blood. Each one asks for a choice (a lineage,
// a strand), explains itself before you choose, and puts the right traits on
// the sheet afterwards. Checked at a phone's width and a laptop's.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { speciesOptions } from '../../src/euphonia/euphonia.character.js';
import { open, axe, PHONE, DESKTOP } from './page.js';
import { book, rules, link } from './rules.js';

// The species the books add are the ones that come with a choice to make.
const bookSpecies = book.species.filter(s => s.choice);
// A plain build to hang each species on: only the species part varies.
const someone = (species, option) => ({ species, option, size: 'Medium', background: 'Soldier', classes: [{ class: 'Fighter', level: 1 }] });

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the books\' species on a %s', (_, size) => {
  // One case per book species, each with the option this test picks for it.
  // `offered` is what the engine offers, `traits` what it gives once chosen,
  // and `forms` the options the species' own text gives a form to (the Old
  // Shape's "Earth: …", "Air: …"), of which only the chosen one belongs on the sheet.
  const cases = bookSpecies.map(sp => {
    const offered = speciesOptions(sp), option = offered.names.at(-1); // the last option: Fire; the Touch
    // Every name anywhere in the species' data (traits, their nested items …).
    const names = JSON.stringify(sp).match(/"name":"[^"]*"/g).map(m => m.slice(8, -1));
    const forms = offered.names.filter(n => names.some(x => x.startsWith(`${n}: `)));
    return { sp, offered, option, forms, traits: rules(someone(sp.name, option)).speciesTraits.map(t => t.name) };
  });

  // describe.each runs the block once per case; $sp.name and $option in the
  // title are filled in from the case, so a failure names the species.
  describe.each(cases)('$sp.name, choosing $option', ({ sp, offered, option, forms, traits }) => {
    let page, errors, close;
    beforeAll(async () => {
      ({ page, errors, close } = await open(link(someone(sp.name, option)), size));
      await page.waitForSelector('[aria-labelledby=sheet-traits] summary');
    });
    afterAll(() => close());

    test('the species dropdown offers every book species', async () => {
      const offeredOnPage = await page.$$eval('select[name=species] option', os => os.map(o => o.value));
      for (const s of bookSpecies) expect(offeredOnPage).toContain(s.name);
    });

    test('its choice is a dropdown with the book\'s name and every option, the chosen one selected', async () => {
      const got = await page.evaluate(opt => {
        const s = [...document.querySelectorAll('select')].find(x => [...x.options].some(o => o.value === opt));
        return s && { label: s.closest('label')?.querySelector('span')?.textContent, options: [...s.options].map(o => o.value).filter(Boolean), value: s.value };
      }, option);
      expect(got).toEqual({ label: offered.label, options: offered.names, value: option });
    });

    test('the sheet lists exactly the traits the rules give', async () => {
      const onSheet = await page.$$eval('[aria-labelledby=sheet-traits] summary', ss => ss.map(s => s.textContent));
      expect(onSheet).toEqual(traits);
    });

    // Only where the species has forms (the elemental-blood); test.runIf leaves
    // the test out otherwise, rather than letting it pass with nothing to check.
    test.runIf(forms.length)('the sheet gives the chosen option\'s form and no other\'s', async () => {
      const sheet = await page.$eval('[aria-labelledby=sheet-traits]', el => el.textContent);
      for (const f of forms) {
        if (f === option) expect(sheet).toContain(`${f}: `);
        else expect(sheet).not.toContain(`${f}: `);
      }
    });

    test('before choosing, it says where it comes from', async () => {
      const about = await page.evaluate(name => [...document.querySelectorAll('.b-about')].find(d => d.textContent.includes(`${name}:`))?.textContent ?? '', sp.name);
      expect(about).toContain(`From ${sp.where}.`); // e.g. "From A Player's Companion, Species."
    });

    test('axe finds no problems with the species notes and traits open', async () => {
      await page.evaluate(() => document.querySelectorAll('.b-about details, [aria-labelledby=sheet-traits] details').forEach(d => { d.open = true; }));
      expect(await axe(page, 'body')).toEqual([]);
    });

    test('no script errors', () => expect(errors).toEqual([]));
  });
});
