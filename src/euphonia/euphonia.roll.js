// The dice, for every sheet on the site: the Reading's, the builder's and the
// ready-made characters' (euphonia.roll.ui.js puts them on the page). A roll is
// a formula Roll20 reads as well ("1d20+5"; "2d20kh1+5" with Advantage and
// "2d20kl1+5" with Disadvantage; "1d8+3"), and what is thrown here is thrown
// from that formula, so the two can't part.

// A number as a sheet writes it, with a true minus sign.
export const signed = n => (!Number.isFinite(n) ? '—' : n >= 0 ? `+${n}` : `−${-n}`);
const listed = dice => (dice.length < 2 ? String(dice[0]) : `${dice.slice(0, -1).join(', ')} and ${dice.at(-1)}`);

const KEEP = { advantage: '2d20kh1', disadvantage: '2d20kl1' };
export const d20 = (bonus, way = null) => `${KEEP[way] ?? '1d20'}${bonus < 0 ? bonus : `+${bonus}`}`;

// Damage as a sheet writes it, "1d8 + 3 Piercing" or "3 Bludgeoning": its
// formula and its kind. Null where there is no number yet ("— Bludgeoning").
export function damageOf(text) {
  const m = text?.match(/^(\d+(?:d\d+)?)(?: ([+−]) (\d+))? (\D.*)$/);
  return m && { formula: `${m[1]}${m[2] ? `${m[2] === '−' ? '-' : '+'}${m[3]}` : ''}`, kind: m[4], dice: m[1].includes('d') };
}
// Damage as a Critical Hit deals it: its dice twice, and what is added to them
// once ("1d8 + 3 Piercing" is "2d8 + 3 Piercing"). Damage with no dice is dealt
// as it is.
export const critical = damage => damage.replace(/\b(\d+)d(?=\d)/g, (_, dice) => `${2 * dice}d`);

const die = sides => 1 + Math.floor(Math.random() * sides);
// A formula thrown: every die, the ones that count, and the total. `throwDie`
// stands in for chance in the tests.
export function thrown(formula, throwDie = die) {
  const m = formula.match(/^(\d+)(?:d(\d+)(k[hl]1)?)?([+-]\d+)?$/);
  if (!m) throw new Error(`"${formula}" isn't a roll`);
  const plus = Number(m[4] ?? 0);
  if (!m[2]) return { formula, sides: null, dice: [], counted: [], plus, total: Number(m[1]) + plus };
  const dice = Array.from({ length: Number(m[1]) }, () => throwDie(Number(m[2])));
  const counted = m[3] ? [Math[m[3] === 'kh1' ? 'max' : 'min'](...dice)] : dice;
  return { formula, sides: Number(m[2]), dice, counted, plus, total: counted.reduce((n, x) => n + x, plus) };
}

// A d20 and what is added to it, thrown, and in words: "13 on the die, +5", or
// "13 on the die (Advantage: 4 and 13), +5".
export function check(bonus, { way = null, throwDie } = {}) {
  const r = thrown(d20(bonus, way), throwDie), natural = r.counted[0];
  return { ...r, natural, text: `${natural} on the die${way ? ` (${way === 'advantage' ? 'Advantage' : 'Disadvantage'}: ${listed(r.dice)})` : ''}, ${signed(bonus)}.` };
}
// An attack's d20, and what it comes to. The die's two ends settle it
// themselves, whatever is added; a Critical Hit on less than a 20 still has to
// land. `damage` is null where a sheet's own words for it can't be read.
export function toHit({ bonus, damage, versatile = null, criticalFrom }, options) {
  const r = check(bonus, options), misses = r.natural === 1, isCritical = r.natural >= criticalFrom;
  const deals = [damage, versatile && `${versatile} two-handed`].filter(Boolean).map(x => (isCritical ? critical(x) : x)).join(', or ');
  const comes = misses ? 'It misses.'
    : r.natural === 20 ? (deals ? `**Critical Hit:** ${deals}.` : '**Critical Hit.**')
      : isCritical ? `**Critical Hit** if it lands${deals ? `: ${deals}` : ''}.`
        : deals ? `${deals} if it lands.` : '';
  return { ...r, misses, critical: isCritical, comes, text: `to hit: ${r.text} ${comes}`.trimEnd() };
}
// Damage thrown, doubled for a Critical Hit, and in words: "Piercing damage: 4
// on the die, +3." It can come to nothing, never to less.
export function harm(damage, { critical: isCritical = false, throwDie } = {}) {
  const { formula, kind, dice } = damageOf(isCritical ? critical(damage) : damage), r = thrown(formula, throwDie);
  const what = kind.startsWith('of ') ? `damage ${kind}` : kind.replace(/^[^,]+/, '$& damage'), told = `${what}${isCritical ? ' from a Critical Hit' : ''}`;
  return { ...r, kind, what, critical: isCritical, total: Math.max(0, r.total), text: dice ? `${told}: ${listed(r.dice)} on the ${r.dice.length > 1 ? 'dice' : 'die'}${r.plus ? `, ${signed(r.plus)}` : ''}.` : `${told}.` };
}

// The line Roll20's chat box rolls: "Stealth: [[1d20+5]]".
export const forRoll20 = (label, formulas, after = '') => `${label}: ${formulas.map(f => `[[${f}]]`).join(' ')}${after && ` ${after}`}`;

// A ready-made sheet's cells, read only where they are plainly a bonus ("+4")
// or damage ("1d4 + 2 Piercing"), with any note after it kept as a reminder
// ("(+2 raging)", ", + Cold Iron as above"). Anything else is null, and stays
// as the book wrote it.
const KINDS = 'Acid|Bludgeoning|Cold|Fire|Force|Lightning|Necrotic|Piercing|Poison|Psychic|Radiant|Slashing|Thunder';
const DAMAGE_CELL = new RegExp(`^(\\d+(?:d\\d+)?(?: [+−] \\d+)? (?:${KINDS}))(?: \\(([^()]+)\\)|, (\\+ .+))?$`);
export const bonusCell = text => { const m = text.trim().match(/^([+−])(\d+)$/); return m ? (m[1] === '−' ? -m[2] : +m[2]) : null; };
export const damageCell = text => { const m = text.trim().match(DAMAGE_CELL); return m ? { damage: m[1], riders: [m[2] ?? m[3]].filter(Boolean) } : null; };
