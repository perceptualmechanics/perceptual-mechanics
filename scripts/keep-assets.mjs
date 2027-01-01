// A tab open over a deploy still asks for the build it came from: the code of
// a tab not opened yet, by a name only that build has. So the deploy carries
// along what the live site serves and the new build lacks, for some days from
// when it was first left out. Their names and those times go with them, in
// kept.json.
//
//   Run:  node scripts/keep-assets.mjs <the live assets, fetched> <the build's> <days>
import { cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const LIST = 'kept.json', DAY = 24 * 60 * 60 * 1000;

export function keepAssets(served, built, days, now = Date.now()) {
  const list = join(served, LIST), since = existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : {};
  const own = new Set(readdirSync(built)), kept = {};
  for (const name of readdirSync(served)) {
    const left = since[name] ?? now;
    if (name === LIST || own.has(name) || now - left >= days * DAY) continue;
    // With its own time, so rsync sees the server has it already.
    cpSync(join(served, name), join(built, name), { preserveTimestamps: true });
    kept[name] = left;
  }
  writeFileSync(join(built, LIST), `${JSON.stringify(kept, null, 1)}\n`);
  return Object.keys(kept);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [served, built, days] = process.argv.slice(2);
  if (!(Number(days) >= 0)) throw new Error(`How many days? Not ${days}.`);
  console.log(`${keepAssets(served, built, Number(days)).length} files kept from earlier builds`);
}
