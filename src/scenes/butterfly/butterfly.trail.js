// A trail is a ring of its last n points, each kept twice (slots i and
// i + n) so the newest n always lie in one unbroken run of the buffer: a
// line strip drawn across the ring's seam would join the newest point
// straight to the oldest.
export function ringTrail(n) {
  return { n, posArray: new Float32Array(2 * n * 3), colArray: new Float32Array(2 * n * 3), count: 0, head: 0 };
}

export function pushPoint(t, x, y, z, r, g, b) {
  const i = (t.head % t.n) * 3, j = i + t.n * 3;
  t.posArray[i] = t.posArray[j] = x; t.posArray[i + 1] = t.posArray[j + 1] = y; t.posArray[i + 2] = t.posArray[j + 2] = z;
  t.colArray[i] = t.colArray[j] = r; t.colArray[i + 1] = t.colArray[j + 1] = g; t.colArray[i + 2] = t.colArray[j + 2] = b;
  t.head++; t.count = Math.min(t.count + 1, t.n);
}

// The run of slots holding the newest points, oldest first: [start, count].
export const trailWindow = t => [t.head % t.n + t.n - t.count, t.count];

// The slots the last `added` points wrote, in both copies, as [start, count]
// in array elements; none when a whole ring's worth or more was written,
// since then everything changed.
export function trailWrites(t, added) {
  if (added >= t.n) return [];
  const from = (t.head - added) % t.n, first = Math.min(added, t.n - from), runs = [];
  for (const base of [0, t.n]) {
    runs.push([(base + from) * 3, first * 3]);
    if (added > first) runs.push([base * 3, (added - first) * 3]);
  }
  return runs;
}
