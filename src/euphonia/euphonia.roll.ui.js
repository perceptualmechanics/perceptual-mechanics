// The dice on a sheet (the builder's, and a ready-made character's opened over
// the page): numbers that are buttons, and a strip at the sheet's foot that
// says what came up, offers an attack's damage, and keeps the last few rolls.
// What a roll comes to and how it reads is euphonia.roll.js's.
import { h } from './euphonia.dom.js';
import { inline } from './euphonia.markdown.js';
import { check, damageOf, forRoll20, harm, toHit } from './euphonia.roll.js';

const KEPT = 5;

// A number on the sheet that rolls: `name` is what a screen reader calls it,
// and has the words on the button in it.
export const rollable = (words, name, onpress) => h('button', { type: 'button', class: 'roll', 'aria-label': name, onclick: e => onpress(e.currentTarget) }, words);

export function rollStrip() {
  // `way` is the next d20's, "advantage" or "disadvantage"; `from` the number
  // last pressed, which takes the keyboard back; `line` what Copy copies.
  let way = null, from = null, line = '', log = [];
  const hint = () => h('p', { class: 'roll-hint' }, 'Press a number to roll it.');
  const result = h('div', { class: 'roll-result', 'aria-live': 'polite' }, hint());
  const offers = h('div', { class: 'roll-offers' });
  const toggles = ['Advantage', 'Disadvantage'].map(name => h('button', { type: 'button', class: 'roll-way', 'aria-pressed': 'false', onclick: () => setWay(way === name.toLowerCase() ? null : name.toLowerCase()) }, name));
  const status = h('span', { role: 'status' });
  const copy = h('button', { type: 'button', class: 'b-link', hidden: true, onclick: async () => {
    try { await navigator.clipboard.writeText(line); status.textContent = 'Copied.'; } catch { status.textContent = `Copy this line: ${line}`; }
  } }, 'Copy for Roll20');
  const last = h('ol'), kept = h('details', { class: 'roll-log', hidden: true }, h('summary', {}, 'Last rolls'), last);
  const el = h('div', { class: 'roll-strip', role: 'group', 'aria-label': 'Dice' }, result, offers,
    h('div', { class: 'roll-foot' }, h('span', { class: 'roll-ways', role: 'group', 'aria-label': 'The next d20' }, toggles), copy, status), kept);

  function setWay(to) {
    way = to;
    for (const t of toggles) t.setAttribute('aria-pressed', String(t.textContent.toLowerCase() === way));
  }
  const said = (label, total, text) => h('p', {}, h('span', { class: 'roll-label' }, label), ' ', total === null ? null : [h('strong', {}, String(total)), ' '], h('span', { html: inline(text) }));
  const note = text => h('p', { class: 'roll-note', html: inline(text) });
  // What the sheet knows may add to an attack, for the player to judge.
  const reminders = riders => (riders?.length ? note(`Not added: ${riders.join('; ')}.`) : null);
  // At the top of the page a computer's sheet runs past the window's foot, its
  // strip with it, so the page comes up by what is hidden.
  const show = (...nodes) => {
    result.replaceChildren(...nodes.filter(Boolean));
    scrollBy(0, Math.max(0, el.getBoundingClientRect().bottom - innerHeight));
  };
  const setLine = to => { line = to; copy.hidden = false; status.textContent = ''; };
  function keep(...lines) {
    log = [lines.map(p => p.textContent).join(' '), ...log].slice(0, KEPT);
    last.replaceChildren(...log.map(text => h('li', {}, text)));
    kept.hidden = false;
  }
  // The next d20's way, spent by the roll. Where the sheet knows of a
  // Disadvantage the roll has it, and Advantage cancels it, as the rules say.
  function spend(disadvantage) {
    const chosen = way;
    setWay(null);
    if (!disadvantage) return { way: chosen };
    return chosen === 'advantage' ? { way: null, why: note(`Advantage and Disadvantage cancel. Disadvantage: ${disadvantage}.`) } : { way: 'disadvantage', why: note(`Disadvantage: ${disadvantage}. Advantage would cancel it.`) };
  }
  // The buttons that roll an attack's damage. Each set is used once; then the
  // keyboard goes to the next, or back to the number it came from.
  function offer(sets) {
    offers.replaceChildren(...sets.filter(s => s.length).map(set => {
      const box = h('span', {}, set.map(({ words, label, damage, critical }) => h('button', { type: 'button', class: 'b-button', onclick: () => {
        const r = harm(damage, { critical }), p = said(label, r.total, r.text);
        result.append(p);
        keep(p);
        setLine(forRoll20(`${label}${critical ? ' critical' : ''} damage`, [r.formula], r.kind));
        box.remove();
        (offers.querySelector('button') ?? (from?.isConnected ? from : copy)).focus({ preventScroll: true });
        p.scrollIntoView({ block: 'nearest' });
      } }, words)));
      return box;
    }));
    offers.querySelector('button')?.focus({ preventScroll: true });
  }
  const damages = ({ damage, versatile = null }, label, critical, which = '') => {
    if (!damage || !damageOf(damage)?.dice) return [];
    const words = hands => `Roll ${hands}${critical ? 'critical ' : ''}damage${which}`;
    return versatile ? [{ words: words('one-handed '), label, damage, critical }, { words: words('two-handed '), label: `${label}, two-handed`, damage: versatile, critical }] : [{ words: words(''), label, damage, critical }];
  };

  return {
    el,
    // A sheet just opened has rolled nothing.
    clear() {
      setWay(null); from = null; log = []; line = '';
      result.replaceChildren(hint()); offers.replaceChildren(); last.replaceChildren(); status.textContent = '';
      copy.hidden = kept.hidden = true; kept.open = false;
    },
    // A check, a saving throw or Initiative.
    check(label, bonus, { disadvantage } = {}) {
      return button => {
        from = button;
        const { way: rolled, why } = spend(disadvantage), r = check(bonus, { way: rolled }), p = said(label, r.total, r.text);
        show(p, why); offers.replaceChildren(); keep(p); setLine(forRoll20(label, [r.formula]));
      };
    },
    // An attack: its d20 first, one for each beam, then its damage. One that
    // forces a save rolls no d20, and its damage is never critical. `basis` is
    // the sheet's note on what the bonus already counts.
    attack(a) {
      return button => {
        from = button;
        if (a.save) {
          show(said(a.name, null, `DC ${a.save.dc} ${a.save.ability} save. ${a.damage}.`), reminders(a.riders));
          setLine(forRoll20(`${a.name} damage`, [damageOf(a.damage).formula], damageOf(a.damage).kind));
          offer([damages(a, a.name, false)]);
          return;
        }
        const { way: rolled, why } = spend(a.disadvantage);
        const beams = Array.from({ length: a.beams ?? 1 }, (_, i) => ({ r: toHit(a, { way: rolled }), which: a.beams ? `, beam ${i + 1}` : '' }));
        const lines = beams.map(({ r, which }) => said(`${a.name}${which}`, r.total, r.text));
        show(...lines, a.basis ? note(a.basis) : null, why, beams.every(b => b.r.misses) ? null : reminders(a.riders));
        keep(...lines);
        setLine(forRoll20(`${a.name} to hit`, beams.map(b => b.r.formula)));
        offer(beams.map(({ r, which }) => (r.misses ? [] : damages(a, `${a.name}${which}`, r.critical, which))));
      };
    },
    // Damage by itself, where a sheet gives it a cell of its own.
    damage(label, damage, riders) {
      return button => {
        from = button;
        const r = harm(damage), p = said(label, r.total, r.text);
        show(p, reminders(riders)); offers.replaceChildren(); keep(p); setLine(forRoll20(`${label} damage`, [r.formula], r.kind));
      };
    },
  };
}
