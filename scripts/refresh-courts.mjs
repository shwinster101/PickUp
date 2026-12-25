#!/usr/bin/env node
// Rebuilds assets/data/courts.json: every public tennis site in LA County. No dependencies.
//   node scripts/refresh-courts.mjs && node scripts/export-courts-seed.mjs > supabase/seed.sql
// Sources: LA County park inventory (park, owner, address, court count), OpenStreetMap (where the courts
// are, `lit` tags), the City of LA free / pay tennis list, and scripts/court-facts.json (hand-checked).
// Prints what changed since the last run, so the diff is the tracking record.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const COUNTY = 'https://services.arcgis.com/RmCCgQtiZLDCtblq/arcgis/rest/services/Countywide_Parks_and_Open_Space__(Public_-_Hosted2)/FeatureServer/0/query';
const LA_CITY = 'https://maps.lacity.org/lahub/rest/services/Recreation_and_Parks_Department/MapServer/4/query';
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
const OSM_QUERY = `[out:json][timeout:120];area["name"="Los Angeles County"]["admin_level"="6"]->.a;
nwr["leisure"="pitch"]["sport"~"tennis"](area.a);out center tags;`;

/* ---------- geometry ---------- */
export function insideRings([x, y], rings) {
  let inside = false;
  for (const r of rings) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside;
    }
  }
  return inside;
}
// shortcut: flat-earth metres at LA's latitude, fine to about 1% inside one county.
const metres = ([x1, y1], [x2, y2]) => Math.hypot((x1 - x2) * 92000, (y1 - y2) * 111000);
function metresToRings(p, rings) {
  let best = Infinity;
  for (const r of rings) {
    for (let i = 1; i < r.length; i++) {
      const [a, b] = [r[i - 1], r[i]], dx = b[0] - a[0], dy = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, metres(p, [a[0] + t * dx, a[1] + t * dy]));
    }
  }
  return best;
}

/* ---------- small helpers ---------- */
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const cityOf = (agency) => agency.replace(/, (City|County) of$/, '').replace('Culver City, City of', 'Culver City');
const tidyName = (s) => s.replace(/\s*\(City of [^)]*\)/, '').replace(/\bRec\.? (Center|Ctr\.?)/, 'Recreation Center').replace(/ {2,}/g, ' ').trim();
const round = (n) => Math.round(n * 1e4) / 1e4;

function lightsFrom(pitches) {
  const lit = pitches.map((p) => p.lit);
  if (!lit.some(Boolean)) return null;
  if (lit.every((v) => v === 'no')) return 'no';
  return lit.every((v) => v && v !== 'no') ? 'yes' : lit.some((v) => v && v !== 'no') ? 'some' : null;
}

function countNote(county, osm) {
  if (county === osm) return null;
  if (!osm) return 'County inventory only; none drawn on OpenStreetMap';
  if (!county) return 'OpenStreetMap only; not in the County inventory';
  return `County inventory says ${county}, OpenStreetMap shows ${osm}`;
}

/* ---------- the catalogue ---------- */
// parks: [{ name, agency, access, tennis, lat, lng, address, city, rings }]
// pitches: [{ at: [lng, lat], lit }]   cityList: [{ kind: 'free' | 'pay', name, at }]
export function buildCourts({ parks, pitches, cityList, facts }) {
  const warnings = [];
  const seen = new Set();
  const chosen = parks.filter((p) => {
    const a = facts.agencies[p.agency];
    if (!a) return false;
    const site = (a.sites || {})[p.name];
    if (site) seen.add(`${p.agency}|${p.name}`);
    if ((a.skip || {})[p.name]) { seen.add(`${p.agency}|${p.name}`); return false; }
    return p.access === 'Open Access' || !!(site && site.include_restricted);
  });

  // Every pitch goes to the park it sits in; a court drawn just outside the outline fills a gap in the count.
  const box = (rings) => rings.flat().reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [180, 90, -180, -90]);
  const boxes = chosen.map((p) => box(p.rings));
  const found = chosen.map(() => []);
  const loose = [];
  for (const pitch of pitches) {
    const [x, y] = pitch.at;
    const i = chosen.findIndex((p, k) => x >= boxes[k][0] && x <= boxes[k][2] && y >= boxes[k][1] && y <= boxes[k][3] && insideRings(pitch.at, p.rings));
    if (i >= 0) found[i].push(pitch); else loose.push(pitch);
  }
  chosen.forEach((p, i) => {
    if (found[i].length >= p.tennis) return;
    const near = loose.filter((q) => Math.abs(q.at[1] - p.lat) < 0.02 && Math.abs(q.at[0] - p.lng) < 0.02)
      .map((q) => [metresToRings(q.at, p.rings), q]).filter(([d]) => d <= 100).sort((a, b) => a[0] - b[0])
      .slice(0, p.tennis - found[i].length);
    near.forEach(([, q]) => { found[i].push(q); loose.splice(loose.indexOf(q), 1); });
  });

  const courts = [];
  const laCity = new Set();
  const add = (c) => {
    if (c.laCity) laCity.add(c.id);
    courts.push({
    id: c.id, metro: 'LA', name: c.name, neighborhood: c.neighborhood, address: c.address || null, lat: c.lat, lng: c.lng,
    sports: c.sports || ['tennis'], tier: c.tier || null, court_count: c.court_count, count_note: c.count_note || null,
    lights: c.lights || null, lights_source: c.lights ? c.lights_source : null, fee: c.fee || null, fee_url: c.fee_url || null,
    checked: c.checked || null, play: c.play || null, notes: c.notes || null, demand_tier: c.demand_tier || null, live_reports: [], last_reported_availability: null
    });
  };

  chosen.forEach((p, i) => {
    const hit = found[i];
    if (!p.tennis && !hit.length) return;
    const a = facts.agencies[p.agency];
    const s = (a.sites || {})[p.name] || {};
    const city = cityOf(p.agency);
    const ownCity = / City of$/.test(p.agency) && city !== 'Los Angeles';
    const fee = s.fee || a.fee;
    const osmLights = lightsFrom(hit);
    const middle = (k) => hit.reduce((t, q) => t + q.at[k], 0) / hit.length;
    add({
      id: s.id || `${slug(tidyName(p.name))}-${city === 'Los Angeles' ? (/County/.test(p.agency) ? 'county' : 'la') : slug(city)}`.slice(0, 64),
      name: s.name || tidyName(p.name), neighborhood: s.neighborhood || (ownCity ? city : p.city || 'Los Angeles'),
      address: 'address' in s ? s.address : /\d+ \D|[a-z] /i.test(p.address || '') && p.address !== p.city ? p.address : null,
      lat: round(hit.length ? middle(1) : p.lat), lng: round(hit.length ? middle(0) : p.lng),
      sports: s.sports, tier: s.tier || a.tier, court_count: s.count || p.tennis || hit.length,
      count_note: s.count ? null : countNote(p.tennis, hit.length),
      lights: 'lights' in s ? s.lights : osmLights, lights_source: s.lights ? 'city' : 'osm',
      fee, fee_url: s.link || a.link, checked: fee ? a.checked : null, play: 'play' in s ? s.play : a.play, notes: s.notes, demand_tier: s.demand, laCity: p.agency === 'Los Angeles, City of'
    });
  });
  facts.extra.forEach(add);

  // City of LA: its own list says which sites are free and which are pay. The nearest site within 600 m takes it.
  const listed = new Map();
  for (const l of cityList) {
    const best = courts.map((c) => [metres(l.at, [c.lng, c.lat]), c]).sort((x, y) => x[0] - y[0])[0];
    if (!best || best[0] > 600) warnings.push(`City of LA lists "${l.name}" (${l.kind}) but no site is within 600 m`);
    else if (listed.get(best[1]) !== 'pay') listed.set(best[1], l.kind);
  }
  for (const c of courts) {
    if (!c.tier && (listed.has(c) || laCity.has(c.id))) {
      const kind = listed.get(c) || 'other';
      Object.assign(c, { tier: kind === 'pay' ? 'low-cost' : 'free', fee: facts.la_city[kind].fee, fee_url: facts.la_city[kind].link, checked: facts.la_city.checked, play: facts.la_city[kind].play });
    }
    c.tier = c.tier || 'unconfirmed';
  }

  for (const [agency, a] of Object.entries(facts.agencies)) {
    for (const name of [...Object.keys(a.sites || {}), ...Object.keys(a.skip || {})]) {
      if (!seen.has(`${agency}|${name}`)) warnings.push(`court-facts.json names "${name}" (${agency}), which the County inventory no longer has`);
    }
  }
  const ids = courts.map((c) => c.id);
  ids.filter((id, i) => ids.indexOf(id) !== i).forEach((id) => { throw new Error(`Two sites share the id ${id}: give one an "id" in court-facts.json`); });
  courts.sort((x, y) => x.name.localeCompare(y.name, 'en') || x.id.localeCompare(y.id, 'en'));
  return { courts, warnings };
}

/* ---------- reading the sources ---------- */
async function getJson(url, body) {
  const res = await fetch(url, { signal: AbortSignal.timeout(150000), ...(body ? { method: 'POST', body: new URLSearchParams(body) } : {}) });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(`${new URL(url).host}: ${data.error.message}`);
  return data;
}

async function countyParks() {
  const out = [];
  for (let offset = 0; ; offset += 1000) {
    const data = await getJson(`${COUNTY}?${new URLSearchParams({ where: '1=1', outFields: 'PARK_NAME,AGNCY_NAME,ACCESS_TYP,TENIS,CENTER_LAT,CENTER_LON,ADDRESS,CITY', outSR: 4326, orderByFields: 'OBJECTID', resultOffset: offset, resultRecordCount: 1000, f: 'json' })}`);
    for (const { attributes: a, geometry } of data.features) {
      if (geometry && geometry.rings) out.push({ name: (a.PARK_NAME || '').trim(), agency: a.AGNCY_NAME, access: a.ACCESS_TYP, tennis: a.TENIS || 0, lat: a.CENTER_LAT, lng: a.CENTER_LON, address: a.ADDRESS && a.ADDRESS.replace(/\s+/g, ' ').trim(), city: a.CITY, rings: geometry.rings });
    }
    if (data.features.length < 1000 && !data.exceededTransferLimit) return out;
  }
}

async function osmPitches() {
  for (const url of OVERPASS) {
    try {
      const data = await getJson(url, { data: OSM_QUERY });
      return data.elements.filter((e) => e.tags.sport.split(';').includes('tennis'))
        .map((e) => ({ at: [e.lon ?? e.center.lon, e.lat ?? e.center.lat], lit: e.tags.lit }));
    } catch (e) { console.error(`OpenStreetMap mirror failed: ${e.message}`); }
  }
  throw new Error('No OpenStreetMap mirror answered; courts.json is unchanged');
}

async function cityTennisList() {
  const data = await getJson(`${LA_CITY}?${new URLSearchParams({ where: "LocationType IN ('Free Tennis','Pay Tennis')", outFields: 'LocationType,LocationName,GeoLat,GeoLong', returnGeometry: false, f: 'json' })}`);
  return data.features.map(({ attributes: a }) => ({ kind: a.LocationType === 'Pay Tennis' ? 'pay' : 'free', name: a.LocationName, at: [Number(a.GeoLong), Number(a.GeoLat)] }));
}

async function main() {
  const file = (p) => fileURLToPath(new URL(p, import.meta.url));
  const target = file('../assets/data/courts.json');
  const before = JSON.parse(readFileSync(target, 'utf8'));
  const [parks, pitches, cityList] = await Promise.all([countyParks(), osmPitches(), cityTennisList()]);
  // A source that answers with a fraction of its data must not erase half the catalogue.
  if (parks.length < 2000 || pitches.length < 2000 || cityList.length < 40) throw new Error(`Short read (${parks.length} parks, ${pitches.length} pitches, ${cityList.length} city sites); courts.json is unchanged`);
  const { courts, warnings } = buildCourts({ parks, pitches, cityList, facts: JSON.parse(readFileSync(file('court-facts.json'), 'utf8')) });

  const old = new Map(before.courts.map((c) => [c.id, c]));
  const now = new Map(courts.map((c) => [c.id, c]));
  let changes = 0;
  const say = (line) => { changes++; console.log(line); };
  for (const c of courts) {
    if (!old.has(c.id)) { say(`+ ${c.id}`); continue; }
    const o = old.get(c.id);
    Object.keys(c).filter((k) => JSON.stringify(c[k]) !== JSON.stringify(o[k] ?? null)).forEach((k) => say(`~ ${c.id} ${k}: ${JSON.stringify(o[k] ?? null)} -> ${JSON.stringify(c[k])}`));
  }
  for (const id of old.keys()) if (!now.has(id)) say(`- ${id}`);
  warnings.forEach((w) => console.log(`! ${w}`));
  if (!changes) { console.log(`No change. ${courts.length} sites.`); return; }

  const metadata = { ...before.metadata, last_updated: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }) };
  writeFileSync(target, `{\n"metadata": ${JSON.stringify(metadata, null, 2)},\n"courts": [\n${courts.map((c) => JSON.stringify(c)).join(',\n')}\n]\n}\n`);
  console.log(`${courts.length} sites written. Now: node scripts/export-courts-seed.mjs > supabase/seed.sql`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e.message); process.exit(1); });
