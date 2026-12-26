# Shared Run: one run on two phones

Date: 2026-12-26. Branch `claude/adoring-cray-0meml1`. Ships as v1.8.0.

## The ask

Owner, 2026-12-26: "What's next to innovate for the 2 player types", then "Build Shared Run".

## The issue

- Court Run serves one person; tennis takes two, often in two cars. City of LA rules say a court cannot be held by one person and
  two players must be present (search extract of commission report 24-166; the site refuses automated reading), so arriving at
  different parks costs the court.
- Matching strangers by level is crowded (PlayTennisLA, SMAXH, Play Tennis, Doyouplay) and needs a crowd; there have been 2 games.
  A shared run is useful to the first pair, and every one brings a second player. The record needs two.

## What it does

- **Share** on the run's card makes a link (the phone's share sheet, or a copied link). No name and no account is asked for.
- Whoever opens it is on the same run. "It's full" or Skip on one phone moves them all; "Right away" or "Waited" tells the others
  "Your partner got a court" with directions.
- The card says whether the link has been opened: "link not opened yet", then "2 going".
- Survives a reload on both sides. Three hours, eight players, deleted after a day.

## Decisions

- **Its own small table, not a pickup:** a pickup is public and asks for a name. A run between friends should do neither.
- **Only courts are shared**, never a position, and the card says nothing about where the other player is.
- **Two taps at one court are one move.** Each tap names the court it was made at; if the run has left it, the tap changes nothing.
- **One stop is one report**, whoever taps, like "one game is one report".
- The page asks the database every 10 seconds and on coming back to it. Realtime would need the table to be readable by everyone.

## The walk (two phones, real page, real local database)

- A club player shares from Penmar; a newbie opens the link, with no sign-up. The club player finds it full: the newbie's phone shows Marine
  Park 1.8 seconds later. The newbie's phone drops the page, reopens at stop 2, and gets a court; the club player sees where.
- Two reports, two courts, two players. No position in the database.
- **Found and fixed:** the partner's map kept the full court yellow until the next refresh; a focus box around the court on opening
  the link; two messages that pushed "Skip" off a small phone; an expired link that said nothing after a finished run.

## Not done

- **A closed page hears nothing.** The partner sees the move on opening the page again. Push alerts are the upgrade.
- "Your partner" is used for groups of three to eight as well.
- Ending a run on one phone does not tell the other.
