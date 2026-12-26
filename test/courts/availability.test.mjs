// The availability rules in assets/js/app.js: darkness, the walk-on record, and the "walk on now" pick.
//   node test/courts/availability.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// app.js is a plain page script: run it with just enough of a page to define its functions.
const page = vm.createContext({ window: {}, document: { addEventListener() {} }, setTimeout() {}, console });
vm.runInContext(readFileSync(new URL('../../assets/js/app.js', import.meta.url), 'utf8'), page);
const { isDark, laClock, scoreAvailability, availabilityNote, bestWalkOn, nextStop } = page;
const at = (s) => new Date(s);

/* ---------- the clock and the sun, checked against published Los Angeles twilight ---------- */
assert.deepEqual([isDark(at('2026-12-24T17:05:00-08:00')), isDark(at('2026-12-24T17:25:00-08:00'))], [false, true], 'winter dusk ends about 5:16 PM');
assert.deepEqual([isDark(at('2026-06-21T20:25:00-07:00')), isDark(at('2026-06-21T20:50:00-07:00'))], [false, true], 'summer dusk ends about 8:37 PM');
assert.deepEqual([isDark(at('2026-03-20T06:15:00-07:00')), isDark(at('2026-03-20T06:45:00-07:00'))], [true, false], 'spring dawn starts about 6:30 AM');
assert.equal(JSON.stringify(laClock(at('2026-12-26T02:30:00Z'))), JSON.stringify({ hour: 18, weekend: false, band: 4 }), 'Friday evening in LA, already Saturday in UTC');
assert.equal(laClock(at('2026-12-27T10:00:00-08:00')).weekend, true);

/* ---------- status ---------- */
const court = (o) => ({ id: 'x', tier: 'free', play: 'walk-on', lights: 'yes', court_count: 12, demand_tier: 'low', lat: 34, lng: -118.4, history: [], ...o });
const noon = at('2026-12-23T12:00:00-08:00'), evening = at('2026-12-23T18:00:00-08:00'), late = at('2026-12-23T23:00:00-08:00');
const status = (o, t) => scoreAvailability(court(o), t).status;
assert.equal(status({ lights: 'no' }, noon), 'open');
assert.equal(status({ lights: 'no' }, evening), 'dark', 'no lights after sunset is never open');
assert.equal(status({ lights: null, demand_tier: 'low', court_count: 12, history: [{ weekend: false, band: 4, reports: 3, said_open: 3, said_full: 0 }] }, evening), 'toss', 'unconfirmed lights after sunset never promise a court');
assert.equal(status({}, late), 'dark', 'lights are off after 10 PM');
assert.equal(status({ last_reported_availability: { status: 'open', timestamp: at('2026-12-23T22:50:00-08:00').toISOString() } }, late), 'open', 'a player on the ground beats every rule');
assert.equal(status({ tier: 'private' }, late), 'full', 'private stays full (FR-15)');

assert.deepEqual([status({ demand_tier: null, court_count: 1 }, evening), status({ demand_tier: 'high', court_count: 1 }, evening)], ['toss', 'full'], 'a guess says full only where demand is known');

const seen = (said_open, said_full, reports) => ({ history: [{ weekend: false, band: 4, reports, said_open, said_full }], court_count: 1, demand_tier: 'high' });
assert.deepEqual([status(seen(4, 1, 6), evening), status(seen(1, 5, 6), evening), status(seen(2, 2, 4), evening)], ['open', 'full', 'toss'], 'two thirds decides, else toss-up');
assert.equal(status(seen(6, 0, 6), noon), 'full', 'a record for another time of day is not used: this is the guess for a busy one-court site');
assert.equal(availabilityNote(scoreAvailability(court(seen(4, 1, 6)), evening), court({})), '4 of 6 reports said open on weekdays 5–9 PM.');
assert.equal(availabilityNote(scoreAvailability(court({}), noon), court({})), '', 'a guess gets no sentence that sounds like knowledge');

/* ---------- the pick ---------- */
const here = { lat: 34, lng: -118.4 };
const near = (id, miles, o) => court({ id, lat: 34 + miles / 69, ...o });
const pick = (list, t = evening) => (bestWalkOn(list, here, t) || { court: {} }).court.id;
const open = seen(6, 0, 6), full = seen(0, 6, 6);
assert.equal(pick([near('near-full', 1, full), near('open', 4, open)]), 'open', 'an open court is worth a few more miles');
assert.equal(pick([near('near-full', 1, full), near('far-open', 20, open)]), 'near-full', 'but not twenty');
assert.equal(pick([near('one-court', 1, { court_count: 1, demand_tier: null }), near('six-courts', 3, { court_count: 6, demand_tier: null })]), 'six-courts', 'a guess about one court is not worth the shorter drive');
assert.equal(pick([near('one-court', 1, open), near('six-courts', 3, open)]), 'one-court', 'unless players found it open');
assert.equal(pick([near('reserve', 0, { ...open, play: 'reserve' }), near('dark', 0, { lights: 'no' }), near('walk', 5, open)]), 'walk', 'never a reservation court or a dark one');
const justFull = { last_reported_availability: { status: 'full', timestamp: new Date(evening - 5 * 60000).toISOString() } };
assert.equal(pick([near('just-full', 1, justFull), near('far', 15, {})]), 'far', 'never where a player has just found it full');
assert.equal(pick([near('maybe-lit', 1, { lights: null }), near('lit', 5, {})]), 'lit', 'after dark, confirmed lights are worth the longer drive');
assert.equal(pick([near('a', 1, open)], late), undefined, 'nothing at 11 PM');

/* ---------- the court after this one ---------- */
const trio = [near('a', 1, open), near('b', 2, open), near('c', 3, open), near('other-filter', 2, open)];
const next = (run, list = trio, t = evening) => (nextStop(list, { ids: ['a', 'b', 'c'], tried: [], ...run }, list.find(c => c.id === run.id), t) || {}).id;
assert.deepEqual([next({ id: 'a' }), next({ id: 'b', tried: ['a'] }), next({ id: 'c', tried: ['a', 'b'] })], ['b', 'c', undefined], 'each court once, only what the player asked for, then the end');
assert.equal(next({ id: 'a' }, [near('a', 1, open), near('b', 40, open)]), undefined, 'never a next court 39 miles away');
assert.equal(next({ id: 'a' }, trio, late), undefined, 'no next court after the lights go off');
console.log('  ok   darkness, the walk-on record, the walk-on-now pick and the court after it');
