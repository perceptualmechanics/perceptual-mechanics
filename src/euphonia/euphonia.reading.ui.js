// The Reading's three acts: the crossroads, who is waiting, and tonight. Each
// step has its own address (#reading-s1, #reading-reveal…), so the Back button
// walks them. The reading needs only its own file, which the tabs fetch beside
// this module; the rules wait for tonight.
import map from 'virtual:euphonia-reading-map';
import { h } from './euphonia.dom.js';
import { blank, builderLink, encode } from './euphonia.build.js';
import { openSaves } from './euphonia.saves.js';
import { saw } from './euphonia.seer.js';
import { inline } from './euphonia.markdown.js';
import { checkReading, critical, steps, asked, draw as drawDilemmas, ranked, pages, why, deeds, pictureFor, goesBy, borrowed, fnv1a, usesOf, paceOf, freshPlay, act, tonight } from './euphonia.reading.js';
import { ownCharacter, ownChoice } from './euphonia.own.js';
import { KEPT } from './euphonia.door.js';
import { SYMBOLS, symbolSvg, sigilSvg } from './euphonia.reading.symbols.js';
import { showDrawing, fetchDrawing } from './euphonia.drawing.js';
import pictures from './euphonia.reading.pictures.json';
import words from './euphonia.reading.you.json';

const pictureOf = q => pictures.questions[q.title];
function frameOf({ file, alt }) {
  const frame = h('div', { class: 'r-picture', role: 'img', 'aria-label': alt });
  showDrawing(frame, `reading/${file}`);
  return frame;
}

const ROUTE = '#reading';
// Who is playing tonight, where it's the player's own character and not one of
// the book's people, who go by their ids.
const OWN = 'own';
const sentence = said => `${said[0].toUpperCase()}${said.slice(1)}.`;
const signed = n => (n < 0 ? `−${-n}` : `+${n}`);
const roll = sides => 1 + Math.floor(Math.random() * sides);
// The book's words, which carry its emphasis.
const md = (tag, attrs, text) => h(tag, { ...attrs, html: inline(text) });

// `file`: the promise of euphonia.reading.json, parsed.
export async function initReading(panel, file) {
  const stage = panel.querySelector('.r-stage'), door = panel.querySelector('.r-door'), doors = panel.querySelector('.ways-in'), label = panel.querySelector('.r-act'), road = panel.querySelector('.r-road');
  // The crossroads came in the page (euphonia-page.js), and stays the same
  // element, so it is never fetched or drawn twice.
  const crossroads = stage.querySelector('.r-picture');
  let d;
  try {
    d = (await file).data;
    const wrong = checkReading(d, { drawn: Object.keys(SYMBOLS) });
    if (wrong.length) throw new Error(wrong[0]);
  } catch (err) {
    stage.replaceChildren(h('p', { role: 'status' }, `The reading didn’t load (${err.message}); reload the page to try again.`));
    return;
  }
  const saves = openSaves(), order = steps(d), pinOf = region => map.pins.find(p => p.name === region);
  let kept = {};
  try { kept = JSON.parse(localStorage.getItem(KEPT) ?? '{}'); } catch { /* it lasts as long as the page */ }
  // `drawn`: the dilemmas this reading asks, as indexes into the book's pool.
  let answers = kept.answers ?? {}, framed = kept.framed !== false, page = kept.page ?? 0, chosen = kept.chosen ?? null, reached = kept.reached ?? null, drawn = kept.drawn ?? null, rules = null;
  const keep = () => { try { localStorage.setItem(KEPT, JSON.stringify({ answers, framed, page, chosen, reached, drawn })); } catch { /* as above */ } };
  // The rules and the engine, which only the player's own character and
  // tonight's sheet need.
  const loadRules = async () => {
    if (!rules) { const [{ loadBook }, engine, { blank: empty }] = await Promise.all([import('./euphonia.book.js'), import('./euphonia.character.js'), import('./euphonia.build.js')]); rules = { book: (await loadBook()).book, character: engine.character, speciesOptions: engine.speciesOptions, blank: empty }; }
    return rules;
  };
  const person = () => d.roster.find(p => p.id === chosen) ?? null;
  // The player's own character, as the cards and the sheet read one of the
  // book's people: the same one for the same answers, on any visit.
  const ownPerson = async () => {
    const o = ownCharacter(d, answers, [], await loadRules());
    return { ...o, id: `${OWN}-${fnv1a(encode(o.state)).toString(36)}`, name: o.state.name, class: o.cls, line: words.classes[o.cls], signature: borrowed(o.mentor, words.moves), build: o.state };
  };
  const linkFor = p => builderLink(p.build);
  const go = step => { keep(); const hash = step === 'start' ? ROUTE : `${ROUTE}-${step}`; if (location.hash === hash) draw(); else location.hash = hash; };
  const sigil = p => h('span', { class: 'r-sigil', html: sigilSvg(p, d.traits, pinOf(p.region)?.x ?? 0) });
  function show(act, ...children) {
    label.textContent = act;
    const at = order.indexOf(location.hash.slice(ROUTE.length + 1) || 'start');
    road.replaceChildren(...order.slice(1).map((_, i) => h('li', { class: i + 1 < at ? 'is-past' : i + 1 === at ? 'is-here' : null })));
    stage.replaceChildren(...children.flat().filter(Boolean));
    // The first screen stands as the page had it, now with its buttons: only
    // the steps after it fade in.
    if (at > 0) stage.classList.remove('is-still');
    stage.classList.toggle('is-question', at > 0 && at < order.indexOf('map'));
    // The first screen is the front door: the other ways in stand under it.
    panel.classList.toggle('is-door', at === 0);
    doors.hidden = at > 0;
    door.hidden = at <= 0;
    door.href = person() ? linkFor(person()) : answers.map ? builderLink({ ...blank(), homeland: answers.map.region }) : '#builder';
    const title = stage.querySelector('h2');
    title.tabIndex = -1;
    // The first screen can come after its tab was opened from the keyboard,
    // which goes on along the tabs from there.
    if (!document.activeElement.closest('[role=tablist]')) title.focus({ preventScroll: true });
    if (at > 0) panel.scrollIntoView({ block: 'start' });
  }
  const FIRST = 'At the crossroads', SECOND = 'Who is waiting', THIRD = 'Tonight';
  const say = r => (framed ? `“${r.prompt}”` : r.plain_prompt);
  // A line of the reveal, with the stranger or plainly.
  const line = key => d.reveal[framed ? key : `plain_${key}`];

  function start() {
    const f = framed ? d.frame.intro : d.frame.plain, resume = order.includes(reached);
    if (framed) showDrawing(crossroads, crossroads.dataset.drawing);
    show(FIRST, framed ? crossroads : null, h('h2', {}, f.title), md('p', { class: 'r-lede' }, f.text), h('div', { class: 'r-row' },
      resume ? h('button', { type: 'button', class: 'b-button r-go', onclick: () => go(reached) }, framed ? d.frame.resume : d.frame.plain_resume) : null,
      h('button', { type: 'button', class: resume ? 'b-button' : 'b-button r-go', onclick: () => { answers = {}; page = 0; chosen = null; reached = null; drawn = drawDilemmas(d, drawn ?? []); saw('reading', null); go(order[1]); } }, resume ? 'Start over' : f.begin),
      h('button', { type: 'button', class: 'b-button', onclick: () => { framed = !framed; keep(); draw(); } }, framed ? d.frame.skip : d.frame.restore)));
  }
  function symbols(i, step) {
    const r = d.symbols[i];
    show(FIRST, h('p', { class: 'r-count' }, `${i + 1} of ${d.symbols.length}`), h('h2', {}, say(r)), h('div', { class: 'r-symbols' }, r.options.map((o, index) =>
      h('button', { type: 'button', class: 'r-symbol', 'aria-label': `${o.name}: ${o.description}`, title: o.name, html: symbolSvg(o.id), onclick: () => { answers[step] = { index, weights: o.weights }; go(order[order.indexOf(step) + 1]); } }))));
  }
  function dilemma(i, step) {
    const q = d.dilemmas[drawn[i]], picture = pictureOf(q);
    show(FIRST, h('p', { class: 'r-count' }, `${i + 1} of ${asked(d)} · ${q.title}`), picture ? frameOf(picture) : null, md('h2', {}, q.scene), h('div', { class: 'r-picks' }, q.options.map((o, index) =>
      h('button', { type: 'button', class: 'r-pick', onclick: () => { answers[step] = { index, said: o.said, weights: o.weights }; go(order[order.indexOf(step) + 1]); } }, o.label, o.cost ? h('small', {}, o.cost) : null))));
  }
  function where() {
    const choose = region => { answers.map = { region }; page = 0; go('reveal'); };
    const name = h('p', { class: 'r-mapname', 'aria-hidden': 'true' }, '\u00a0');
    const art = h('div', { class: 'r-map', html: `<svg viewBox="${map.viewBox}" role="img" aria-label="The world in 1668, with a mark on each region"><path class="grid" d="${map.grid}"/><path class="land" d="${map.land}"/>${map.pins.map(p => `<circle cx="${p.x}" cy="${p.y}" r="11" data-region="${p.name.replace(/"/g, '&quot;')}"><title>${p.name}</title></circle>`).join('')}</svg>` });
    art.addEventListener('click', e => { const r = e.target.dataset?.region; if (r) choose(r); });
    art.addEventListener('pointerover', e => { name.textContent = e.target.dataset?.region ?? '\u00a0'; });
    const light = (region, on) => { art.querySelector(`[data-region="${CSS.escape(region)}"]`)?.classList.toggle('is-here', on); name.textContent = on ? region : '\u00a0'; };
    show(FIRST, h('h2', {}, framed ? `“${d.map.prompt}”` : d.map.plain_prompt), art, name, h('div', { class: 'r-regions' }, map.pins.map(p => h('button', { type: 'button', onclick: () => choose(p.name), onpointerenter: () => light(p.name, true), onpointerleave: () => light(p.name, false), onfocus: () => light(p.name, true), onblur: () => light(p.name, false) }, p.name))));
  }
  function reveal() {
    // Two people never share a name here, so whoever goes by the player's
    // stays home.
    const { name } = ownChoice(d, answers, []), all = pages(ranked(d, answers).filter(p => !goesBy(name, p))), shown = all[page % all.length];
    // The player's own character leads; it needs the rules, so it fills in
    // when they've loaded.
    const mine = h('article', { class: 'r-card r-mine', 'aria-busy': 'true' }, h('p', { role: 'status' }, 'Making your character…'));
    show(SECOND, h('h2', {}, line('title')), mine, h('h2', { class: 'r-others' }, line('others')), h('div', { class: 'r-cards' }, shown.map(p => {
      const because = why(d, p, answers);
      return h('article', { class: 'r-card' }, h('div', { class: 'r-head' }, sigil(p), h('div', {}, h('h3', {}, p.name), h('p', { class: 'r-from' }, p.region))), md('p', {}, p.line),
        h('p', {}, h('span', { class: 'r-label' }, 'To play'), h('span', { html: inline(p.play) })),
        // The scene and the reasons wait under the card, for whoever wants them.
        h('details', { class: 'r-more' }, h('summary', {}, 'More', h('span', { class: 'visually-hidden' }, ` about ${p.name}`)),
          md('p', { class: 'r-scene' }, p.scene), because.length ? h('p', {}, h('span', { class: 'r-label' }, 'Why you'), because.join('; ')) : null), md('p', { class: 'r-from' }, `${p.class}. ${p.class_note}`),
        h('div', { class: 'r-row' }, h('button', { type: 'button', class: 'b-button r-go', onclick: () => { chosen = p.id; saw('reading', p.build); go('tonight'); } }, 'This is me'), h('a', { href: linkFor(p) }, 'Change one thing')));
    })), all.length > 1 ? h('p', {}, h('button', { type: 'button', class: 'b-button', onclick: () => { page = (page + 1) % all.length; keep(); draw(); } }, line('more'))) : null);
    yours(mine);
  }
  async function yours(card) {
    let o;
    try { o = await ownPerson(); } catch (err) { card.replaceChildren(h('p', { role: 'status' }, `The rules didn’t load (${err.message}); reload the page to try again.`)); card.removeAttribute('aria-busy'); return; }
    if (!card.isConnected) return;
    const did = deeds(d, o.traits, answers), picture = pictureFor(d, pictures.questions, o.traits, drawn, answers), link = linkFor(o);
    door.href = link;
    card.removeAttribute('aria-busy');
    card.replaceChildren(...[picture ? frameOf(picture) : null, h('div', { class: 'r-words' }, h('div', { class: 'r-head' }, sigil(o), h('div', {}, h('h3', {}, o.name), h('p', { class: 'r-from' }, `${o.people}, ${o.region}`))),
      // Told in the order they were asked.
      md('p', { class: 'r-did' }, [...did].sort().map(step => sentence(answers[step].said)).join(' ')),
      h('p', { class: 'r-did' }, h('strong', {}, `So you’re a ${o.class}.`), ` ${o.line}`),
      h('p', {}, h('span', { class: 'r-label' }, 'A door that opens'), h('span', { html: inline(o.background.door) })), h('p', {}, h('span', { class: 'r-label' }, 'What you owe'), h('span', { html: inline(o.background.debt) })),
      h('div', { class: 'r-row' }, h('button', { type: 'button', class: 'b-button r-go', onclick: () => { chosen = OWN; saw('reading', o.build); go('tonight'); } }, 'This is me'), h('a', { href: link, onclick: () => saw('reading', o.build) }, 'Change one thing')))].filter(Boolean));
  }
  // The phone's own share sheet where there is one, the clipboard where there
  // isn't, and the words to copy by hand where that's refused.
  async function send(p, status) {
    const text = `I sat down at the crossroads and got up as ${p.name}, a ${p.class}. Who are you?`, url = new URL(`/euphonia/${ROUTE}`, location.origin).href;
    if (navigator.share) { try { await navigator.share({ text, url }); } catch { /* they closed it */ } return; }
    try { await navigator.clipboard.writeText(`${text} ${url}`); status.textContent = 'Link copied.'; } catch { status.textContent = `Copy this link: ${url}`; }
  }
  async function sheet() {
    const own = chosen === OWN, name = own ? ownChoice(d, answers, []).name : person().name;
    show(THIRD, h('h2', {}, name), h('p', { role: 'status' }, 'Opening the sheet…'));
    let p;
    try {
      await loadRules();
      p = own ? await ownPerson() : person();
    } catch (err) { stage.replaceChildren(h('h2', {}, name), h('p', { role: 'status' }, `The rules didn’t load (${err.message}); reload the page to try again.`)); return; }
    if (location.hash !== `${ROUTE}-tonight`) return;
    const build = p.build, built = rules.character(rules.book, build), n = tonight(built), id = `reading-${p.id}`, sig = p.signature;
    const most = usesOf(sig, built), ctx = { maxHp: n.hp, uses: most, signature: sig }, resting = most !== null && (sig.per === 'short rest' || sig.back);
    if (!saves.list().some(c => c.id === id)) saves.put(id, p.name, encode(build));
    let play = saves.play(id) ?? freshPlay(n.hp, most);
    const taught = new Set(), result = h('div', { class: 'r-result', 'aria-live': 'polite' }, md('p', {}, sig.line));
    const hp = h('output', {}), uses = h('small', {}), trick = h('button', { type: 'button', onclick: () => { update('signature'); tell(sig.line, 'signature'); } }, sig.name, uses);
    const paint = () => { hp.textContent = `${play.hp} / ${n.hp}`; uses.textContent = most === null ? paceOf(sig) : `${'●'.repeat(play.uses)}${'○'.repeat(most - play.uses)} ${sig.back ? `${sig.back.replace('one', 'one back')}` : `until a ${sig.per}`}`; trick.disabled = most !== null && !play.uses; };
    const update = what => { play = act(play, ctx, what); saves.setPlay(id, play); paint(); };
    // At this level only a 19 joins the 20, and only for a Champion.
    const widened = n.attack.criticalFrom < 20, lessons = { ...d.teach, attack: `${d.teach.attack}${widened ? ` A ${n.attack.criticalFrom} is a Critical Hit too, if it hits.` : ''}` };
    // A result, with the book's line about it the first time it comes up.
    const tell = (text, lesson, strong) => { result.replaceChildren(...[h('p', {}, strong ? h('strong', {}, strong) : null, strong ? ' ' : null, h('span', { html: inline(text) })), lesson && !taught.has(lesson) ? md('p', { class: 'r-from' }, lessons[lesson]) : null].filter(Boolean)); if (lesson) taught.add(lesson); };
    // The die's two ends settle an attack themselves, whatever is added. A
    // Critical Hit on less than a 20 still has to land.
    const attack = () => {
      const r = roll(20), twice = critical(n.attack.damage);
      const comes = { 20: `**Critical Hit:** ${twice}.`, 1: 'It misses.' }[r] ?? (r >= n.attack.criticalFrom ? `**Critical Hit** if it lands: ${twice}.` : `${n.attack.damage} if it lands.`);
      tell(`to hit: ${r} on the die, ${signed(n.attack.bonus)}. ${comes}`, 'attack', String(r + n.attack.bonus));
    };
    const attempt = t => { const r = roll(20); tell(`${r} on the die, ${signed(t.bonus)}.`, 'try', String(r + t.bonus)); };
    const sent = h('span', { role: 'status' });
    const small = (text, onclick, name) => h('button', { type: 'button', class: 'b-button', 'aria-label': name, onclick }, text);
    stage.replaceChildren(h('article', { class: 'r-sheet' }, h('div', { class: 'r-side' },
      h('div', { class: 'r-top' }, sigil(p), h('div', {}, h('h2', { tabindex: '-1' }, p.name), md('p', { class: 'r-from' }, p.line))),
      h('div', {}, h('span', { class: 'r-label' }, 'Hit Points'), h('div', { class: 'r-hp' }, small('−', () => update('hurt'), 'Lose 1 Hit Point'), hp, small('+', () => update('heal'), 'Regain 1 Hit Point'),
        resting ? small('Short Rest', () => { update('short'); tell(d.teach.short); }) : null, small('Long Rest', () => { update('long'); tell(d.teach.long); }))),
      result), h('div', { class: 'r-side' },
      h('div', {}, h('span', { class: 'r-label' }, 'On your turn'), h('div', { class: 'r-acts' }, h('button', { type: 'button', onclick: attack }, 'Attack', h('small', {}, n.attack.name)), trick,
        h('button', { type: 'button', onclick: () => tell(`You can go up to ${n.speed} feet.`) }, 'Move', h('small', {}, `${n.speed} feet`)), h('button', { type: 'button', onclick: () => tell(d.teach.help) }, 'Help', h('small', { html: inline(d.teach.help_short) })))),
      h('div', {}, h('span', { class: 'r-label' }, 'If you try'), h('div', { class: 'r-acts' }, n.tries.map(t => h('button', { type: 'button', onclick: () => attempt(t) }, d.tries[t.ability], h('small', {}, `${t.ability} ${signed(t.bonus)}`)))))),
      h('details', {}, h('summary', {}, 'The full sheet'), h('p', {}, `Armor Class ${n.ac} · Initiative ${signed(n.initiative)} · ${Object.entries(n.mods).map(([a, m]) => `${a.slice(0, 3)} ${signed(m)}`).join(' · ')}`), p.sheet ? h('p', {}, h('a', { href: p.sheet, class: 'sheet-link' }, 'Who you could become')) : null),
      h('p', { class: 'r-from' }, `${saves.ok ? 'Saved on this device.' : 'This browser can’t save, so this sheet resets when you close it.'}`),
      h('div', { class: 'r-next' }, h('a', { href: panel.dataset.firstLook }, 'Two evenings with friends'), h('button', { type: 'button', class: 'r-link', onclick: () => send(p, sent) }, 'Send this to a friend'), h('a', { href: linkFor(p) }, 'Change one thing'), sent)));
    paint();
    stage.querySelector('h2').focus({ preventScroll: true });
  }
  function draw() {
    if (!location.hash.startsWith(ROUTE)) return;
    const step = location.hash.slice(ROUTE.length + 1) || 'start', at = order.indexOf(step);
    const missing = order.slice(1, Math.max(at, 1)).filter(s => /^[sd]\d/.test(s) && answers[s]?.index === undefined);
    if (at < 0 || missing.length || (at > 0 && drawn?.length !== asked(d)) || (at > order.indexOf('map') && !answers.map) || (step === 'tonight' && !person() && chosen !== OWN)) { go('start'); return; }
    if (step !== 'start' && step !== reached) { reached = step; keep(); }
    if (step === 'start') start();
    else if (step[0] === 's') symbols(+step.slice(1) - 1, step);
    else if (step[0] === 'd') dilemma(+step.slice(1) - 1, step);
    else if (step === 'map') where();
    else if (step === 'reveal') reveal();
    else sheet();
    // The next question's picture comes while this one is being answered.
    const next = /^d(\d+)$/.exec(order[at + 1])?.[1], coming = next && drawn && pictureOf(d.dilemmas[drawn[next - 1]]);
    if (coming) fetchDrawing(`reading/${coming.file}`);
  }
  addEventListener('hashchange', draw);
  draw();
}
