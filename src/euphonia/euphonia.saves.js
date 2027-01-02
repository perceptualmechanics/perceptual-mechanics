// The characters kept on this device: each one's build, in the code a link
// carries, and apart from it what happens to them in play, so a shared link
// never carries someone's wounds. Beside them, the build on the builder's
// screen, saved or not, so a reload or the map finds it there. Storage can be
// missing or refuse (a private window, a full device), and then this lasts as
// long as the page and says so through `ok`.
import { decode } from './euphonia.build.js';

const LIST = 'pm-euphonia-saved', DAMAGED = 'pm-euphonia-damaged:', OLD = 'pm-euphonia-character', PLAY = 'pm-euphonia-play:';
const newKey = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// A store that lasts as long as the page, over one it only reads.
function memory(under = null) {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : under?.getItem(k) ?? null), setItem: (k, v) => m.set(k, v), removeItem: k => m.set(k, null) };
}
function usable(store) {
  try { store.setItem(`${LIST}:test`, '1'); store.removeItem(`${LIST}:test`); return true; } catch { return false; }
}

const parsed = text => { try { return JSON.parse(text); } catch { return null; } };
const isCharacter = c => typeof c?.id === 'string' && typeof c.code === 'string' && decode(c.code) !== null;
// What is kept, and whether all of it reads. Where the whole doesn't (cut
// short, or its list gone), each character still written out in full is read
// by itself: an entry is braces round strings, which no other braces are in.
const ENTRY = /\{(?:"(?:[^"\\]|\\.)*"|[^{}"])*\}/g;
function readable(text) {
  const v = parsed(text), listed = Array.isArray(v?.list), entries = listed ? v.list : (text.match(ENTRY) ?? []).map(parsed), list = entries.filter(isCharacter);
  return { whole: listed && list.length === entries.length, v: { open: v?.open ?? null, shown: v?.shown ?? null, list } };
}

export function openSaves(given) {
  let store = given;
  try { store ??= localStorage; } catch { store = null; }
  let ok = Boolean(store) && usable(store);
  if (!ok) store = memory();
  // Refused (the device is full), what the device holds stays as it is.
  const keep = (key, value) => {
    try { store.setItem(key, value); } catch { ok = false; store = memory(store); store.setItem(key, value); }
  };
  const read = () => ({ list: [], open: null, shown: null, ...parsed(store.getItem(LIST)) });
  const write = v => keep(LIST, JSON.stringify(v));
  // What can't be read is never written over: it is set aside as it stood, and
  // the characters that can be are kept.
  const held = store.getItem(LIST), { whole, v: found } = held === null ? { whole: true } : readable(held);
  if (!whole) { keep(DAMAGED + newKey(), held); write({ ...found, missing: true }); }
  // The one character the builder used to keep becomes the first of the list.
  const old = store.getItem(OLD);
  if (old) {
    const v = read();
    if (!decode(old)) { keep(DAMAGED + newKey(), old); write({ ...v, missing: true }); }
    else if (!v.list.some(c => c.code === old)) { v.list.push({ id: 'first', name: '', code: old }); v.open ??= 'first'; write(v); }
    store.removeItem(OLD);
  }
  return {
    get ok() { return ok; },
    // Whether a character was set aside since this was last asked.
    missing() {
      const { missing = false, ...v } = read();
      if (missing) write(v);
      return missing;
    },
    list: () => read().list,
    current: () => { const v = read(); return v.list.find(c => c.id === v.open) ?? null; },
    select(id) { write({ ...read(), open: id }); },
    shown: () => read().shown,
    show(code) { write({ ...read(), shown: code }); },
    put(id, name, code) {
      const v = read(), key = id ?? `c${newKey()}`;
      const at = v.list.findIndex(c => c.id === key), entry = { id: key, name, code };
      if (at >= 0) v.list[at] = entry; else v.list.push(entry);
      write({ ...v, open: key });
      return key;
    },
    remove(id) {
      const v = read();
      write({ ...v, list: v.list.filter(c => c.id !== id), open: v.open === id ? null : v.open });
      store.removeItem(PLAY + id);
    },
    play: id => parsed(store.getItem(PLAY + id)),
    setPlay(id, play) { keep(PLAY + id, JSON.stringify(play)); },
  };
}
