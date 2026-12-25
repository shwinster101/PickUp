# Every public tennis site in LA County, and a repo audit

Date: 2026-12-24 (LA). Branch `claude/adoring-cray-0meml1`, from `main` at `f4434d8` (v1.3.4). Ships as v1.4.0.

## The ask

Owner: "Audit (look up ponytail audit skill) opencourt and create a tool that maps and tracks all the LA free public
access courts, any associated pricing with a link, how many courts and lights, and of course location. /ponytail the
map using similar maps Api as the primary map interface." Then: "I mean pickup", "Shwinster101", "Use extra effort",
"Tennis courts".

Read as: this repository; tennis only; the Google Maps interface already here stays the primary one.

## Issue and root cause

- The page listed 20 hand-typed sites. LA County has about 300.
- **Root cause of the wrong facts:** nothing tied a record to a source. Checked against the City and County data, two
  "free" sites are pay (Riverside Drive, Poinsettia), Riverside's and Owen Park's pins were about 3 km off, 8 of the 20
  court counts differ, and no source shows any tennis court at MacArthur Park.
- **Root cause of the blank map:** Google's script tag was `async`, so it could finish before `app.js` had defined
  `initMap`. Live site: 2 of 9 fresh loads showed no pins. With `app.js` held back 3 seconds: 0 of 3 before, 3 of 3 after.

## What shipped

- `scripts/refresh-courts.mjs` rebuilds `assets/data/courts.json` from three open sources plus `scripts/court-facts.json`
  (hand-read city pages). It prints every change since the last run, warns when a City entry or a hand fact no longer
  matches, and writes nothing when a source fails or answers short. **Re-running it is how the catalogue is tracked.**
- The catalogue: **303 sites** (301 public, 1,007 courts; 2 private kept from before). Price: 93 free, 21 pay,
  187 not confirmed. Lights: 128 lighted, 10 not, 165 not confirmed.
- The page: price with its official link and the date it was read, lights with who says so, court count with any
  disagreement between sources, address. New filters: Lighted, Price unknown. The list and counts follow the map view;
  far out, pins shrink to dots.
- **Facts come from `courts.json`; the database adds only what players did.** Before, a configured backend replaced the
  JSON, so a correction reached nobody until the database was seeded again.
- Migration `0006` adds the `unconfirmed` tier. The seed switches off a site that left the catalogue; it never deletes one.

## Sources

| Fact | Source |
|---|---|
| Park, owner, address, count | LA County "Countywide Parks and Open Space" (2016 inventory) |
| Pin, fallback count, `lit` tags | OpenStreetMap (ODbL, credited on the page) |
| City of LA free or pay | Recreation and Parks facility list: 48 free, 9 pay; all 57 matched to a site |
| Price, link, official counts and lights | City pages, read 2026-12-24, in `scripts/court-facts.json` |

- The City of LA, Burbank, Glendale, West Hollywood, Manhattan Beach, Downey, Arcadia and Diamond Bar sites refuse automated
  reading. For those, the facts come from search extracts of the official pages, not the full page.
- Links in the County inventory are not used: many are dead, and San Fernando's now lands on a gambling site.

## Assumptions for the owner to correct

- A City of LA court that is not on the pay list is shown as free (14 sites). The City says every court that is not a
  reservation court is free open play. The panel says exactly that for those 14.
- ~~Santa Monica: the FAQ says five parks are free drop-in; the same page lists a $4 / $5 drop-in fee.~~ Corrected in v1.4.1:
  the page's opening line ties that fee to same-day drop-in at Reed and Ocean View only.
- LA County parks: the fee table says $15 per court per hour for individuals and does not mention walk-on play. Shown as
  not confirmed. **One phone call would settle 30 sites.**
- "Low-cost (< $20/hr)" now reads "Pay": South Pasadena charges $30.
- MacArthur Park Courts left the catalogue. Douglas Park lost its pickleball tag (the city lists tennis there).

## Left out on purpose

- Schools, private clubs, conservancy land, Venice Beach paddle tennis, Runyon Canyon (its only nearby court is outside
  the park), four Long Beach parks the city does not list.
- Seen on OpenStreetMap, public access not confirmed: Bluff Creek Fields, Oberrieder Park, Steve Soboroff Court Park and The
  Sports Park (Playa Vista), Hyssop Park (Santa Clarita), Oakridge Estate Park, Dignity Health Sports Park. Skyline Ranch
  Park (Santa Clarita) is on the city page but has no mapped position.

## Walk on or reserve (v1.4.1)

Owner, 2026-12-24: "There are some spots like Mar vista rec center that don't take the reservation if there is an open court
you can play". Read as: no reservations there; if a court is open, you play. Mar Vista was one of the 14 inferred sites, so this
confirms it. The City's rules for its non-pay courts say the same: walk-up patrons are welcome, first come, first served.

| `play` | Sites | From |
|---|---|---|
| walk-on | 116 (323 courts, 64 sites lighted) | City of LA free and other courts 62, Long Beach park court rules 13, Arcadia, San Dimas, Glendale, Burbank, Santa Clarita, Monterey Park, Santa Monica, Diamond Bar pages 41 |
| reserve | 20 | City of LA pay list 9, Torrance 8, Reed, Ocean View, El Segundo |
| not confirmed | 165 | no source says; includes the 30 County parks and 10 pay sites |

The page says "Takes reservations", because that does not mean an open court is refused: Reed and Ocean View allow same-day drop-in for a fee.

## Audit findings

Must fix
1. Blank map when Google loads first. **Fixed here.**
2. Free courts that charge, pins kilometres off. **Fixed here.**
3. `PickUpHasura/firebase_key.json` still holds a Google service-account private key in a public repository. Owner:
   disable the key in Google Cloud.

Should fix
4. Nothing checks a push to `main` before it goes live (`.github/workflows/pages.yml`). Add `sh scripts/check.sh` before the upload.
5. The tournament calendar ends on 2027-01-31 (`assets/data/grand-slams.json`): after that the page says "Australian Open
   just finished" all year. Add the 2027 dates.
6. On a copy without a backend, reports never expire (`hydrateReportsIntoCourts`): a week-old report reads "1 in the last
   90 min". Filter by `REPORT_TTL_MINUTES`.
7. "Copy link" in the court panel has no fallback (`wirePickupButtons`); the one in Mine does (`copyShareLink`). Use one.
8. The developer notice "Add your Google Maps API key" was shown to visitors on a slow connection and stayed over the
   loaded map. **Fixed here.**

Nice to have
9. Delete the Advanced Markers path (`useAdvancedMarkers`, `libraries=marker`): no Map ID is configured and no test runs it.
10. Delete the committed `test/e2e/__pycache__/*.pyc` and ignore the folder.
11. Pin `supabase-js` with an `integrity` hash: the page trusts whatever the CDN returns.

## Verification

- `sh scripts/check.sh --backend`: GATE PASSED, 183 backend assertions, catalogue test over all 303 sites.
- `test/provision/run.sh`: 40 assertions. Stand-in smoke: 44 of 44. `two-browsers.cjs`: 8 of 8.
- `check-offline.cjs` (now fails unless every court has a pin, with `app.js` held back): 303 pins. `check-backend.cjs`: errors [].
- Against the live database, read only: 303 pins, "Shared data · live"; a site the database does not have shows its facts and
  says reports and pickups are not open yet.

## Not done

- **The live database is not seeded again** (no token here). Until then the 284 new sites have no reports or pickups, and
  starting a tennis pickup at Douglas Park is refused. `scripts/provision-supabase.sh` applies `0006` and the seed.
- No physical visit: counts and lights are what the sources say.
