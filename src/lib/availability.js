/**
 * The one place that decides a field's status. Screens and the API must never
 * infer "free" from an empty event list on their own.
 *
 *   free    – a permit calendar covering this date shows nothing, and no rule gets in the way
 *   check   – nothing found, but something could not be verified
 *   busy    – a known booking overlaps
 *   closed  – on a county closure board
 *
 * A board only describes today. Winter and repair closures carry forward; any
 * other closure (weather) is only a warning on later dates.
 *
 * Rules, verified at the county pages on 2026-12-07:
 *   - Lights are for permitted / scheduled use only (Fairfax Park Authority
 *     policy 402; Loudoun Sports Amenity Rules).
 *   - No walk-on use of Fairfax school property during the school day.
 */
import { FCPS_SCHOOL_FIELD_IDS, PICKUP_DURATION_MINUTES, formatClock, overlappingEvents } from './pickup.js';
import { sunsetMinutes } from './sun.js';

// Only these appear in the Loudoun county permit export.
export const LOUDOUN_PERMIT_IDS = new Set(['freedom-hs-turf', 'champe-hs-turf', 'champe-hs-turf-2']);
const LOUDOUN_SCHOOL_IDS = new Set(['freedom-hs-turf', 'freedom-hs-aux', 'champe-hs-turf', 'champe-hs-turf-2']);

// Fields whose closures come from the Loudoun board rather than Fairfax's.
const LOUDOUN_BOARD_IDS = new Set([...LOUDOUN_SCHOOL_IDS, 'hanson-1', 'hanson-2', 'bolen-20', 'bolen-21', 'byrnes-ridge-1']);

export const STALE_AFTER_HOURS = 36;
const DUSK_GRACE_MINUTES = 20;
const SCHOOL_DAY = { start: 7 * 60, end: 16 * 60 };

export function isStale(lastUpdated, now = Date.now()) {
  const age = now - new Date(lastUpdated).getTime();
  return !Number.isFinite(age) || age > STALE_AFTER_HOURS * 3600000;
}

/** Did we actually look at a permit calendar that covers this field on this date? */
export function permitCoverage(fieldId, dateStr, sourceHealth = {}) {
  if (FCPS_SCHOOL_FIELD_IDS.has(fieldId)) {
    return sourceHealth.fcpsCommunityUse?.ok
      ? { checked: true }
      : { checked: false, why: 'School permit calendar didn’t load' };
  }
  if (LOUDOUN_PERMIT_IDS.has(fieldId)) {
    const { ok, coverageStart, coverageEnd } = sourceHealth.loudounPrcs || {};
    return ok && coverageEnd && dateStr >= coverageStart && dateStr <= coverageEnd
      ? { checked: true }
      : { checked: false, why: 'Loudoun permit list doesn’t cover this date' };
  }
  return { checked: false, why: 'Park permits aren’t public' };
}

const LASTING_CLOSURE = /winter|renovation|repair|construction|replacement/i;
const easternDate = iso => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const BOARD_KEYS = { loudoun: 'loudounStatus', fairfax: 'fairfaxStatus' };

const isWeekend = dateStr => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return [0, 6].includes(new Date(y, m - 1, d).getDay());
};

export function availability(field, dateStr, pickupMinutes, snapshot, now = Date.now()) {
  const { sourceHealth = {}, closures = {}, lastUpdated } = snapshot;
  const end = pickupMinutes + PICKUP_DURATION_MINUTES;
  const conflicts = overlappingEvents(field.events, pickupMinutes);

  const closure = closures[field.id];
  const closureApplies = closure
    && (LASTING_CLOSURE.test(closure.label) || !(dateStr > easternDate(lastUpdated)));
  if (closureApplies) return { state: 'closed', note: closure.label, conflicts };
  if (conflicts.length) return { state: 'busy', note: conflicts[0].time, conflicts };

  const warnings = [];
  if (closure) warnings.push('County had it closed at last check');
  const board = FCPS_SCHOOL_FIELD_IDS.has(field.id) ? null
    : LOUDOUN_BOARD_IDS.has(field.id) ? BOARD_KEYS.loudoun : BOARD_KEYS.fairfax;
  if (board && sourceHealth[board] && !sourceHealth[board].ok) warnings.push('Closure board didn’t load');
  const sunset = sunsetMinutes(dateStr);
  if (end > sunset + DUSK_GRACE_MINUTES) {
    warnings.push(`Dark after ${formatClock(sunset)} · lights are for permit holders`);
  }
  if (FCPS_SCHOOL_FIELD_IDS.has(field.id) && !isWeekend(dateStr)
    && pickupMinutes < SCHOOL_DAY.end && end > SCHOOL_DAY.start) {
    warnings.push('No walk-ons during the school day');
  }
  if (LOUDOUN_SCHOOL_IDS.has(field.id)) warnings.push('School rules may bar walk-ons on this turf');
  const permit = permitCoverage(field.id, dateStr, sourceHealth);
  if (!permit.checked) warnings.push(permit.why);
  if (isStale(lastUpdated, now)) warnings.push('Schedules are out of date');

  return warnings.length
    ? { state: 'check', note: warnings.join(' · '), conflicts }
    : { state: 'free', note: 'Permits checked, nothing booked', conflicts };
}

export const isPlayable = state => state === 'free' || state === 'check';

const STATE_ORDER = { free: 0, check: 1, busy: 2, closed: 3 };
export const stateOrder = state => STATE_ORDER[state] ?? 9;

/** Winter afternoons: the latest kickoff that still ends in daylight, on the half hour. */
export function lastDaylightKickoff(dateStr) {
  return Math.floor((sunsetMinutes(dateStr) + DUSK_GRACE_MINUTES - PICKUP_DURATION_MINUTES) / 30) * 30;
}

export const STATE_LABEL = { free: 'Free', check: 'Check first', busy: 'Busy', closed: 'Closed' };

/** Adds state and note to each field row for one date and kickoff. */
export function rateFields(rows, dateStr, pickupMinutes, snapshot) {
  return rows.map(field => {
    const { state, note } = availability(field, dateStr, pickupMinutes, snapshot);
    return { ...field, state, note, overlapsPickup: !isPlayable(state) };
  });
}

/** A confirmed free field wins over one that still needs checking. */
export function bestField(rated, pick) {
  return pick(rated.filter(f => f.state === 'free')) || pick(rated.filter(f => f.state === 'check'));
}
