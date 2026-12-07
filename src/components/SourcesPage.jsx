import React from 'react';
import mockData from '../data/mockState.json';
import { IconAlert, IconCheck, IconExternal, IconInfo, IconX } from './Icons';

// A Loudoun export that has run out is a gap to fill by hand, not a failed refresh.
const isExpectedGap = source => source?.provider === 'fairfax-county-permits'
  || (source?.provider === 'loudoun-prcs' && Boolean(source.coverageEnd));

const SourcesPage = () => {
  const { sourceHealth = {}, lastUpdated } = mockData;
  const connected = Object.values(sourceHealth).filter(source => source?.ok);
  const expected = Object.values(sourceHealth).filter(source => !source?.ok && isExpectedGap(source));
  const failed = Object.values(sourceHealth).filter(source => !source?.ok && !isExpectedGap(source));
  const fxaUnmapped = sourceHealth.fxa?.unmappedLocations || [];
  const nvslUnmapped = sourceHealth.nvsl?.unmappedLocations || [];
  const fwsaUnmapped = sourceHealth.fwsa?.unmappedLocations || [];
  const syaUnmapped = sourceHealth.sya?.unmappedLocations || [];
  const fslUnmapped = sourceHealth.fsl?.unmappedLocations || [];
  const nvasaUnmapped = sourceHealth.nvasa?.unmappedLocations || [];

  return (
    <main className="page container sources-page">
      <section className="hero">
        <h1>How it works</h1>
      </section>
      <div className="how-steps">
        <div><span className="step-num">1</span><p><b>We read public schedules</b> from leagues, clubs, schools and county permits three times a day.</p></div>
        <div><span className="step-num">2</span><p><b>We match games to exact fields</b> and pad each one with 30 min of warm-up time.</p></div>
        <div><span className="step-num">3</span><p><b>You pick a time.</b> We check bookings, county closures, sunset and school hours for your 2-hour game.</p></div>
      </div>
      <p className="sources-intro">
        Field Check reports known conflicts from public schedules. It does not reserve fields.
        A missing event is not proof a field is free. Snapshot last built {new Date(lastUpdated).toLocaleString()}.
        {' '}iOS and other apps can read the same snapshot at <a href="/api">/api</a> and source health at <a href="/api/status">/api/status</a>.
      </p>

      <section className="sources-section">
        <h3><span className="h-icon is-ok"><IconCheck size={14} strokeWidth={3} /></span> Checked automatically <span className="h-count">{connected.length}</span></h3>
        <ul className="sources-list">
          {connected.map(source => (
            <li key={source.provider}>
              <strong>{labelFor(source)}</strong>
              <span>{source.message}</span>
              {source.sourceUrl ? <a href={source.sourceUrl} target="_blank" rel="noopener noreferrer">Open source <IconExternal size={11} /></a> : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="sources-section">
        <h3><span className="h-icon is-gap"><IconInfo size={14} /></span> Known gaps</h3>
        <ul className="sources-list">
          {expected.map(source => (
            <li key={source.provider}>
              <strong>{labelFor(source)}</strong>
              <span>{source.message}</span>
            </li>
          ))}
          <li>
            <strong>NVASA</strong>
            <span>Fall 2026 is selected on the public hub and is polled each scrape. Team tables were empty of games on 19 Sep 2026, and the league’s venues (Mason District, South Run) are outside this catalog unless an exact field name matches.</span>
          </li>
          <li>
            <strong>WAWSL and Volo (ZogSports)</strong>
            <span>WAWSL is inactive. Volo/ZogSports is Arlington-only. Neither is ingested.</span>
          </li>
          <li>
            <strong>Member-only Fairfax practices</strong>
            <span>Virginia Valor PlayMetrics and CYA practices beyond public pages are still private. FCPS community-use permits are checked for Chantilly, Centreville, Oakton, and Westfield high school turf. Fairfax park permits are still missing.</span>
          </li>
          <li>
            <strong>Stringfellow Park</strong>
            <span>Turf Only hides Stringfellow because it is grass. Loudoun turf includes Freedom, Champe (stadium + turf 2), Hanson RF1/RF2, and Bolen 20/21. The county permit export has no bookings for the Hanson or Bolen turf. Middle schools stay unmapped.</span>
          </li>
        </ul>
      </section>

      {(fxaUnmapped.length > 0 || nvslUnmapped.length > 0 || fwsaUnmapped.length > 0 || syaUnmapped.length > 0 || fslUnmapped.length > 0 || nvasaUnmapped.length > 0) && (
        <section className="sources-section">
          <h3><span className="h-icon"><IconInfo size={14} /></span> Games at venues we don’t track</h3>
          <p>
            These venues appeared on connected public schedules. They are not mapped onto a nearby catalog field.
            Park-level names such as “Braddock Park” without 7 / 7A / 7B stay unmapped on purpose.
          </p>
          {fxaUnmapped.length > 0 && (
            <details className='unmapped'><summary><strong>FXA</strong> <span className='h-count'>{fxaUnmapped.length}</span></summary><p>{fxaUnmapped.join(' · ')}</p></details>
          )}
          {nvslUnmapped.length > 0 && (
            <details className='unmapped'><summary><strong>NVSL</strong> <span className='h-count'>{nvslUnmapped.length}</span></summary><p>{nvslUnmapped.join(' · ')}</p></details>
          )}
          {fwsaUnmapped.length > 0 && (
            <details className='unmapped'><summary><strong>FWSA</strong> <span className='h-count'>{fwsaUnmapped.length}</span></summary><p>{fwsaUnmapped.join(' · ')}</p></details>
          )}
          {syaUnmapped.length > 0 && (
            <details className='unmapped'><summary><strong>SYA</strong> <span className='h-count'>{syaUnmapped.length}</span></summary><p>{syaUnmapped.join(' · ')}</p></details>
          )}
          {fslUnmapped.length > 0 && (
            <details className='unmapped'><summary><strong>FSL</strong> <span className='h-count'>{fslUnmapped.length}</span></summary><p>{fslUnmapped.join(' · ')}</p></details>
          )}
          {nvasaUnmapped.length > 0 && (
            <details className='unmapped'><summary><strong>NVASA</strong> <span className='h-count'>{nvasaUnmapped.length}</span></summary><p>{nvasaUnmapped.join(' · ')}</p></details>
          )}
        </section>
      )}

      {failed.length > 0 && (
        <section className="sources-section">
          <h3><span className="h-icon is-bad"><IconAlert size={14} /></span> Didn’t refresh this time</h3>
          <ul className="sources-list">
            {failed.map(source => (
              <li key={source.provider}>
                <strong>{labelFor(source)}</strong>
                <span>{source.message}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="sources-section">
        <h3><span className="h-icon"><IconX size={14} /></span> What “free” and “busy” mean</h3>
        <p>
          Free means a permit calendar covering that date shows nothing booked. Check first means nothing was found but
          something couldn’t be confirmed, such as park permits or lights after sunset. Busy means a booking overlaps.
          Closed comes from the Fairfax and Loudoun field status boards.
          In winter: grass fields are shut, field lights are only for permit holders, school fields don’t allow walk-ons
          during the school day, and the boards don’t update on weekends.
        </p>
      </section>
    </main>
  );
};

function labelFor(source) {
  const names = {
    fxa: 'FXA Sports / LeagueLab',
    ncsl: 'NCSL / Demosphere',
    nvsl: 'NVSL',
    fwsa: 'FWSA / LeagueApps',
    sya: 'SYA rec / Otto Sport',
    fsl: 'Fairfax Soccer League',
    nvasa: 'NVASA',
    chantilly: 'Chantilly HS athletics',
    westfield: 'Westfield HS athletics',
    centreville: 'Centreville HS athletics',
    'fc-dulles': 'FC Dulles published programs',
    'fairfax-county-permits': 'Fairfax park permits',
    'loudoun-prcs': 'Loudoun County PRCS permits',
    'fairfax-field-status': 'Fairfax field closure board',
    'loudoun-field-status': 'Loudoun field closure board',
    'fcps-community-use': 'FCPS Community Use',
  };
  return names[source.provider] || source.provider;
}

export default SourcesPage;
