// The rooftop: A First Look's opening game, played on the page. Every screen is
// in the page already (scripts/rooftop.js), with the book's words and numbers;
// this shows the one the address names (#rooftop, #rooftop-3, #rooftop-next),
// so a choice is a link and the Back button takes it back, and it rolls the
// die, does the sum and says what came of it.
import { fill, inline } from './euphonia.markdown.js';
import words from './euphonia.rooftop.words.json';

const roll = sides => 1 + Math.floor(Math.random() * sides);
// A line, or several each on its own, with its {names} filled in.
const say = (el, line, values = {}) => { el.innerHTML = [line].flat().map(l => inline(fill(l, values))).join('<br>'); };
// The die turns over this many times, this far apart, before it lands.
const TURNS = 9, TURN_MS = 55;
// How long she hangs across the moon once the die has landed, before she does:
// at least this, and until her leap has brought her there.
const HANG_MS = 650;
// The scenes that have her in the air.
const FLYING = ['chase', 'leap', 'run'];
// Which side of the canal the man in the beak is on: hers in one scene, over it
// in the elf's, where he is seen to jump, and his own in the rest.
const sideOf = scene => ({ cross: 'hers', elf: 'canal' }[scene] ?? 'his');
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');

// The picture comes beside this file (euphonia.tabs.js), and the scenes are set
// on its frame whether or not it has.
export function initRooftop(panel) {
  const top = panel.closest('.euphonia-top'), picture = panel.querySelector('.roof-picture');
  const screens = [...panel.querySelectorAll('.roof-screen')], rules = JSON.parse(panel.dataset.rules);
  // The two ends of the die, and the lines a roll is told in: one for the die
  // itself where it lands on an end, then what came of it. A line is named for
  // whose roll it is and what it says (youBest, youHits).
  const end = n => (n === rules.die.best ? 'Best' : n === rules.die.worst ? 'Worst' : '');
  const told = (lines, whose, n, came) => (end(n) ? [lines[whose + end(n)], lines[whose + came]] : [lines[whose + came]]);
  const find = () => screens.find(s => s.dataset.at === location.hash.slice(1));
  let waiting = 0;
  const still = () => lessMotion.matches || top.classList.contains('motion-paused');
  function scene(name) {
    picture.classList.toggle('is-landing', FLYING.includes(picture.dataset.scene) && !FLYING.includes(name));
    // He is there already, and isn't seen to cross to it, where he changes
    // sides without the jump, and where the man in this scene is the other one
    // (whoever was brought down stays down).
    picture.classList.toggle('is-there', 'down' in picture.dataset || (name !== 'elf' && sideOf(name) !== sideOf(picture.dataset.scene)));
    delete picture.dataset.down;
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
      delete die.dataset.end;
      pressed();
      let turns = still() ? 0 : TURNS;
      const turn = () => {
        face.textContent = turns ? roll(20) : rolled;
        if (turns--) waiting = setTimeout(turn, TURN_MS);
        else then(rolled);
      };
      turn();
    };
    // A roll that an end of the die says something about shows it for a moment.
    const mark = n => { if (end(n)) die.dataset.end = end(n); };
    return { ready, mark };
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
    const die = dieOf(screen, () => { if (leaps) scene('leap'); });
    die.ready(n => {
      const made = n + add >= need;
      die.mark(n);
      say(said, told(words.rolled, 'check', n, made ? 'Made' : 'Missed'), { n, add, total: n + add, need });
      follow(screen, made ? 'made' : 'missed');
      if (!leaps) return;
      // She lands where the next choice finds her, or hangs where she fell short.
      const next = parts(screen).after.querySelector('.roof-choice').hash.slice(1), land = () => scene(made ? screens.find(s => s.dataset.at === next).dataset.scene : screen.dataset.leap);
      // On a machine slow to draw, the leap can still be under way by then.
      const you = picture.querySelector('.roof-you'), leapLeft = () => Math.max(0, ...you.getAnimations().map(a => a.effect.getComputedTiming().endTime - a.currentTime));
      const arrive = () => { const left = leapLeft(); if (left) waiting = setTimeout(arrive, left); else land(); };
      if (still()) land(); else waiting = setTimeout(arrive, HANG_MS);
    });
  }

  function startFight(screen) {
    const { you, him } = rules, { rule, said, after } = parts(screen), die = dieOf(screen), lines = words.fight;
    const left = { you: you.hp, him: him.hp }, hp = screen.querySelector('.roof-hp');
    const score = () => { hp.replaceChildren(...['you', 'him'].map(who => { const s = document.createElement('span'); say(s, lines[who], { hp: Math.max(0, left[who]) }); return s; })); };
    // One side's blow: the roll against the other's Armor Class, unless the
    // die itself settles it, and the harm. `whose` begins its lines' names; the
    // line for a blow the die itself spoils says all there is to say.
    const blow = (from, to, n, whose) => {
      const total = n + from.hit, best = n === rules.die.best, worst = n === rules.die.worst, lands = best || (!worst && total >= to.ac);
      let harm = from.harm;
      for (let dice = best ? rules.die.critical : 1; dice--;) harm += roll(from.die);
      die.mark(n);
      say(said, worst ? lines[whose + end(n)] : told(lines, whose, n, lands ? 'Hits' : 'Misses'), { n, add: from.hit, total, harm });
      return lands ? harm : 0;
    };
    const over = (line, on) => { say(rule, line); follow(screen, on); };
    function yours() {
      die.ready(n => {
        after.replaceChildren();
        left.him -= blow(you, him, n, 'you');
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
        left.you -= blow(him, you, n, 'he');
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
    const back = !screen.hidden;
    for (const s of screens) s.hidden = s !== screen;
    scene(screen.dataset.scene);
    if (screen.querySelector('.roof-die')) {
      const { said, after } = parts(screen);
      said.replaceChildren();
      after.replaceChildren();
      if (screen.querySelector('.roof-hp')) startFight(screen); else startCheck(screen);
    }
    if (!focus) return;
    screen.querySelector('h2').focus({ preventScroll: true });
    // Back from another tab finds the screen it left, and its place on it.
    if (back) return;
    if (panel.getBoundingClientRect().top < 0) panel.scrollIntoView({ block: 'start' });
  }
  addEventListener('hashchange', () => { const screen = find(); if (screen) show(screen, { focus: true }); });
  show(find() ?? screens[0]);
}
