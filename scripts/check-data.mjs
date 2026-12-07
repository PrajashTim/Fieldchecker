/** Flags problems in the published snapshot. Exits 1 so the workflow run shows red. */
import { readFileSync } from 'node:fs';
import { isStale } from '../src/lib/availability.js';

const data = JSON.parse(readFileSync(new URL('../src/data/mockState.json', import.meta.url)));
const health = data.sourceHealth || {};
const problems = [];

if (isStale(data.lastUpdated)) problems.push(`Snapshot is old: ${data.lastUpdated}`);
// These decide whether a field can be called free or closed.
for (const key of ['fxa', 'fcpsCommunityUse', 'fairfaxStatus', 'loudounStatus']) {
  if (!health[key]?.ok) problems.push(`${key}: ${health[key]?.message || 'missing'}`);
}
// Known gap until a new county export is imported; report without failing.
if (!health.loudounPrcs?.ok) console.log(`::warning::${health.loudounPrcs?.message || 'Loudoun permits missing'}`);

problems.forEach(problem => console.log(`::error::${problem}`));
console.log(problems.length ? `${problems.length} data problem(s)` : 'Data checks passed');
process.exitCode = problems.length ? 1 : 0;
