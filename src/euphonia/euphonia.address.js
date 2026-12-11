// What a link brought with it: a character (?c=…), a person from the People
// page (?person=…) or a theme (?theme=…). Read once, as the page opens, and
// then taken off the address: what it holds is kept on this device instead
// (the builder's saves, the theme's key), so the address stays the page and
// its tab. Every module that asks reads this one copy.
export const brought = new URLSearchParams(location.search);

if (location.search) history.replaceState(history.state, '', location.pathname + location.hash);
