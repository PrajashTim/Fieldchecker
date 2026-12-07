/**
 * Loudoun County PRCS private/community permits from the county export
 * (not a public occupancy feed). Middle schools, baseball/softball,
 * grass rectangles, and track/football pads are excluded.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const payload = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../data/loudounReservations.json'), 'utf8')
);

export const LOUDOUN_FIELD_IDS = new Set([
  'freedom-hs-turf',
  'freedom-hs-aux',
  'champe-hs-turf',
  'champe-hs-turf-2',
  'hanson-1',
  'hanson-2',
  'bolen-20',
  'bolen-21',
]);

export function fetchLoudounEvents(startDate) {
  const covered = Object.keys(payload.days || {}).sort();
  const coverageStart = covered[0] || null;
  const coverageEnd = covered.at(-1) || null;
  // A county export that has run out must never read as "no bookings".
  const expired = !coverageEnd || (startDate && coverageEnd < startDate);
  const events = {};
  let eventCount = 0;
  for (const [dateStr, rows] of Object.entries(payload.days || {})) {
    for (const row of rows) {
      if (!events[row.id]) events[row.id] = {};
      if (!events[row.id][dateStr]) events[row.id][dateStr] = [];
      events[row.id][dateStr].push({
        time: row.time,
        title: row.title,
        source: 'Loudoun PRCS permits',
        precision: 'permit',
        status: 'scheduled',
      });
      eventCount += 1;
    }
  }
  return {
    events,
    health: {
      ok: !expired,
      provider: 'loudoun-prcs',
      message: expired
        ? `County reservation export ran out on ${coverageEnd}. Loudoun fields are unverified until a newer export is imported.`
        : `County reservation export applied through ${coverageEnd} (${eventCount} turf/soccer-used sessions). Middle schools and diamond fields omitted.`,
      coverageStart,
      coverageEnd,
      eventCount,
      lastUpdated: payload.lastUpdated,
    },
  };
}
