// Which browser test files each of GitHub's machines runs. Vitest's own
// --shard deals files out by a hash of their names, blind to how long they
// take: one machine could get most of the work. This deals the longest first,
// each to the machine with the least so far.
import { basename } from 'node:path';
import { BaseSequencer } from 'vitest/node';

// The files over forty seconds on GitHub, in seconds (1 January 2027), and a
// typical one of the rest. A number gone stale only evens the work less:
// every file still runs, on one machine and no other.
const SECONDS = {
  'globe-plenum': 400, classes: 242, 'tabs-welcome': 219, 'globe-late-faces': 216, rooftop: 189,
  'sheet-tables': 124, 'globe-names': 108, 'globe-cosmos': 94, modules: 89, roll: 89, 'globe-panel-axe': 73,
  scenes: 70, sheets: 61, 'globe-people': 61, reading: 60, 'walk-through': 52, 'globe-touch': 43,
};
const TYPICAL = 8;

export default class Shares extends BaseSequencer {
  async shard(files) {
    const { index, count } = this.ctx.config.shard;
    const work = files.map(spec => ({ spec, name: basename(spec.moduleId, '.test.js') }))
      .map(f => ({ ...f, seconds: SECONDS[f.name] ?? TYPICAL }))
      .sort((a, b) => b.seconds - a.seconds || (a.name < b.name ? -1 : 1));
    const shares = Array.from({ length: count }, () => ({ seconds: 0, files: [] }));
    for (const f of work) {
      const least = shares.reduce((a, b) => (b.seconds < a.seconds ? b : a));
      least.seconds += f.seconds;
      least.files.push(f.spec);
    }
    return shares[index - 1].files;
  }
}
