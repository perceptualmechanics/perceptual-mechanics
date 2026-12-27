// The rooftop: A First Look's opening game, played on the page. Every screen is
// in the page already (scripts/rooftop.js), with the book's words and numbers;
// this shows the one the address names (#rooftop, #rooftop-3, #rooftop-next),
// so a choice is a link and the Back button takes it back, and it rolls the
// die, does the sum and says what came of it.
import { fill, inline } from './euphonia.markdown.js';
import words from './euphonia.rooftop.words.json';

const roll = sides => 1 + Math.floor(Math.random() * sides);
const say = (el, line, values = {}) => { el.innerHTML = inline(fill(line, values)); };
// The die turns over this many times, this far apart, before it lands.
const TURNS = 9, TURN_MS = 55;
// How long she hangs across the moon once the die has landed, before she does.
const HANG_MS = 650;
// The scenes that have her in the air.
const FLYING = ['chase', 'leap', 'run'];
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');

// `drawing` is the picture on its way, which euphonia.tabs.js asks for beside
// this file. Resolves once it is up.
export function initRooftop(panel, drawing) {
  const top = panel.closest('.euphonia-top'), picture = panel.querySelector('.roof-picture');
  const screens = [...panel.querySelectorAll('.roof-screen')], rules = JSON.parse(panel.dataset.rules);
  const find = () => screens.find(s => s.dataset.at === location.hash.slice(1));
  let waiting = 0;
  const still = () => lessMotion.matches || top.classList.contains('motion-paused');
  function scene(name) {
    picture.classList.toggle('is-landing', FLYING.includes(picture.dataset.scene) && !FLYING.includes(name));
    picture.dataset.scene = name;
  }

  // One screen's die: `next` is what its next press does with the roll. A die
  // with nothing to roll for keeps its place in the tab order, so whoever
  // pressed it isn't dropped at the top of the page.
  function dieOf(screen, pressed = () => {}) {
    const die = screen.querySelector('.roof-die'), face = die.querySelector('span');
    let next = null;
    const ready = then => { next = then; die.setAttribute('aria-disabled', String(!then)); if (then) face.textContent = words.die.face; };
    die.onclick = () => {
      if (!next) return;
      const then = next, rolled = roll(20);
      ready(null);
      pressed();
      let turns = still() ? 0 : TURNS;
      const turn = () => {
        face.textContent = turns ? roll(20) : rolled;
        if (turns--) waiting = setTimeout(turn, TURN_MS);
        else then(rolled);
      };
      turn();
    };
    return { ready };
  }
  const parts = screen => ({ rule: screen.querySelector('.roof-rule'), said: screen.querySelector('.roof-said'), after: screen.querySelector('.roof-after') });
  // What a turn of the story leads to, brought into view if it is under the fold.
  function follow(screen, on) {
    const { after } = parts(screen);
    after.replaceChildren(screen.querySelector(`template[data-on=${on}]`).content.cloneNode(true));
    after.scrollIntoView({ block: 'nearest' });
  }

  function startCheck(screen) {
    const { add, need } = rules[screen.dataset.at], { said } = parts(screen);
    const leaps = 'leap' in screen.dataset;
    dieOf(screen, () => { if (leaps) scene('leap'); }).ready(n => {
      say(said, words.rolled, { n, add, total: n + add, need });
      follow(screen, n + add >= need ? 'made' : 'missed');
      if (!leaps) return;
      // She lands where the next choice finds her.
      const next = parts(screen).after.querySelector('.roof-choice').hash.slice(1), land = () => scene(screens.find(s => s.dataset.at === next).dataset.scene);
      if (still()) land(); else waiting = setTimeout(land, HANG_MS);
    });
  }

  function startFight(screen) {
    const { you, him } = rules, { rule, said, after } = parts(screen), die = dieOf(screen), lines = words.fight;
    const left = { you: you.hp, him: him.hp }, hp = screen.querySelector('.roof-hp');
    const score = () => { hp.replaceChildren(...['you', 'him'].map(who => { const s = document.createElement('span'); say(s, lines[who], { hp: Math.max(0, left[who]) }); return s; })); };
    // One side's blow: the roll against the other's Armor Class, and the harm.
    const blow = (from, to, n, hit, miss) => {
      const total = n + from.hit, harm = roll(from.die) + from.harm, lands = total >= to.ac;
      say(said, lands ? hit : miss, { n, add: from.hit, total, harm });
      return lands ? harm : 0;
    };
    const over = (line, on) => { say(rule, line); follow(screen, on); };
    function yours() {
      die.ready(n => {
        after.replaceChildren();
        left.him -= blow(you, him, n, lines.youHit, lines.youMiss);
        score();
        if (left.him > 0) return his();
        picture.dataset.down = '';
        over(lines.youWon, 'won');
      });
      say(rule, lines.yourTurn, { add: you.hit, need: him.ac });
      follow(screen, 'run');
    }
    function his() {
      die.ready(n => {
        left.you -= blow(him, you, n, lines.heHits, lines.heMisses);
        score();
        if (left.you > 0) yours(); else over(lines.youLost, 'lost');
      });
      say(rule, lines.hisTurn, { add: him.hit, need: you.ac });
    }
    score();
    if (screen.dataset.at === 'rooftop-3-ambush') { say(said, lines.surprise); return yours(); }
    say(rule, lines.first, { you: you.first, him: him.first });
    die.ready(n => {
      const mine = n + you.first, theirs = roll(20) + him.first, first = mine >= theirs;
      say(said, first ? lines.youFirst : lines.himFirst, { you: mine, him: theirs });
      if (first) yours(); else his();
    });
  }

  function show(screen, { focus = false } = {}) {
    clearTimeout(waiting);
    for (const s of screens) s.hidden = s !== screen;
    // Whoever was brought down stays down: the man in the next scene is the
    // other one, so he is there already and doesn't get up and cross to it.
    picture.classList.toggle('is-another', 'down' in picture.dataset);
    delete picture.dataset.down;
    scene(screen.dataset.scene);
    if (screen.querySelector('.roof-die')) {
      const { said, after } = parts(screen);
      said.replaceChildren();
      after.replaceChildren();
      if (screen.querySelector('.roof-hp')) startFight(screen); else startCheck(screen);
    }
    if (!focus) return;
    screen.querySelector('h2').focus({ preventScroll: true });
    if (panel.getBoundingClientRect().top < 0) panel.scrollIntoView({ block: 'start' });
  }
  addEventListener('hashchange', () => { const screen = find(); if (screen) show(screen, { focus: true }); });
  show(find() ?? screens[0]);
  return drawing.then(svg => { picture.innerHTML = svg; });
}
