/**
 * Live county closure boards. A closure here overrides an empty schedule.
 *   Fairfax Park Authority – park fields, updated weekdays by 3 p.m.
 *   Loudoun PRCS Rainout Line – one row per field.
 * Each parser throws if the page no longer looks as expected, so a redesign on
 * their side can never read as "everything is open".
 */
import { httpGet } from './http.js';

export const FAIRFAX_URL = 'https://www.fairfaxcounty.gov/parks/athletic-field-status';
export const LOUDOUN_URL = 'https://www.loudoun.gov/fieldstatus';
const LOUDOUN_FEED = 'https://rainoutline.com/search/dnis_refresh/7034540011/name/1';

// Catalog id -> Rainout Line extension numbers.
export const LOUDOUN_EXTENSIONS = {
  'freedom-hs-turf': ['146'],
  'champe-hs-turf': ['196'],
  'hanson-1': ['475'],
  'hanson-2': ['476'],
  'bolen-20': ['495'],
  'bolen-21': ['496'],
  'byrnes-ridge-1': ['60', '61', '62'],
};

function decode(value = '') {
  return value
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&rsquo;|&#8217;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&ndash;|&#8211;/g, '-');
}

function textLines(html) {
  return decode(
    html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
      .replace(/<(br|\/p|\/li|\/div|\/h\d|\/tr|\/ul)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  ).split('\n').map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

const parkKey = name => name.toLowerCase().replace(/\b(park|regional)\b/g, '').replace(/[^a-z0-9]/g, '');

const isFairfaxPark = field => !/high school/i.test(field.name) && !/(South Riding|Aldie|Brambleton|Leesburg|Stone Ridge)/.test(field.location);

export function parseFairfax(html, fields) {
  const lines = textLines(html);
  const start = lines.findIndex(line => /listed fields are closed/i.test(line));
  const allSynthetic = lines.findIndex(line => /synthetic fields are open/i.test(line));
  const grassClosed = lines.some(line => /all grass fields are closed/i.test(line));
  if (start < 0 && allSynthetic < 0 && !grassClosed) {
    throw new Error('Fairfax field status page no longer has the expected wording');
  }
  if (lines.some(line => /all (synthetic |athletic )?fields are closed/i.test(line))) {
    return Object.fromEntries(fields.filter(isFairfaxPark).map(field => [field.id, 'All county fields closed']));
  }

  const closed = {};
  if (grassClosed) {
    for (const field of fields) {
      if (isFairfaxPark(field) && field.type === 'Grass') closed[field.id] = 'Grass closed for winter';
    }
  }
  if (start >= 0) {
    const reason = lines[start].match(/due to ([^:]+)/i)?.[1]?.trim() || 'county closure';
    for (let i = start + 1; i < lines.length; i += 1) {
      if (/fields are (open|closed)|field status may/i.test(lines[i])) break;
      const [park, numbers = ''] = lines[i].split(/\s+[-–]\s+/);
      const key = parkKey(park || '');
      if (!key) continue;
      const wanted = numbers.toLowerCase().match(/\d+[a-z]?/g) || [];
      for (const field of fields) {
        if (!isFairfaxPark(field) || !parkKey(field.name).startsWith(key)) continue;
        const own = field.id.split('-').pop().toLowerCase();
        // "3" on the board covers halves 3A/3B; "3A" only covers 3A.
        if (!wanted.length || wanted.some(w => w === own || w === own.replace(/[a-z]$/, ''))) {
          closed[field.id] = `Closed for ${reason}`;
        }
      }
    }
  }
  return closed;
}

export function parseLoudoun(html) {
  const rows = new Map();
  const pattern = /extension\/\d+\/(\d+)">[^<]*<\/a><\/h5>[\s\S]*?<span class="status\d?">([^<]+)<\/span>([\s\S]*?)<\/div>/g;
  for (const [, ext, status, rest] of html.matchAll(pattern)) {
    const message = decode(rest.replace(/<span class="clue">[\s\S]*?<\/span>/, '').replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ').trim();
    rows.set(ext, { status: status.trim(), message });
  }
  const expected = Object.values(LOUDOUN_EXTENSIONS).flat();
  const missing = expected.filter(ext => !rows.has(ext));
  if (missing.length) throw new Error(`Loudoun status board is missing rows ${missing.join(', ')}`);

  const closed = {};
  for (const [id, extensions] of Object.entries(LOUDOUN_EXTENSIONS)) {
    const matches = extensions.map(ext => rows.get(ext));
    if (matches.every(row => !/^open/i.test(row.status))) {
      closed[id] = /winter/i.test(matches[0].message) ? 'Closed for winter' : 'Closed by Loudoun County';
    }
  }
  return closed;
}

async function board(provider, url, sourceUrl, parse) {
  try {
    const response = await httpGet(url);
    if (response.status !== 200) throw new Error(`status page returned ${response.status}`);
    const closed = parse(response.body);
    const closures = Object.fromEntries(
      Object.entries(closed).map(([id, label]) => [id, { label, provider, url: sourceUrl }]),
    );
    const count = Object.keys(closures).length;
    return {
      closures,
      health: { ok: true, provider, message: `Closure board checked; ${count} of our fields closed`, eventCount: count, sourceUrl },
    };
  } catch (error) {
    return { closures: null, health: { ok: false, provider, message: error.message, eventCount: 0, sourceUrl } };
  }
}

export async function fetchFieldStatus(fields, previousClosures = {}) {
  const [fairfax, loudoun] = await Promise.all([
    board('fairfax-field-status', FAIRFAX_URL, FAIRFAX_URL, html => parseFairfax(html, fields)),
    board('loudoun-field-status', LOUDOUN_FEED, LOUDOUN_URL, parseLoudoun),
  ]);
  // If a board can't be read, keep what it last said rather than reopening fields.
  const keep = provider => Object.fromEntries(
    Object.entries(previousClosures).filter(([, item]) => item.provider === provider),
  );
  return {
    closures: {
      ...(fairfax.closures || keep('fairfax-field-status')),
      ...(loudoun.closures || keep('loudoun-field-status')),
    },
    health: { fairfaxStatus: fairfax.health, loudounStatus: loudoun.health },
  };
}
