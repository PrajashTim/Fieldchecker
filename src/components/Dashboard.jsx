import React, { useMemo, useState } from 'react';
import ParkCard from './ParkCard';
import PickupControls from './PickupControls';
import DayTimeline from './DayTimeline';
import { mapsDirectionsUrl } from './DirectionsLink';
import mockData from '../data/mockState.json';
import {
  PICKUP_DURATION_MINUTES,
  formatClock,
  formatFriendlyDate,
  groupByPark,
  hubRank,
  isPermitChecked,
  pickBestField,
} from '../lib/pickup';
import { bestField, isStale, lastDaylightKickoff, rateFields, stateOrder } from '../lib/availability';
import { sunsetMinutes } from '../lib/sun';
import {
  IconAlert, IconInfo, IconMap, IconNav, IconShield, IconStar, IconSun, PitchArt,
} from './Icons';

const SOURCE_NAMES = {
  fxa: 'FXA', ncsl: 'NCSL', sya: 'SYA', nvsl: 'NVSL', fsl: 'FSL', fwsa: 'FWSA', nvasa: 'NVASA',
  loudounPrcs: 'Loudoun permits', fcpsCommunityUse: 'FCPS permits',
};

const FAILURE_NAMES = { ...SOURCE_NAMES, fairfaxStatus: 'Fairfax closures', loudounStatus: 'Loudoun closures' };

function connectedSources(sourceHealth) {
  return Object.entries(SOURCE_NAMES)
    .filter(([key]) => {
      const s = sourceHealth[key];
      return key === 'fxa' || key === 'loudounPrcs' || key === 'fcpsCommunityUse' ? s?.ok : s?.eventCount > 0;
    })
    .map(([, name]) => name);
}

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Empty' },
  { key: 'busy', label: 'Taken' },
];

const Dashboard = ({ pickup }) => {
  const { schedule, sourceHealth = {} } = mockData;
  const todayStr = new Date().toLocaleDateString('en-CA');
  const { selectedDate, pickupMinutes, setPickupMinutes, filterTurf } = pickup;
  const [view, setView] = useState('all');

  const pickupLabel = formatClock(pickupMinutes);
  const endLabel = formatClock(Math.min(pickupMinutes + PICKUP_DURATION_MINUTES, 24 * 60 - 1));
  const dateLabel = formatFriendlyDate(selectedDate, todayStr);

  const { fields, recommendation, parks, counts } = useMemo(() => {
    const rows = rateFields(
      (schedule[selectedDate] || []).filter(field => !filterTurf || String(field.type).toLowerCase() === 'turf'),
      selectedDate,
      pickupMinutes,
      mockData,
    );
    const best = park => Math.min(...park.fields.map(f => stateOrder(f.state)));
    const grouped = groupByPark(rows).sort((a, b) => (
      best(a) - best(b) || a.rank[0] - b.rank[0] || a.distance - b.distance
    ));
    const tally = { free: 0, check: 0, busy: 0, closed: 0 };
    rows.forEach(f => { tally[f.state] += 1; });
    return { fields: rows, recommendation: bestField(rows, pickBestField), parks: grouped, counts: tally };
  }, [schedule, selectedDate, pickupMinutes, filterTurf]);

  const visibleParks = parks
    .map(park => ({
      ...park,
      fields: view === 'all' ? park.fields : park.fields.filter(f => (view === 'open' ? !f.overlapsPickup : f.overlapsPickup)),
    }))
    .filter(park => park.fields.length);

  const unexpectedFailures = Object.entries(sourceHealth)
    .filter(([key, source]) => key !== 'countyPermits' && source && !source.ok)
    .map(([key]) => FAILURE_NAMES[key] || key);
  const sources = connectedSources(sourceHealth);

  const recHub = recommendation ? hubRank(recommendation.id)[0] : null;
  const why = recHub === 0
    ? 'Our home base.'
    : recHub === 1
      ? 'Next in line after Chantilly HS.'
      : 'The closest option left.';
  const confirmed = recommendation?.state === 'free';

  const sunset = sunsetMinutes(selectedDate);
  const daylight = lastDaylightKickoff(selectedDate);
  const runsDark = pickupMinutes + PICKUP_DURATION_MINUTES > sunset + 20;
  const winter = ['12', '01', '02', '03'].includes(selectedDate.slice(5, 7));

  return (
    <main className="page dashboard">
      <section className="hero container">
        <h1>Where are we playing?</h1>
        <p className="hero-sub">
          We check league, club, school and permit schedules{sources.length ? ` like ${sources.slice(0, 3).join(', ')}` : ''} so you don’t show up to a field that’s booked.
          {' '}<a href="#sources">How it works</a>
        </p>
      </section>

      <div className="controls-shell">
        <div className="container">
          <PickupControls pickup={pickup} />
        </div>
      </div>

      <div className="container">
        {isStale(mockData.lastUpdated) && (
          <a className="notice is-bad" href="#sources" role="alert">
            <IconAlert size={15} />
            <span>Schedules haven’t updated in over a day. Don’t trust “free” until this clears.</span>
          </a>
        )}

        {runsDark && (
          <div className="notice">
            <IconSun size={15} />
            <span>
              Sunset is {formatClock(sunset)}. County field lights are for permit holders, so an empty field may be dark.
            </span>
            {daylight >= 8 * 60 && (
              <button type="button" className="notice-btn" onClick={() => setPickupMinutes(daylight)}>
                Show {formatClock(daylight)}
              </button>
            )}
          </div>
        )}

        {unexpectedFailures.length > 0 && (
          <a className="notice" href="#sources" role="status">
            <IconAlert size={15} />
            <span>
              No current data from {unexpectedFailures.join(', ')}.
            </span>
          </a>
        )}

        <section className={`top-pick${recommendation && !confirmed ? ' is-check' : ''}`} aria-label="Top pick">
          <PitchArt className="top-pick-art" />
          {recommendation ? (
            <>
              <span className="eyebrow">
                <IconStar size={13} /> {confirmed ? 'Top pick' : 'Best bet · check first'} · {dateLabel.split(' (')[0]}
              </span>
              <h2>{recommendation.name}</h2>
              <p className="top-pick-sub">
                {recommendation.subfield}
                {isPermitChecked(recommendation.id) && <span className="mini-badge"><IconShield size={11} /> Permits checked</span>}
              </p>
              <div className="top-pick-time">
                <span className="big-status">
                  {confirmed ? 'Free' : 'Nothing booked'} {pickupLabel} – {endLabel}
                </span>
                <DayTimeline events={recommendation.events} pickupMinutes={pickupMinutes} busy={false} showLabels />
              </div>
              <p className="top-pick-why">{confirmed ? why : recommendation.note}</p>
              <div className="top-pick-actions">
                <a className="btn btn-primary" href={mapsDirectionsUrl(recommendation, fields)} target="_blank" rel="noopener noreferrer">
                  <IconNav size={16} /> Directions
                </a>
                <a className="btn btn-ghost" href="#map"><IconMap size={16} /> See on map</a>
              </div>
            </>
          ) : (
            <>
              <span className="eyebrow is-busy">Nothing available</span>
              <h2>No field to suggest at {pickupLabel}</h2>
              <p className="top-pick-why">Every field is booked or closed. Try another time or day.</p>
            </>
          )}
        </section>

        <div className="list-head">
          <div>
            <h2>All fields</h2>
            <p>
              <strong className="txt-open">{counts.free} free</strong> · <strong className="txt-check">{counts.check} to check</strong> · <strong className="txt-busy">{counts.busy} busy</strong> · {counts.closed} closed
            </p>
          </div>
          <div className="seg seg-sm" role="group" aria-label="Show">
            {FILTERS.map(f => (
              <button
                key={f.key}
                type="button"
                className={`seg-btn${view === f.key ? ' is-active' : ''}`}
                aria-pressed={view === f.key}
                onClick={() => setView(f.key)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="legend" aria-hidden="true">
          <span><i className="lg-window" /> Your 2-hr game</span>
          <span><i className="lg-booked" /> Booked</span>
          <span><i className="lg-hit" /> Clashes</span>
        </div>

        <div className="park-grid">
          {visibleParks.map(park => (
            <ParkCard
              key={park.name}
              park={park}
              pickupMinutes={pickupMinutes}
              recommendationId={recommendation?.id}
            />
          ))}
        </div>

        {visibleParks.length === 0 && (
          <p className="empty">No fields match this filter.</p>
        )}

        <footer className="site-footer">
          <IconInfo size={15} />
          <p>
            “Free” means we checked a permit calendar and found nothing. “Check first” means nothing was found
            but we couldn’t confirm it. Neither is a reservation, and a permit holder can ask you to leave.
            {winter && ' Boards don’t update on weekends, so look for snow or ice before you play.'} <a href="#sources">Details</a>
          </p>
        </footer>
      </div>
    </main>
  );
};

export default Dashboard;
