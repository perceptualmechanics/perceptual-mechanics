// The exported text keeps the master's inline markdown, so the page and the
// builder set what the book prints: **bold**, *italic*, and bare https links;
// and, for the workshop's entries (scripts/workshop.js), links with words.

const esc = s => s
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function inline(md) {
  return esc(md)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    // One pass, so the address inside a link with words isn't linked again. A
    // sentence's closing punctuation isn't part of a bare address.
    .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)|https:\/\/[^\s<]*[^\s<.,;:)]/g, (bare, words, url = bare) => `<a href="${url}">${words ?? bare}</a>`);
}

// A line with its {names} filled in.
export const fill = (line, values) => line.replace(/\{(\w+)\}/g, (_, k) => values[k]);

// What a reader sees of the same text: the words without the markup.
export function plain(md) {
  return md.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\*(.+?)\*/g, '$1').replace(/\[([^\]]+)\]\(https:\/\/[^\s)]+\)/g, '$1');
}

// A chapter's blocks, as the export keeps them: paragraphs, "- " lists nested
// by two spaces, "> " quotes and "| " tables, each with its inline markdown.
export function blocks(md) {
  return md.split(/\n{2,}/).map(chunk => {
    const lines = chunk.split('\n');
    if (lines.every(l => l.startsWith('>'))) return `<blockquote>${blocks(lines.map(l => l.replace(/^> ?/, '')).join('\n'))}</blockquote>`;
    if (/^\s*- /.test(lines[0])) return list(lines);
    if (lines.length > 2 && lines.every(l => l.startsWith('|')) && /^\|[\s:|-]+\|$/.test(lines[1])) return table(lines);
    // Two spaces at a line's end break it, as Markdown has it (the chapters'
    // labeled fields, one to a line); any other line end is a space.
    return `<p>${chunk.split(/ {2,}\n/).map(l => inline(l.replace(/\n/g, ' '))).join('<br>')}</p>`;
  }).join('\n');
}

function table([head, , ...rows]) {
  const cells = l => l.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
  return `<table><thead><tr>${cells(head).map(c => `<th scope="col">${inline(c)}</th>`).join('')}</tr></thead>`
    + `<tbody>${rows.map(r => `<tr>${cells(r).map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

function list(lines) {
  // Each item with its depth, by its indent against the items above it, as
  // CommonMark nests: deeper than the last opens one level (the master
  // indents a sub-item four spaces), and shallower returns to the open list
  // it lines up with. A line that isn't an item continues the last.
  const items = [], indents = [];
  for (const line of lines) {
    const m = line.match(/^(\s*)- (.*)$/);
    if (!m) { items.at(-1).text += ` ${line.trim()}`; continue; }
    const indent = m[1].length;
    while (indents.length && indent < indents.at(-1)) indents.pop();
    if (!indents.length || indent > indents.at(-1)) indents.push(indent);
    items.push({ depth: indents.length - 1, text: m[2] });
  }
  let html = '', depth = -1;
  for (const { depth: d, text } of items) {
    if (d > depth) html += '<ul><li>'.repeat(d - depth);
    else html += '</li>' + '</ul></li>'.repeat(depth - d) + '<li>';
    html += inline(text);
    depth = d;
  }
  return html + '</li></ul>'.repeat(depth + 1);
}
