// The note on every chapter still in draft, and its invitation (25 December
// 2026; the books' "Before You Read" says it at length, with the same link).
// The words came in Chat's handover; whether they're Scott's or Chat's isn't
// recorded. The link is the Patreon page the Euphonia header already names,
// read from there so the two can't part.
import { readFileSync } from 'node:fs';

export const DRAFT_NOTE = "The foul papers of Euphonia: a prototype of Scott Cohen's world, on groundwork written by Claude, an AI. The next voice could be yours.";
export const HELP_LINE = 'Get in touch.';
export const HELP_URL = readFileSync(new URL('../euphonia/index.html', import.meta.url), 'utf8').match(/<a class="elsewhere" href="(https:[^"]+)"[^>]*>Patreon<\/a>/)?.[1];
if (!HELP_URL) throw new Error('euphonia/index.html has no Patreon link for the draft note to use');
export const DRAFT_NOTE_HTML = `<p class="map-panel-note">${DRAFT_NOTE} <a href="${HELP_URL}" target="_blank" rel="noopener noreferrer">${HELP_LINE}</a></p>`;
