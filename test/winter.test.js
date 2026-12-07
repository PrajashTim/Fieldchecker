import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { availability, lastDaylightKickoff } from '../src/lib/availability.js';
import { sunsetMinutes } from '../src/lib/sun.js';
import { parseFairfax, parseLoudoun } from '../scraper/modules/fieldStatus.js';

const fields = JSON.parse(readFileSync(new URL('../scraper/fieldsConfig.json', import.meta.url)));
const fixture = name => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

const updated = '2026-12-07T17:00:00Z';
const now = Date.parse(updated) + 3600000;
const snapshot = (extra = {}) => ({
  lastUpdated: updated,
  closures: {},
  sourceHealth: { fcpsCommunityUse: { ok: true }, fairfaxStatus: { ok: true }, loudounStatus: { ok: true } },
  ...extra,
});
const SATURDAY = '2026-12-12';
const rate = (id, date, minutes, snap = snapshot(), events = []) => (
  availability({ id, events }, date, minutes, snap, now)
);

test('sunset follows the season and daylight saving', () => {
  assert.equal(sunsetMinutes('2026-12-07'), 16 * 60 + 48);
  assert.equal(sunsetMinutes('2027-06-21'), 20 * 60 + 38);
  assert.ok(lastDaylightKickoff('2026-12-07') < 16 * 60);
});

test('a school field with permits checked in daylight is free', () => {
  assert.equal(rate('chantilly-hs-turf', SATURDAY, 10 * 60).state, 'free');
});

test('an empty schedule is not free without a permit calendar', () => {
  assert.equal(rate('stringfellow-1', SATURDAY, 10 * 60).state, 'check');
});

test('winter evenings, school days and old data are never free', () => {
  assert.match(rate('chantilly-hs-turf', SATURDAY, 18 * 60 + 30).note, /Dark after/);
  assert.match(rate('chantilly-hs-turf', '2026-12-09', 10 * 60).note, /school day/);
  const old = availability({ id: 'chantilly-hs-turf', events: [] }, SATURDAY, 600, snapshot(), now + 72 * 3600000);
  assert.equal(old.state, 'check');
});

test('lasting closures carry forward, weather closures only cover that day', () => {
  const closures = label => snapshot({ closures: { 'poplar-tree-2': { label } } });
  assert.equal(rate('poplar-tree-2', SATURDAY, 600, closures('Closed for renovation/repair')).state, 'closed');
  assert.equal(rate('poplar-tree-2', '2026-12-07', 600, closures('All county fields closed')).state, 'closed');
  assert.equal(rate('poplar-tree-2', SATURDAY, 600, closures('All county fields closed')).state, 'check');
});

test('Fairfax board: listed fields and winter grass are closed', () => {
  const closed = parseFairfax(fixture('fairfax-status.html'), fields);
  assert.deepEqual(Object.keys(closed).sort(), ['cunningham-1', 'poplar-tree-2', 'poplar-tree-3', 'stringfellow-1']);
});

test('Loudoun board: only the winter grass field is closed', () => {
  assert.deepEqual(Object.keys(parseLoudoun(fixture('loudoun-status.html'))), ['byrnes-ridge-1']);
});

test('a redesigned county page is an error, not "all open"', () => {
  assert.throws(() => parseFairfax('<p>New site</p>', fields));
  assert.throws(() => parseLoudoun('<p>New site</p>'));
});
