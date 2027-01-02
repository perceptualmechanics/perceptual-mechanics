// What a tab fetches, and what it says where that doesn't come.
import { h } from './euphonia.dom.js';

async function got(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} for ${url}`);
  return r;
}
export const json = async url => (await got(url)).json();
export const bytes = async url => (await got(url)).arrayBuffer();

// The line and the button a tab shows in place of `what`; the fault itself is
// for the console. The button loads the page again, since a browser may hold a
// module that failed as failed for as long as the page is open. The address
// keeps the tab, and the device keeps the character and the answers.
export function didntLoad(what, err) {
  console.error(err);
  return h('div', { class: 'didnt-load' },
    h('p', { role: 'alert' }, `${what} didn’t load.`),
    h('button', { type: 'button', class: 'b-button', onclick: () => location.reload() }, 'Try again'));
}
