// A page left open while the site is replaced asks for the code of a tab by a
// name the new site may no longer have (the deploy keeps the old ones a week,
// scripts/keep-assets.mjs). Then the page is loaded again, on the tab that was
// asked for, whose address it has already taken; the character on the builder's
// screen and the Reading's answers are kept on the device. Only where the site
// has been replaced: a line that dropped would lose the page for nothing, and
// loading the same one again would bring the same fault.
const entry = document.querySelector('script[type=module][src^="/assets/"]')?.getAttribute('src');

// Whether the page's own code goes by another name now.
async function replaced() {
  const page = await fetch(location.pathname, { cache: 'reload' });
  const html = page.ok ? await page.text() : '';
  return html.includes(`src="${entry.replace(/[\w-]{8}\.js$/, '')}`) && !html.includes(entry);
}

let asking = false;
if (entry) addEventListener('vite:preloadError', () => {
  if (asking) return;
  asking = true;
  replaced().then(is => { if (is) location.reload(); }).catch(() => {}).finally(() => { asking = false; });
});
