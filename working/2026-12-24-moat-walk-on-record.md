# The moat: the walk-on record

Date: 2026-12-24 (LA). Branch `claude/adoring-cray-0meml1`. Ships as v1.5.0.

## The ask

Owner, 2026-12-24: "Is the map innovative", then: "Agree /ponytail decide and build on our moat. Read into the court activity
and neartennis apps for context". The decision was delegated; it is recorded here and in `docs/project-conventions.md`.

## What the two apps are (read 2026-12-24 from their App Store listings and websites; the apps were not installed)

| | Court Activity | NearTennis | PickUp |
|---|---|---|---|
| Platform | iPhone app, website directory | iPhone app, indoor-club website | any browser |
| Coverage | 721 places, 7 states, 5 sports; about 230 pages in LA County | about 200,000 courts from OpenStreetMap, 1,601 checked clubs | 303 tennis sites, LA County only |
| Facts | from official pages; unknown stays unknown | OpenStreetMap plus checked club facts, each with a quote | official pages, every source shown |
| Busy or not | players report Empty to Full near the court; recent only | none | live reports, and now the record |
| Playing with people | none | none | pickups, invitations, friends, results |
| US ratings | 2 | 1 | not on a store |

Mar Vista on Court Activity: 4 courts, lights "Not listed", "No reservation listed". Here: 6 courts, lit, walk-on.

**Correction:** the earlier answer said sourced facts set PickUp apart. Court Activity follows the same rule. Facts are the
entry ticket; a competitor can copy them in a week.

## Decision

**The moat is the walk-on record: what players found at this court, on this kind of day, at this hour.** It cannot be copied or
bought, only collected; it gets better with every report; and it answers the question the page's title asks. Neither app's
listing offers it.

Root cause of not having it: `court_reports` has kept every report since v1.2.0, and the page only ever read the last 90 minutes.

## What shipped

- `0007_court_history.sql`: reports by court, weekday or weekend, and time band in Los Angeles. A player counts once per court, day
  and band. Nothing shows below 3 reports from 2 players. Reports older than a year drop out. It arrives inside `courts_live`.
- Order of evidence: live report, too dark, the record, the guess. The panel says which one is speaking, and "Usually" lists the record.
- **"Where can I walk on now?"** on the map: one answer, the best walk-on court near you, with the reason. A toss-up costs 3 extra
  miles, a full court 8. The position stays in the browser. Without it, the middle of the map is used and the panel says so.
- **Too dark:** a site without lights is never "open" after dusk, a site with unconfirmed lights is at best a toss-up, and
  after 10 PM all are dark.
- **"Likely full" needs a reason.** Since v1.4.0 most sites have no known demand, and the guess called 280 of 303 full at 6 PM on a
  weekday. Those are now a toss-up.

## Assumptions for the owner to correct

- Lights go off about 10 PM everywhere (Santa Monica's page says 10 PM, a third-party guide says so for Echo Park; most sites do not say).
- 3 reports from 2 players are enough to show. Two thirds saying the same thing decides; otherwise it is a toss-up.
- Straight-line miles, not driving time: driving time is a paid Google request on every tap.

## Not done

- **The record is empty until `0007` is on the live database** (`scripts/provision-supabase.sh`) and two players have reported.
- A report is not checked against the player's position; Court Activity does check. Upgrade when strangers start reporting.
- No reminder to report after a pickup. That is the next step: the game is where the report comes from.
