// Works a realm's sound out off the page's thread: a wave takes a third of a
// second, twenty frames of the globe. Asked for a realm by name, in the Plenum
// or on the Wheel, at a rate; answers with the two ears' samples.
import { REALMS, chime, wave } from './euphonia.tones.js';

onmessage = ({ data: { key, name, plenum, rate } }) => {
  const realm = REALMS.find(r => r.name === name), [left, right] = (plenum ? wave : chime)(realm, rate);
  postMessage({ key, left, right }, [left.buffer, right.buffer]);
};
