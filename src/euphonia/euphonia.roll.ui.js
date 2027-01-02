// The dice on a sheet (the builder's, and a ready-made character's opened over
// the page): numbers that are buttons, and a tray at the sheet's foot where the
// dice fall. It shows what came up, offers an attack's damage, and keeps the
// last few rolls. What a roll comes to and how it reads is euphonia.roll.js's;
// the dice's shapes are euphonia.die.js's.
import { prefersReducedMotion } from '../utils/sceneKit.js';
import { capital, h } from './euphonia.dom.js';
import { inline } from './euphonia.markdown.js';
import { TURNS, TURN_MS, dieHtml } from './euphonia.die.js';
import { check, critical as twice, damageOf, forRoll20, harm, toHit } from './euphonia.roll.js';

// The rolls kept: the one in the tray, and those before it along its foot.
const KEPT = 5;
// As many dice as two rows hold on a phone; more are one die and their count.
const DRAWN = 10;
const still = () => prefersReducedMotion() || Boolean(document.querySelector('.euphonia-top.motion-paused'));
const hidden = { 'aria-hidden': 'true' };

// A number on the sheet that rolls: `name` is what a screen reader calls it,
// and has the words on the button in it.
export const rollable = (words, name, onpress) => h('button', { type: 'button', class: 'roll', 'aria-label': name, onclick: e => onpress(e.currentTarget) }, words);
// A row whose number rolls is pressed anywhere, but for what else it holds to
// press, and a drag across it that picks out its words.
export function wholeRow(row) {
  const button = row.querySelector('.roll');
  if (!button) return row;
  row.classList.add('roll-row');
  row.addEventListener('click', e => { if (!e.target.closest('a, button, summary, details') && getSelection().isCollapsed) button.click(); });
  return row;
}

// One roll as a picture: its dice, what it was and how it adds up, and what it
// comes to. `counts` is the one of two d20s that does. Its words are all there
// from the start, kept back by the styles until the dice land. A screen reader
// is told the same in a sentence, so the picture is hidden from it.
const added = plus => (plus ? ` ${plus < 0 ? '−' : '+'} ${Math.abs(plus)}` : '');
export function rollPicture({ what, verdict = null, how, comes = null, sides, dice, counts = null, total, state = null }) {
  const many = dice.length > DRAWN, drawn = many ? [''] : dice;
  const box = h('div', { class: 'die-row', 'data-dice': many ? 'many' : dice.length > 4 ? 'several' : dice.length > 2 ? 'few' : null, html: drawn.map(() => dieHtml(sides)).join('') }, many ? h('span', { class: 'die-count' }, `× ${dice.length}`) : null);
  const says = h('div', { class: 'tray-says' }, what && h('span', { class: 'tray-what' }, what), verdict && h('span', { class: 'tray-verdict' }, verdict), h('span', { class: 'tray-how' }, how), comes && h('span', { class: 'tray-how', html: inline(comes) }));
  const el = h('div', { class: 'tray-line', ...hidden }, box, says, h('div', { class: 'tray-total' }, String(total))), faces = [...box.querySelectorAll('.die-face')];
  return {
    el,
    turn() { if (!many) for (const f of faces) f.textContent = 1 + Math.floor(Math.random() * sides); },
    land() {
      faces.forEach((f, i) => {
        const { classList } = f.parentElement;
        f.textContent = drawn[i];
        classList.toggle('is-out', counts !== null && i !== counts);
        // A d20's two ends show, whatever the roll was for and whether or not
        // that die counts.
        if (sides === 20) { classList.toggle('is-one', drawn[i] === 1); classList.toggle('is-twenty', drawn[i] === 20); }
      });
      if (state) el.classList.add(`is-${state}`);
    },
  };
}
// A d20's picture. `comes` is what it leads to, where nothing else will say so.
// A check's 20 flashes as a Critical Hit does and is nothing more: only an
// attack is settled by the die.
export const d20Picture = (what, r, { way = null, comes = null } = {}) => rollPicture({
  what, sides: 20, dice: r.dice, counts: way ? r.dice.indexOf(r.natural) : null, total: r.total, comes,
  verdict: comes ? null : r.misses ? 'It misses' : r.critical ? `Critical Hit${r.natural === 20 ? '' : ' if it lands'}` : null, state: r.misses ? 'miss' : r.critical ? 'critical' : r.natural === 20 ? 'twenty' : null,
  how: `${r.natural} ${r.plus < 0 ? '−' : '+'} ${Math.abs(r.plus)}${way ? `, with ${way === 'advantage' ? 'Advantage' : 'Disadvantage'}` : ''}`,
});

// Dice thrown into `el`: they tumble, their faces turning, and then `landed`
// says what they came to. A throw before the last has landed lands it first, so
// none is lost. For a reader who wants no movement they are down at once.
// From the throw on, `el` holds the height it was laid out at, and the styles
// seal it off: Safari drops a frame whenever the page is laid out or a movement
// starts in it, and did three times a throw. A new width, or the next press,
// lets it go. `around` is all that moves as they land.
export function thrower(el, around = el) {
  let timer = 0, falling = null;
  const release = () => { el.style.height = ''; removeEventListener('resize', release); };
  const drop = () => { clearTimeout(timer); const down = falling; falling = null; down?.(); };
  return {
    drop,
    release,
    forget() { clearTimeout(timer); falling = null; release(); },
    toss(pictures, landed) {
      const moves = !still();
      const mark = (name, on) => { for (const p of pictures) p.el.classList.toggle(name, on); };
      mark('is-tumbling', moves);
      release();
      if (moves) {
        el.style.height = `${el.getBoundingClientRect().height}px`;
        addEventListener('resize', release);
      }
      falling = () => {
        mark('is-tumbling', false);
        for (const p of pictures) p.land();
        landed();
        if (!moves) return;
        // Off again once it has played: a sheet drawn afresh would replay it.
        mark('is-landed', true);
        Promise.allSettled(around.getAnimations({ subtree: true }).map(a => a.finished)).then(() => mark('is-landed', false));
      };
      if (!moves) { drop(); return; }
      let turns = TURNS;
      const turn = () => {
        if (!turns--) { drop(); return; }
        for (const p of pictures) p.turn();
        timer = setTimeout(turn, TURN_MS);
      };
      turn();
    },
  };
}

export function rollTray() {
  // `way` is the next d20's, "advantage" or "disadvantage"; `from` the number
  // last pressed, which takes the keyboard back; `line` what Copy copies.
  let way = null, from = null, line = '', log = [];
  const HINT = 'Press any boxed number to roll it.';
  // What is read out, in full, as each roll lands; the rest is its picture.
  const result = h('div', { class: 'roll-result visually-hidden', 'aria-live': 'polite' }), shown = h('div', { class: 'tray-shown' });
  const offers = h('div', { class: 'roll-offers' }), notes = h('div', { class: 'tray-notes', ...hidden });
  const toggles = ['Disadvantage', 'Advantage'].map(name => h('button', { type: 'button', class: 'roll-way', 'aria-pressed': 'false', onclick: () => setWay(way === name.toLowerCase() ? null : name.toLowerCase()) }, name));
  const status = h('span', { class: 'tray-status', role: 'status' });
  const copy = h('button', { type: 'button', class: 'tray-copy', hidden: true, onclick: async () => {
    try { await navigator.clipboard.writeText(line); status.textContent = 'Copied.'; } catch { status.textContent = `Copy this line: ${line}`; }
  } }, 'Copy for Roll20');
  const past = h('ul', { class: 'tray-past', 'aria-label': 'Last rolls', hidden: true });
  const el = h('div', { class: 'roll-tray', role: 'group', 'aria-label': 'Dice' }, result, shown, offers, notes,
    h('div', { class: 'roll-foot' }, h('span', { class: 'roll-ways', role: 'group', 'aria-label': 'The next d20' }, toggles), copy, status), past);
  const { toss, drop, release, forget } = thrower(shown, el);
  // The sheet knows how tall its tray stands, so what is scrolled to or focused
  // stops clear of it (euphonia.css). It is told only of a change: each telling
  // restyles the whole sheet.
  let tall = '';
  const measure = () => { const now = `${el.offsetHeight}px`; if (now !== tall && el.parentElement) el.parentElement.style.setProperty('--tray', tall = now); };
  new ResizeObserver(measure).observe(el);

  function setWay(to) {
    way = to;
    for (const t of toggles) t.setAttribute('aria-pressed', String(t.textContent.toLowerCase() === way));
  }
  const said = (label, total, text) => h('p', {}, h('span', { class: 'roll-label' }, label), ' ', total === null ? null : [h('strong', {}, String(total)), ' '], h('span', { html: inline(text) }));
  // What the sheet knows may add to an attack, for the player to judge.
  const reminders = riders => (riders?.length ? `Not added: ${riders.join('; ')}.` : null);
  const setLine = to => { line = to; copy.hidden = false; status.textContent = ''; };
  function rest() {
    const idle = rollPicture({ what: null, how: HINT, sides: 20, dice: [''], total: '' });
    idle.land();
    idle.el.classList.add('is-idle');
    shown.replaceChildren(idle.el);
    result.replaceChildren(h('p', {}, HINT));
  }
  rest();
  // The number pressed, marked while its roll is in the tray.
  function press(button) {
    drop();
    release();
    from?.classList.remove('is-rolled');
    from = button;
    from.classList.add('is-rolled');
    offers.replaceChildren(); notes.replaceChildren();
  }
  // At the top of the page a computer's sheet runs past the window's foot, its
  // tray with it, so the page comes up by what is hidden; then the number
  // pressed comes clear of a tray that has grown.
  function inView() {
    scrollBy(0, Math.max(0, el.getBoundingClientRect().bottom - innerHeight));
    if (!from?.isConnected) return;
    measure();
    (from.closest('.roll-row') ?? from).scrollIntoView({ block: 'nearest' });
  }
  function keep(totals, label) {
    log = [{ totals, label }, ...log].slice(0, KEPT);
    const before = log.slice(1);
    past.replaceChildren(...before.map(r => h('li', {}, h('b', {}, r.totals.join(', ')), ` ${r.label}`)));
    past.hidden = !before.length;
  }
  const speak = (...lines) => result.replaceChildren(...lines.flat().filter(Boolean).map(x => (typeof x === 'string' ? h('p', { html: inline(x) }) : x)));
  const remind = list => notes.replaceChildren(...list.filter(Boolean).map(text => h('p', { html: inline(text) })));

  // The next d20's way, spent by the roll. Where the sheet knows of a
  // Disadvantage the roll has it, and Advantage cancels it, as the rules say.
  function spend(disadvantage) {
    const chosen = way;
    setWay(null);
    if (!disadvantage) return { way: chosen };
    return chosen === 'advantage' ? { way: null, why: `Advantage and Disadvantage cancel. Disadvantage: ${disadvantage}.` } : { way: 'disadvantage', why: `Disadvantage: ${disadvantage}. Advantage would cancel it.` };
  }
  const harmPicture = r => rollPicture({ what: r.what, how: `${r.dice.length > DRAWN ? r.total - r.plus : r.dice.join(' + ')}${added(r.plus)}`, sides: r.sides, dice: r.dice, total: r.total, state: r.critical ? 'critical' : null });
  // A save's DC where the total stands, over the die its damage will throw.
  const dcPicture = (what, { damage, save: { ability, dc } }) => {
    const { formula, dice } = damageOf(damage), picture = rollPicture({ what, how: dice ? `${ability} save` : `${ability} save. ${damage}`, sides: dice ? Number(formula.match(/d(\d+)/)[1]) : 20, dice: [''], total: `DC ${dc}`, state: 'dc' });
    picture.land();
    return picture;
  };
  // The buttons that roll an attack's damage, a set for each blow that may
  // land. Each is used once: its dice take the blow's place in the tray, which
  // shrinks to a line over them, and the keyboard goes to the next set, or back
  // to the number it came from.
  function offer(blows) {
    offers.replaceChildren(...blows.filter(b => b.damages.length).map(({ damages, was, picture }) => {
      const set = h('div', { class: 'roll-offer' }, damages.map(({ words, label, damage, critical }) => h('button', { type: 'button', class: 'tray-throw', onclick: () => {
        drop();
        const r = harm(damage, { critical }), p = said(label, r.total, r.text), thrownPicture = harmPicture(r);
        picture.el.replaceWith(h('p', { class: 'tray-was', ...hidden }, was), thrownPicture.el);
        set.remove();
        (offers.querySelector('button') ?? (from?.isConnected ? from : toggles[0])).focus({ preventScroll: true });
        toss([thrownPicture], () => {
          result.append(p);
          keep([r.total], `${label} damage`);
          setLine(forRoll20(`${label}${critical ? ' critical' : ''} damage`, [r.formula], r.kind));
          inView();
          thrownPicture.el.scrollIntoView({ block: 'nearest' });
        });
      } }, h('span', {}, words), ' ', h('small', {}, critical ? twice(damage) : damage))));
      return set;
    }));
    offers.querySelector('button')?.focus({ preventScroll: true });
  }
  const damagesOf = ({ damage, versatile = null }, label, critical, which = '') => {
    if (!damage || !damageOf(damage)?.dice) return [];
    const words = hands => `Roll ${hands}${critical ? 'critical ' : ''}damage${which}`;
    return versatile ? [{ words: words('one-handed '), label, damage, critical }, { words: words('two-handed '), label: `${label}, two-handed`, damage: versatile, critical }] : [{ words: words(''), label, damage, critical }];
  };

  return {
    el,
    // A sheet just opened has rolled nothing.
    clear() {
      forget(); setWay(null); from = null; log = []; line = '';
      rest(); offers.replaceChildren(); notes.replaceChildren(); past.replaceChildren(); status.textContent = '';
      copy.hidden = past.hidden = true;
    },
    // A check, a saving throw or Initiative.
    check(label, bonus, { disadvantage } = {}) {
      return button => {
        press(button);
        const { way: rolled, why } = spend(disadvantage), r = check(bonus, { way: rolled }), picture = d20Picture(label, r, { way: rolled });
        shown.replaceChildren(picture.el);
        toss([picture], () => {
          speak(said(label, r.total, r.text), why); remind([why]);
          keep([r.total], label); setLine(forRoll20(label, [r.formula])); inView();
        });
      };
    },
    // An attack: its d20 first, one for each ray or beam, then its damage. One
    // that forces a save rolls no d20, and its damage is never critical; nor is
    // a burst's, which follows its attack hit or miss. `basis` is
    // the sheet's note on what the bonus already counts.
    attack(a) {
      return button => {
        press(button);
        const riders = reminders(a.riders);
        if (a.save) {
          const { formula, kind } = damageOf(a.damage), save = `${a.save.ability} save`, picture = dcPicture(a.name, a);
          shown.replaceChildren(picture.el);
          speak(said(a.name, null, `DC ${a.save.dc} ${save}. ${a.damage}.`), riders); remind([riders]);
          setLine(forRoll20(`${a.name} damage`, [formula], kind));
          offer([{ damages: damagesOf(a, a.name, false), was: `${a.name}, DC ${a.save.dc} ${save}`, picture }]);
          inView();
          return;
        }
        const { way: rolled, why } = spend(a.disadvantage);
        const blows = Array.from({ length: a.shots?.count ?? 1 }, (_, i) => {
          const r = toHit(a, { way: rolled }), which = a.shots ? `, ${a.shots.each} ${i + 1}` : '', picture = d20Picture(a.shots ? capital(`${a.shots.each} ${i + 1}`) : `${a.name} to hit`, r, { way: rolled });
          return { r, which, picture, was: `${a.name}${which}, ${r.total} to hit${r.critical ? `. Critical Hit${r.natural === 20 ? '' : ' if it lands'}` : ''}`, damages: r.misses ? [] : damagesOf(a, `${a.name}${which}`, r.critical, which) };
        });
        // A burst's dice wait beside the d20, whatever it comes to.
        const burst = a.burst && { picture: dcPicture('Hit or miss', a.burst), was: `${a.name}, hit or miss, DC ${a.burst.save.dc} ${a.burst.save.ability} save`, damages: [{ words: `Roll ${damageOf(a.burst.damage).kind} damage`, label: `${a.name} burst`, damage: a.burst.damage, critical: false }] };
        shown.replaceChildren(...(a.shots ? [h('p', { class: 'tray-was', ...hidden }, `${a.name} to hit`)] : []), ...blows.map(b => b.picture.el), ...(burst ? [burst.picture.el] : []));
        toss(blows.map(b => b.picture), () => {
          const lands = blows.some(b => !b.r.misses), told = [a.basis || null, a.note ? `${a.note}.` : null, why, lands ? riders : reminders(a.burst?.riders)];
          speak(blows.map(({ r, which }) => said(`${a.name}${which}`, r.total, r.text)), burst && said(`${a.name}, hit or miss`, null, `DC ${a.burst.save.dc} ${a.burst.save.ability} save: ${a.burst.damage}, to ${a.burst.to}.`), ...told);
          // Damage with no dice has nothing to throw, so it is said.
          remind([lands && damageOf(a.damage)?.dice === false ? `${a.damage}${blows[0].r.natural === 20 ? '' : ' if it lands'}.` : null, ...told]);
          keep(blows.map(b => b.r.total), a.name);
          setLine(forRoll20(`${a.name} to hit`, blows.map(b => b.r.formula)));
          offer(burst ? [...blows, burst] : blows);
          inView();
        });
      };
    },
    // Damage by itself, where a sheet gives it a cell of its own.
    damage(label, damage, riders) {
      return button => {
        press(button);
        const r = harm(damage), picture = harmPicture(r), told = reminders(riders);
        shown.replaceChildren(h('p', { class: 'tray-was', ...hidden }, label), picture.el);
        toss([picture], () => {
          speak(said(label, r.total, r.text), told); remind([told]);
          keep([r.total], `${label} damage`); setLine(forRoll20(`${label} damage`, [r.formula], r.kind)); inView();
        });
      };
    },
  };
}
