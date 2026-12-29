// Which browser test files each of GitHub's machines runs. Vitest's own
// --shard deals files out by a hash of their names, blind to how long they
// take: one machine could get most of the work. This deals the longest first,
// each to the machine with the least so far.
import { basename } from 'node:path';
import { BaseSequencer } from 'vitest/node';

// The files over half a minute on GitHub, in seconds (28 December 2026), and
// a typical one of the rest. A number gone stale only evens the work less:
// every file still runs, on one machine and no other.
const SECONDS = {
  'globe-plenum': 190, 'globe-late-faces': 152, 'globe-names': 123, 'tabs-welcome': 97, modules: 84,
  'globe-cosmos': 75, rooftop: 73, sheets: 56, 'globe-people': 51, 'walk-through': 51, reading: 51,
  scenes: 49, 'globe-panel-axe': 46, 'globe-touch': 44,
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
