// The catalogue rules: how sources are matched, and what every published record must satisfy.
//   node test/courts/catalogue.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCourts } from '../../scripts/refresh-courts.mjs';

/* ---------- matching, on a tiny made-up county ---------- */
const square = (lng, lat, d = 0.001) => [[[lng - d, lat - d], [lng + d, lat - d], [lng + d, lat + d], [lng - d, lat + d], [lng - d, lat - d]]];
const park = (name, agency, lng, lat, tennis, access = 'Open Access') => ({ name, agency, access, tennis, lat, lng, address: '1 Main St', city: 'Los Angeles', rings: square(lng, lat) });
const facts = {
  la_city: { checked: '2026-01-01', free: { fee: 'on the free list', link: 'https://x/free' }, other: { fee: 'not on the pay list', link: 'https://x/free', play: 'walk-on' }, pay: { fee: 'pay', link: 'https://x/pay', play: 'reserve' } },
  agencies: {
    'Los Angeles, City of': { sites: { 'Gone Park': {} } },
    'Testville, City of': { link: 'https://t/', play: 'walk-on', checked: '2026-01-01', sites: { 'Lit Rec. Center (City of Testville)': { tier: 'free', fee: 'Free.', play: null, count: 9, lights: 'yes' } }, skip: { 'Paddle Park': 'paddle tennis' } }
  },
  extra: []
};
const built = buildCourts({
  facts,
  parks: [
    park('Free Park', 'Los Angeles, City of', -118.30, 34.00, 2), park('Pay Park', 'Los Angeles, City of', -118.40, 34.00, 4),
    park('Other Park', 'Los Angeles, City of', -118.50, 34.00, 1), park('Locked Park', 'Los Angeles, City of', -118.60, 34.00, 1, 'Restricted Access'),
    park('Quiet Park', 'Testville, City of', -118.30, 34.10, 0), park('Lit Rec. Center (City of Testville)', 'Testville, City of', -118.40, 34.10, 3),
    park('Paddle Park', 'Testville, City of', -118.45, 34.10, 5), park('No Courts Park', 'Testville, City of', -118.50, 34.10, 0),
    park('School', 'Some Unified School District', -118.55, 34.10, 6)
  ],
  pitches: [
    { at: [-118.3002, 34.0002], lit: 'yes' }, { at: [-118.2986, 34.0] },           // inside Free Park; 37 m outside its line
    { at: [-118.3002, 34.1002], lit: 'no' }, { at: [-118.2986, 34.1], lit: 'no' }  // inside Quiet Park; the second is next door
  ],
  cityList: [{ kind: 'free', name: 'FREE', at: [-118.301, 34.0] }, { kind: 'pay', name: 'PAY', at: [-118.401, 34.0] }, { kind: 'free', name: 'NOWHERE', at: [-119, 35] }]
});
const by = Object.fromEntries(built.courts.map((c) => [c.id, c]));
assert.deepEqual(Object.keys(by).sort(), ['free-park-la', 'lit-recreation-center-testville', 'other-park-la', 'pay-park-la', 'quiet-park-testville'],
  'restricted, skipped, court-less and school sites stay out');
assert.equal(by['free-park-la'].count_note, null, 'a court just outside the park line fills the gap in the count');
assert.equal(by['free-park-la'].lights, 'some', 'one lit court of two is "some"');
assert.equal(by['quiet-park-testville'].court_count, 1, 'a court next door is not added when the County count is already met');
assert.equal(by['quiet-park-testville'].tier, 'unconfirmed', 'no official price means unconfirmed, never free');
assert.equal(by['pay-park-la'].tier, 'low-cost');
assert.equal(by['pay-park-la'].count_note, 'County inventory only; none drawn on OpenStreetMap');
assert.deepEqual([by['free-park-la'].fee, by['other-park-la'].fee], ['on the free list', 'not on the pay list']);
assert.deepEqual([by['lit-recreation-center-testville'].court_count, by['lit-recreation-center-testville'].lights_source], [9, 'city'], 'the city page beats the inventory');
assert.deepEqual(['other-park-la', 'pay-park-la', 'quiet-park-testville', 'lit-recreation-center-testville'].map((id) => by[id].play), ['walk-on', 'reserve', 'walk-on', null],
  'walk-on or reserve comes from the City list or the city page; one site can opt out');
assert.equal(built.warnings.length, 2, 'an unmatched City entry and a fact for a vanished park both warn');

/* ---------- the published file ---------- */
const { courts } = JSON.parse(readFileSync(new URL('../../assets/data/courts.json', import.meta.url), 'utf8'));
assert.equal(new Set(courts.map((c) => c.id)).size, courts.length, 'ids are unique');
for (const c of courts) {
  const say = (what) => `${c.id}: ${what}`;
  assert.match(c.id, /^[a-z0-9-]{3,64}$/, say('id fits the database'));
  assert.ok(c.lat > 33.3 && c.lat < 34.9 && c.lng > -119 && c.lng < -117.6, say('pin is in LA County'));
  assert.ok(['free', 'low-cost', 'unconfirmed', 'private'].includes(c.tier), say('known tier'));
  assert.ok(c.court_count === null ? c.count_note : c.court_count >= 1 && c.court_count <= 200, say('a count, or a reason there is none'));
  assert.ok([null, 'yes', 'no', 'some'].includes(c.lights) && !!c.lights === !!c.lights_source, say('lights carry their source'));
  assert.ok([null, 'walk-on', 'reserve'].includes(c.play), say('known way to get a court'));
  assert.ok(c.metro === 'LA' && c.sports.length && Array.isArray(c.live_reports), say('schema fields'));
  if (c.tier !== 'private') assert.match(c.fee_url, /^https:\/\//, say('public sites link to an official page'));
  if (c.tier === 'free' || c.tier === 'low-cost') assert.ok(c.fee && c.checked, say('a stated price has its words and the date it was read'));
}
console.log(`  ok   ${courts.length} sites; matching rules hold`);
