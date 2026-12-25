# "Did you get a court?" after every pickup

Date: 2026-12-25. Branch `claude/adoring-cray-0meml1`. Ships as v1.6.0.

## The ask

Owner, 2026-12-25: "Build the "Did you get a court?" prompt after every pickup". It is the next step named in
`2026-12-24-moat-walk-on-record.md`: the game is where the report comes from.

## What it does

- A card at the top of the sidebar asks each player of a finished pickup: **Right away / Waited / No court / Didn't go**.
- Asked one hour after the start, or as soon as the result is saved, for a week. Only the organiser and players who joined.
- **One game, one report.** The first answer settles it for the group and the card leaves the others' screens. Four friends
  are one visit, not four; otherwise one evening would pass the "3 reports by 2 players" rule by itself.
- **Stamped with the hour of the game**, not of the tap, so a Sunday answer about Saturday 9 AM lands in Saturday 9 AM.
- **Games cancelled after their start are asked about too.** "No court" is a common reason to call a game off; leaving those out
  would make every court look easier than it is. Games called off before the start are not.
- An answer within 90 minutes of the start is also a live report, with its true age.

## How

- `0008_court_check.sql`: `pickups.court_status`, `answer_court()`, and `ask_court` on `my_pickups`. `court_history` is unchanged.
- No new schedule and no notification: the page asks `my_pickups`, which it already reads. A database without 0008 asks nothing.
- `shortcut:` "Didn't go" is remembered on the device only.

## The two walks (real page, real local database, phone and desktop)

- **Newbie who joined:** one tap, thanks, gone; the card is on the first screen.
- **Club player who organised:** the card had left their screen after the newbie's answer. A second game, cancelled ten minutes
  in, was asked about at once; "Didn't go" stayed answered after a reload and wrote no report.
- Fixed on the way: teal buttons on a teal card; the signed-in phone header, where the Slam icon covered the name; four counters
  after dark that wrapped on phones.

## Not done

- No push or email: a player sees the card the next time they open the page.
- The first answer wins, also when the players disagree.
- Not on the live database until `scripts/provision-supabase.sh` has run.
