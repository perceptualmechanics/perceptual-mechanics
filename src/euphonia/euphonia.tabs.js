// The tabs over /euphonia/: the rooftop first, then the Reading, once the book
// exports it, the map, the character builder and the books' shelf. The address
// says which is open (#builder; #books; #reading and #rooftop and their steps;
// the books tab has the classes too, #classes and a page for each; any other
// address is the map's, a region's chapter included),
// so a link to any of them opens it. /euphonia/ alone opens on the rooftop, or
// where a return left off (euphonia.door.js). Their code loads when the tab
// first opens.
// The globe starts at once, unless the page opens on the rooftop or the
// Reading: then it waits for that one's first screen, or for its own tab,
// whichever comes first. Its world, borders and relief, and the parsing of
// them, took a slow phone's line and thread from what the visitor came for.
import './euphonia.newer.js';
import { LAST, landing, framed } from './euphonia.door.js';
import { initMap } from './euphonia.map.js';
import { decode } from './euphonia.build.js';
import { openSaves } from './euphonia.saves.js';
import { brought } from './euphonia.address.js';
import { saw } from './euphonia.seer.js';
import { didntLoad, json } from './euphonia.load.js';
import { showDrawing } from './euphonia.drawing.js';
import { initBooks, isBooks } from './euphonia.classes.js';

// The Reading's file, fetched beside its code rather than after it: one after
// the other, they were most of a first visit's wait for the crossroads. The
// glob is eager, so the address is in this module, not a chunk of its own,
// and finds nothing where the book has no Reading.
const [readingFile] = Object.values(import.meta.glob('./euphonia.reading.json', { query: '?url', import: 'default', eager: true }));

function initTabs(list) {
  const tabs = [...list.querySelectorAll('[role=tab]')];
  const panels = tabs.map(t => document.getElementById(t.getAttribute('aria-controls')));
  const top = list.closest('.euphonia-top');
  // Each tab's name, which is its address too (#builder) but for the map's,
  // which is the globe's (#globe): the bare address is the front door's.
  // The Reading and the rooftop have steps, each with an address of its own
  // (#reading-s1, #rooftop-3).
  const names = tabs.map(t => t.id.replace('tab-', ''));
  const [mapTab, readingTab, rooftopTab, builderTab, booksTab] = ['map', 'reading', 'rooftop', 'builder', 'books'].map(n => names.indexOf(n));
  // With the tabs running, the map's stage is a tab's panel, not a region of
  // its own.
  const map = panels[mapTab];
  map.setAttribute('role', 'tabpanel');
  map.removeAttribute('aria-label');
  map.setAttribute('aria-labelledby', tabs[mapTab].id);

  const fromAddress = () => {
    const name = location.hash.slice(1);
    if (isBooks(name)) return booksTab;
    const i = names.findIndex(n => n !== 'map' && (name === n || name.startsWith(`${n}-`)));
    return i < 0 ? mapTab : i;
  };
  // Whether the address is of something in the colophon, under every tab.
  const inFoot = () => Boolean(document.getElementById(location.hash.slice(1))?.closest('.euphonia-foot'));
  let builder = null, reading = null, rooftop = null, globe = null, open = -1;
  // The address each tab was left at, which is where it comes back to: the
  // step the Reading or the rooftop had reached, the class being read. The
  // map's chapters close
  // behind it, so it comes back to the globe.
  const leftAt = names.map(n => (n === 'map' ? '#globe' : `#${n}`));
  const showBooks = initBooks(panels[booksTab]);
  const instead = (place, what) => err => {
    place.removeAttribute('aria-busy');
    place.replaceChildren(didntLoad(what, err));
  };
  const startGlobe = () => { globe ??= initMap(map).catch(instead(map.querySelector('.map-globe'), 'The globe')); };
  // Contents is a page of the globe's panel. Pressed over another tab it turns
  // to the globe, whose own code then opens it, by the press or, still loading,
  // by the address. Put away with nothing chosen, it goes back to that tab as
  // it stood: neither is a step in the history, so nothing there starts again.
  const contents = top.querySelector('.map-contents-open'), menu = top.querySelector('.euphonia-menu-open');
  let over = null;
  contents.addEventListener('click', () => {
    if (open === mapTab) { over = null; return; }
    const from = { tab: open, down: scrollY };
    select(mapTab);
    history.replaceState(history.state, '', '#contents');
    over = from;
  });
  document.addEventListener('euphonia:contents-closed', e => {
    if (over && e.detail.unused) {
      const { tab, down } = over;
      select(tab, { returned: true });
      scrollTo(0, down);
    }
    // On a phone the button is folded into Menu.
    (contents.checkVisibility() ? contents : menu).focus({ preventScroll: true });
  });
  // The character the builder holds.
  const built = () => { const code = openSaves().shown(); return code ? decode(code) : null; };
  function select(i, { focus = false, record = true, followed = false, returned = false } = {}) {
    const within = open === i;
    // Leaving the builder, the map learns whether a Revelator stands in it.
    if (open === builderTab && i !== builderTab) saw('builder', built());
    open = i;
    over = null;
    tabs.forEach((t, k) => {
      t.setAttribute('aria-selected', String(k === i));
      t.tabIndex = k === i ? 0 : -1;
      panels[k].hidden = k !== i;
    });
    const isBuilder = i === builderTab, isReading = i === readingTab;
    top.classList.toggle('is-builder', i !== mapTab);
    // Over the globe it waits for the globe to be drawn.
    contents.hidden = i === mapTab && !map.classList.contains('is-drawn');
    // The sheet is what prints while the builder is open.
    document.documentElement.dataset.tab = names[i];
    if (focus) tabs[i].focus();
    if (record) history.replaceState(history.state, '', `${location.pathname}${leftAt[i]}`);
    if (i !== mapTab) leftAt[i] = location.hash;
    if (i === mapTab) startGlobe();
    if (i === booksTab) showBooks(location.hash.slice(1), { followed, within, returned });
    if (isBuilder && !builder) builder = import('./euphonia.builder.js').then(m => m.initBuilder(panels[i])).catch(instead(panels[i], 'The character builder'));
    if (isReading && !reading) {
      // Before the panel's first paint, so no one sees the other opening first.
      const shown = framed() ? 'intro' : 'plain';
      for (const el of panels[i].querySelectorAll('.r-stage [data-frame]')) el.hidden = el.dataset.frame !== shown;
      // The first screen's picture, unless this is a later step or the plain opening.
      const picture = panels[i].querySelector('.r-picture');
      if (location.hash === '#reading' && framed()) showDrawing(picture, picture.dataset.drawing);
      else picture.hidden = true;
      reading = Promise.all([import('./euphonia.reading.ui.js'), json(readingFile)]).then(([m, file]) => m.initReading(panels[i], file)).catch(instead(panels[i], 'The Reading'));
    }
    if (i === rooftopTab && !rooftop) {
      // Asked for beside the game's code rather than after it. Without it the
      // game is all there but the picture.
      const drawn = showDrawing(panels[i].querySelector('.roof-picture'), 'euphonia.rooftop.svg');
      rooftop = import('./euphonia.rooftop.js').then(m => { m.initRooftop(panels[i]); return drawn; }).catch(instead(panels[i], 'The rooftop'));
    }
    // Where to come back to; the colophon, down the page, is no place to open.
    try { if (!inFoot()) localStorage.setItem(LAST, location.hash); } catch { /* no storage: every visit is a first */ }
  }

  list.addEventListener('click', e => {
    const i = tabs.indexOf(e.target.closest('[role=tab]'));
    if (i >= 0) select(i);
  });
  list.addEventListener('keydown', e => {
    const i = tabs.indexOf(document.activeElement);
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (i < 0 || to === undefined) return;
    e.preventDefault();
    select((to + tabs.length) % tabs.length, { focus: true });
  });
  // Every place in the history the page has shown is marked, so one without the
  // mark was come to by a link, and one with it by Back or Forward. The mark is
  // its key in `places`, how far down the reader left each. The browser keeps
  // that too, but gives it back while the tab they are leaving still shows, and
  // no further down than that one goes; it is all there is after a reload.
  const places = new Map();
  let shown = null, down = scrollY;
  addEventListener('scroll', () => { down = scrollY; }, { passive: true });
  const isNew = () => {
    const known = history.state?.shown;
    if (!known) history.replaceState({ ...history.state, shown: crypto.randomUUID() }, '');
    shown = history.state.shown;
    return !known;
  };
  // A link within the page to the builder, or back to the map's chapters. One
  // that opens another tab opens it at the top, not as far down as the last
  // was scrolled; Back returns to the reader's place.
  addEventListener('hashchange', () => {
    // The browser may have scrolled already, but says so only with the next frame.
    places.set(shown, down);
    const left = open, linked = isNew();
    select(fromAddress(), { record: false, followed: true, returned: !linked });
    if (open === left) return;
    if (!linked && places.has(shown)) scrollTo(0, places.get(shown));
    else if (linked && !inFoot()) scrollTo(0, 0);
  });

  list.hidden = false;
  let last = null;
  try { last = localStorage.getItem(LAST); } catch { /* as above */ }
  const door = landing({ hash: location.hash, search: brought.toString(), last });
  if (door) history.replaceState(history.state, '', `${location.pathname}${door}`);
  isNew();
  select(fromAddress(), { record: false });
  const first = { [readingTab]: reading, [rooftopTab]: rooftop }[open];
  if (first) first.then(startGlobe, startGlobe);
  else startGlobe();
}

const list = document.querySelector('.euphonia-tabs');
if (list) initTabs(list);

// On a phone the bar's buttons fold behind one: Menu opens them below the
// bar and closes again on Escape, on a click elsewhere, or once one of them
// has done its work. Wider, the button stays hidden by the CSS and the bar
// shows them all; without script it shows them all at any width.
function initMenu(bar) {
  const open = bar.querySelector('.euphonia-menu-open');
  const aside = bar.querySelector('.euphonia-aside');
  if (!open || !aside) return;
  const set = expanded => {
    open.setAttribute('aria-expanded', String(expanded));
    bar.classList.toggle('menu-open', expanded);
  };
  open.addEventListener('click', () => set(open.getAttribute('aria-expanded') !== 'true'));
  aside.addEventListener('click', e => { if (e.target.closest('button, a')) set(false); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && bar.classList.contains('menu-open')) { set(false); open.focus(); }
  });
  document.addEventListener('click', e => { if (!bar.contains(e.target)) set(false); });
  bar.classList.add('has-menu');
  open.hidden = false;
}

const bar = document.querySelector('.euphonia-bar');
if (bar) initMenu(bar);

// A phone's keyboard comes up over the page: the window keeps its height and
// what shows of it (the visual viewport, whatever the zoom) loses the
// keyboard's. The tabs' bar would sit on the keyboard, or on the field being
// typed in, so it goes while one is up. A browser's own toolbars come and go
// by less than this, and no keyboard is shorter.
const KEYBOARD_PX = 150;
if (list && window.visualViewport) {
  const measure = () => document.documentElement.classList.toggle('has-keyboard', document.documentElement.clientHeight - visualViewport.height * visualViewport.scale > KEYBOARD_PX);
  visualViewport.addEventListener('resize', measure);
}
