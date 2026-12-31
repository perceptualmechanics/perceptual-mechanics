// The tables of every character sheet as it opens over the page
// (src/euphonia/euphonia.sheet.js): what stands in one column is clear of what
// stands in the next, a number is under its own heading, and nothing runs off
// the sheet, on a phone too, in every theme's face.
import { describe, test, expect } from 'vitest';
import { open, PHONE, DESKTOP } from './page.js';
import { THEMES, THEME_KEY } from '../../src/euphonia/euphonia.themes.js';
import { projectFiles } from '../../scripts/project-files.mjs';

const SHEETS = projectFiles(new URL('../../', import.meta.url), 'public/euphonia/sheets/').filter(f => f.endsWith('.html') && f !== 'index.html');
// The least room between two columns' words, in CSS pixels: about a space.
const GAP = 4;

// Run in the page: opens a sheet by a link like any other, and says what is
// wrong with its tables, and how many numbers it found under a heading.
async function read(file, gap) {
  const link = Object.assign(document.createElement('a'), { className: 'sheet-link', href: `/euphonia/sheets/${file}` });
  document.body.append(link);
  link.click();
  const dialog = document.querySelector('dialog.sheet-dialog');
  for (let n = 0; !dialog.querySelector('h2#sheet-dialog-title'); n++) {
    if (n > 500) throw new Error(`${file} never opened`);
    await new Promise(done => setTimeout(done, 10));
  }
  await document.fonts.ready;
  // Where a cell's words are, and not the cell's own box; a number that rolls
  // is the box it is drawn in.
  const words = cell => {
    const r = document.createRange(), texts = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT), boxes = [];
    while (texts.nextNode()) { r.selectNodeContents(texts.currentNode); boxes.push(...(texts.currentNode.parentElement.closest('.roll') ?? r).getClientRects()); }
    return { left: Math.min(...boxes.map(b => b.left)), right: Math.max(...boxes.map(b => b.right)) };
  };
  const wrong = [], sheet = dialog.querySelector('.sheet-person');
  let headed = 0;
  for (const table of dialog.querySelectorAll('table')) {
    const heads = [...table.querySelectorAll('th')];
    for (const row of table.rows) {
      const cells = [...row.cells];
      cells.forEach((cell, i) => {
        const next = cells[i + 1];
        if (next && next.textContent.trim() && words(next).left - words(cell).right < gap) wrong.push(`"${cell.textContent}" runs into "${next.textContent}"`);
        if (!heads.length || !cell.matches('td.n')) return;
        headed++;
        if (Math.abs(words(cell).left - words(heads[i]).left) > 1) wrong.push(`"${cell.textContent}" isn't under "${heads[i].textContent}"`);
      });
    }
  }
  if (sheet.scrollWidth > sheet.clientWidth) wrong.push(`it runs ${sheet.scrollWidth - sheet.clientWidth} px off the sheet`);
  dialog.close();
  link.remove();
  return { wrong, headed };
}

describe.each([['phone', PHONE], ['desktop', DESKTOP]])('the sheets over the page on a %s', (_, size) => {
  test.each(THEMES.map(t => t.id))('in %s, every table\'s columns stand clear, each number under its heading', async theme => {
    const { page, close } = await open('/euphonia/#books', size, { storage: { [THEME_KEY]: theme } }), wrong = {};
    let headed = 0;
    try {
      for (const file of SHEETS) {
        const seen = await page.evaluate(read, file, GAP);
        headed += seen.headed;
        if (seen.wrong.length) wrong[file] = seen.wrong;
      }
    } finally { await close(); }
    expect(wrong).toEqual({});
    expect(headed).toBeGreaterThan(0);
  });
});
