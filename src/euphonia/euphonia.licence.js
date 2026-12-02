// The footer's licences, folded behind their Licence line (euphonia-page.js),
// open when the address names one of them (the welcome's link to the ORC
// Notice) and for a print, which carries them in full, then fold again.
const fold = document.querySelector('footer.legal details.licence');
if (fold) {
  // Folded, the named heading had no place to scroll to; open, it has.
  const named = () => {
    const id = location.hash.slice(1), target = id && fold.querySelector(`#${CSS.escape(id)}`);
    if (!target) return;
    fold.open = true;
    target.scrollIntoView();
  };
  addEventListener('hashchange', named);
  named();
  let wasOpen = false;
  addEventListener('beforeprint', () => { wasOpen = fold.open; fold.open = true; });
  addEventListener('afterprint', () => { fold.open = wasOpen; });
}
