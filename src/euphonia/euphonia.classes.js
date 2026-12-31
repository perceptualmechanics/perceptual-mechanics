// The books tab's views, one shown at a time: the shelf (#books), the classes
// (#classes) and each class's page (#class-counsellor …). The shelf is in the
// page; the rest (scripts/euphonia-classes.js) come when the tab first opens.
const SHELF = 'books', LIST = 'classes';

// Whether an address is the books tab's.
export const isBooks = name => name === SHELF || name === LIST || name.startsWith('class-');

export function initBooks(panel) {
  const shelf = panel.querySelector(`[data-view=${SHELF}]`);
  const status = Object.assign(document.createElement('p'), { className: 'class-status', role: 'status' });
  panel.append(status);
  let at = shelf, wanted = null, coming = null;
  const named = name => panel.querySelector(`[data-view="${CSS.escape(name)}"]`);
  const fetchClasses = () => {
    coming ??= import('virtual:euphonia-classes').then(m => status.insertAdjacentHTML('beforebegin', m.default));
    // A reader still on the shelf hasn't asked for them; one who goes on to
    // them is told, below.
    coming.catch(() => {});
    return coming;
  };
  const showOnly = view => { for (const v of panel.querySelectorAll('[data-view]')) v.hidden = v !== view; };

  // `followed`: a link or Back brought the reader here, and not the tab.
  // `within`: from another of these views. A step back out lands on the card
  // it left by; any other lands on the title, at the top. `returned`: by Back
  // or Forward, when from another tab the reader's place comes back with it.
  return async (name, { followed, within, returned }) => {
    wanted = name;
    const classes = fetchClasses();
    status.textContent = '';
    if (name !== SHELF && !named(LIST)) {
      showOnly(null);
      status.textContent = 'Opening the classes…';
      try { await classes; } catch { status.textContent = 'The classes didn’t load. Reload the page to try again.'; return; }
      if (wanted !== name) return;
      status.textContent = '';
    }
    const from = at;
    at = named(name) ?? named(LIST);
    showOnly(at);
    if (!followed || (within ? from === at : returned)) return;
    const card = within && at.querySelector(`:not(.class-back) > a[href="#${from.dataset.view}"]`);
    if (card) {
      card.focus({ preventScroll: true });
      card.scrollIntoView({ block: 'center' });
      return;
    }
    scrollTo(0, 0);
    at.querySelector('h2[tabindex]')?.focus({ preventScroll: true });
  };
}
