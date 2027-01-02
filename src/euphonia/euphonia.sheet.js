// A person's character sheet, opened over the page in the site's own dress.
// The sheets are the book's (public/euphonia/sheets, held script-free,
// self-contained and in the shape read here by verify-euphonia), each a page
// of its own with the class sheet engine's styles, the people's and the
// modules' pregenerated characters alike. Here a sheet's content is read from
// that page and set in the builder's sheet, the generator's styles left behind: its classes
// (stat, abil, feat …) are styled by euphonia.css from the site's themes.
// Without script, the link opens the page itself.
import { an } from './euphonia.dom.js';
import { bonusCell, damageCell } from './euphonia.roll.js';
import { rollable, rollTray, wholeRow } from './euphonia.roll.ui.js';

const dialog = document.createElement('dialog');
dialog.className = 'sheet-dialog';
dialog.setAttribute('aria-labelledby', 'sheet-dialog-title');
dialog.innerHTML = `<article class="sheet sheet-person">
<p class="sheet-dialog-bar"><button type="button" class="b-button sheet-dialog-close">Close</button></p>
<div class="sheet-dialog-body" aria-live="polite"></div>
</article>`;
const body = dialog.querySelector('.sheet-dialog-body');
const dice = rollTray();
const article = dialog.querySelector('.sheet-person');
article.append(dice.el);
dialog.querySelector('.sheet-dialog-close').addEventListener('click', () => dialog.close());
// A click on the backdrop, outside the sheet, closes it as Escape does.
dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
let opener = null;
dialog.addEventListener('close', () => { opener?.focus(); opener = null; });

const pages = new Map();
// The sheet's own content, as the site shows it: its header, vignette,
// scores and sections, without the way back to the gallery (the dialog
// closes instead), the generator's inline styles, or anything that could
// run. Its headings step down a level, under the page's.
async function sheetOf(href) {
  if (!pages.has(href)) {
    pages.set(href, fetch(href).then(r => {
      if (!r.ok) throw new Error(r.status);
      return r.text();
    }).catch(err => { pages.delete(href); throw err; }));
  }
  // The generator's styles go before parsing as well as after: a parsed
  // document keeps this page's Content-Security-Policy, which reports the
  // <style> and each style attribute it meets (in the console)
  // though none would ever be applied. The sheets are the export's own pages,
  // held to plain markup by verify-euphonia, so their style markup is regular.
  const html = (await pages.get(href)).replace(/<style\b[\s\S]*?<\/style>/gi, '').replace(/\sstyle=(?:"[^"]*"|'[^']*')/gi, '');
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const wrap = doc.querySelector('main.wrap');
  if (!wrap) throw new Error('not a sheet');
  wrap.querySelectorAll('nav.back, script, style, link').forEach(n => n.remove());
  for (const el of wrap.querySelectorAll('*')) {
    for (const a of [...el.attributes]) if (a.name === 'style' || a.name.startsWith('on')) el.removeAttribute(a.name);
  }
  for (const h of wrap.querySelectorAll('h2')) h.replaceWith(Object.assign(document.createElement('h3'), { innerHTML: h.innerHTML }));
  const title = wrap.querySelector('h1');
  if (title) title.replaceWith(Object.assign(document.createElement('h2'), { id: 'sheet-dialog-title', innerHTML: title.innerHTML }));
  return [...wrap.childNodes].map(n => document.importNode(n, true));
}

// The sheet's numbers, made to roll where they are plainly numbers: the
// abilities' modifiers and saves, Initiative, the skills, a "Weapon attack"
// box (to hit alone: it gives no damage), and an attack's Hit and Damage cells (euphonia.roll.js says which cells those are). Everything
// else stays as the book wrote it.
const NUMBER = /[+−]\d+/;
// The first number in a piece of text, put in a button of its own.
function press(text, label, name) {
  const at = text?.data.match(NUMBER);
  if (!at) return;
  const number = text.splitText(at.index);
  number.splitText(at[0].length);
  number.replaceWith(rollable(at[0], `Roll ${name}, ${at[0]}`, dice.check(label, bonusCell(at[0]))));
}
const ABILITY = { Str: 'Strength', Dex: 'Dexterity', Con: 'Constitution', Int: 'Intelligence', Wis: 'Wisdom', Cha: 'Charisma' };
function makeRollable(sheet) {
  for (const card of sheet.querySelectorAll('.abil .stat')) {
    const ability = ABILITY[card.firstElementChild.textContent];
    press(card.lastElementChild.firstChild, ability, `${an(ability)} check`);
    press(card.querySelector('.save').firstChild, `${ability} save`, `${an(ability)} saving throw`);
  }
  for (const sub of sheet.querySelectorAll('.grid .sub')) if (/^Initiative [+−]\d+$/.test(sub.textContent)) press(sub.firstChild, 'Initiative', 'Initiative');
  for (const box of sheet.querySelectorAll('.grid .stat')) {
    const [label, number, sub] = [...box.children].map(c => c.textContent), bonus = label === 'Weapon attack' ? bonusCell(number) : null;
    if (bonus !== null) box.children[1].replaceChildren(rollable(number, `Roll ${label} to hit, ${number}`, dice.attack({ name: label, bonus, damage: null, criticalFrom: 20, basis: sub })));
  }
  const skills = [...sheet.querySelectorAll('section')].find(s => s.querySelector('h3')?.textContent === 'Skills');
  for (const row of skills.querySelectorAll('tr')) {
    const skill = row.cells[0].firstChild.data.replace(/^[●○]/, '').trim();
    press(row.cells[1].firstChild, skill, skill);
    wholeRow(row);
  }
  for (const table of sheet.querySelectorAll('table.ref')) {
    const heads = [...table.rows[0].cells].map(c => c.textContent), hit = heads.indexOf('Hit / DC'), damage = heads.indexOf('Damage');
    if (hit < 0 || damage < 0) continue;
    for (const row of [...table.rows].slice(1).filter(r => r.cells.length === heads.length)) {
      const name = row.cells[0].textContent, bonus = bonusCell(row.cells[hit].textContent), deals = damageCell(row.cells[damage].textContent);
      if (bonus !== null) row.cells[hit].replaceChildren(rollable(row.cells[hit].textContent, `Roll ${name} to hit, ${row.cells[hit].textContent}`, dice.attack({ name, bonus, damage: deals?.damage ?? null, criticalFrom: 20, riders: deals?.riders })));
      if (bonus !== null) wholeRow(row);
      if (deals && /d\d/.test(deals.damage)) {
        const words = row.cells[damage].firstChild;
        words.splitText(deals.damage.length);
        words.replaceWith(rollable(deals.damage, `Roll ${name} damage, ${deals.damage}`, dice.damage(name, deals.damage, deals.riders)));
      }
    }
  }
}

async function open(link) {
  opener = link;
  // Until the sheet's own title arrives, the line saying it's coming names
  // the dialog.
  body.replaceChildren(Object.assign(document.createElement('p'), { className: 'sheet-level', id: 'sheet-dialog-title', textContent: 'Opening the sheet…' }));
  dice.clear();
  dice.el.hidden = true;
  if (!dialog.isConnected) document.body.append(dialog);
  dialog.showModal();
  article.scrollTop = 0;
  try {
    body.replaceChildren(...await sheetOf(link.href));
    makeRollable(body);
    dice.el.hidden = false;
    dialog.querySelector('#sheet-dialog-title')?.setAttribute('tabindex', '-1');
    dialog.querySelector('#sheet-dialog-title')?.focus();
  } catch {
    // The page itself, then, as without script.
    dialog.close();
    location.href = link.href;
  }
}

// In the capture phase: the globe's panel keeps its own clicks from reaching
// the page (so a click outside it can close it), and most sheet links are in
// that panel.
document.addEventListener('click', e => {
  const link = e.target.closest('a.sheet-link');
  if (!link || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  open(link);
}, true);
