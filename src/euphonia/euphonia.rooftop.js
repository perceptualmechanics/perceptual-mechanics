// The rooftop: A First Look's opening game, played on the page. Every word of
// it is in the page already (euphonia-page.js), one section to a step; this
// shows the step the address names (#rooftop, #rooftop-3, #rooftop-next), so a
// choice is a link and the Back button takes it back. The dice are for a
// reader with none in reach: they roll, and the sum is the reader's to do.
export function initRooftop(panel) {
  const steps = [...panel.querySelectorAll('.roof-step')];
  const find = () => steps.find(s => s.dataset.step === location.hash.slice(1));
  function show(step, { focus = false } = {}) {
    for (const s of steps) s.hidden = s !== step;
    step.querySelector('output')?.replaceChildren();
    if (!focus) return;
    step.querySelector('h2').focus({ preventScroll: true });
    panel.scrollIntoView({ block: 'start' });
  }
  addEventListener('hashchange', () => { const step = find(); if (step) show(step, { focus: true }); });
  panel.addEventListener('click', e => {
    const b = e.target.closest('[data-die]');
    if (!b) return;
    const sides = Number(b.dataset.die), rolled = 1 + Math.floor(Math.random() * sides);
    b.closest('.roof-dice').querySelector('output').textContent = `d${sides}: ${rolled}`;
  });
  for (const dice of panel.querySelectorAll('.roof-dice')) dice.hidden = false;
  show(find() ?? steps[0]);
}
