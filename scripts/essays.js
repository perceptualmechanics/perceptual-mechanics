import fs from 'fs';

// Scott's essays, each published at /text/<slug>/ from the markdown he
// approved, kept in src/essays/ byte for byte. The markdown is the one source
// of the title, the byline and every paragraph; what is here is only what the
// page needs around the text.
export const ESSAYS = [
  {
    slug: 'ai-creativity-discernment',
    description: 'An essay by Scott Jason Cohen on AI, creativity and artistic discernment.',
    further: [
      { href: 'https://www.linkedin.com/pulse/how-euphonia-made-scott-cohen-hgike/', title: 'How Euphonia Is Made', note: 'On LinkedIn.' },
      { href: '/euphonia/', title: 'Euphonia', note: 'The setting itself, on this site.' },
    ],
  },
];

export const essayFile = slug => new URL(`../src/essays/${slug}.md`, import.meta.url);

// Reads exactly the shape these files have (a "# " title, an *italic* byline,
// then plain paragraphs) and throws on anything else. The words have to reach
// the page as written, so markup this doesn't render is an error, not
// something to pass through half-converted.
export function parseEssay(markdown, name) {
  const [heading, byline, ...paragraphs] = markdown.trim().split(/\n\s*\n/);
  const title = heading?.match(/^# ([^\n]+)$/)?.[1];
  const by = byline?.match(/^\*([^*\n]+)\*$/)?.[1];
  if (!title) throw new Error(`${name}: the first block must be a single "# " title line`);
  if (!by) throw new Error(`${name}: the second block must be the byline, in *italics*`);
  if (!paragraphs.length) throw new Error(`${name}: no paragraphs after the byline`);
  paragraphs.forEach((p, i) => {
    if (/[*_`<>\[\]#]|\n/.test(p)) {
      throw new Error(`${name}: paragraph ${i + 1} holds markdown or a line break the essay pages don't render: "${p.slice(0, 60)}…"`);
    }
  });
  return { title, byline: by, paragraphs };
}

export const readEssay = ({ slug }) => parseEssay(fs.readFileSync(essayFile(slug), 'utf8'), `src/essays/${slug}.md`);
