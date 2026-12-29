// Where the Globe's panel puts a fold, for the tests that follow a link to one.

// Where a fold has landed after a link or an address: open (and every fold
// around it), in the panel's view, clear of the panel's top bar, focused, and
// the people it names. `id` is the fold's id, e.g. 'place-europe-venice'.
export const landing = (page, id) => page.evaluate(id => {
  const f = document.querySelector(`.map-panel-content #${id}`), panel = document.querySelector('.map-panel');
  if (!f) return null;
  let opens = true;
  for (let d = f; d; d = d.parentElement.closest('details')) opens &&= d.open;
  const fr = f.getBoundingClientRect(), pr = panel.getBoundingClientRect();
  return {
    region: document.querySelector('.map-panel-title').textContent,
    opens,
    inView: fr.top >= pr.top - 1 && fr.top < pr.bottom - 40,
    clearOfBar: document.querySelector('.map-panel-bar').getBoundingClientRect().bottom <= f.querySelector('summary').getBoundingClientRect().top + 0.5,
    focused: document.activeElement === f.querySelector('summary'),
    people: [...f.querySelectorAll(':scope > p > strong > .map-person')].map(b => b.firstChild.textContent),
  };
}, id);
// Wait until a fold's heading has focus: that's the page saying "I've arrived".
export const arrived = (page, id) => page.waitForFunction(id => document.activeElement === document.querySelector(`.map-panel-content #${id} > summary`), {}, id);
