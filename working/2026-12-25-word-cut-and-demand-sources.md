# Word cut, two walks, and where demand data can come from

Date: 2026-12-25 UTC (evening of 2026-12-24 in LA). Branch `claude/adoring-cray-0meml1`. Ships as v1.5.1.

## The asks

- Owner: "Look into source for demand data, maybe x or Reddit or forums and chatting".
- Owner: "Merge to main then plan a word count cut and verification. Before committing Act as a newbie and as a club level player
  to validate". v1.5.0 (`4d793b7`) was merged to `main` by fast-forward and is live; this cut is on the branch, not merged.

## The cut

One rule: a word stays only if it helps a player pick a court, get on it, or judge how sure we are.

| Words (same counter, desktop, Saturday 10 AM) | v1.5.0 | v1.5.1 |
|---|---|---|
| First screen, without court rows and map | 135 | 79 |
| Court panel, average of 303 | 78 | 47 |
| Mar Vista, the fullest panel | 130 | 79 |
| All 303 list rows | 3,034 | 2,551 |

- **Said twice:** the map legend repeated the counters; the sidebar repeated the Slam pill; the price text repeated the booking row.
- **Empty:** "None yet", "No record yet" and "Toss-up" on 296 rows are gone. No word on a row means toss-up.
- **Jargon:** "Heuristic estimate" is "Our guess, no player report"; "Access tier" is "Price"; "Demand tier" is "Demand".
- **A false sentence is gone:** a guess used to say "moderate demand expected" at sites with no known demand.
- **The header clock is gone:** it showed the device's time zone, not Los Angeles.
- **Not cut:** amounts, official links, check dates, "not confirmed", sources. A script compared all 303 sites before and after: no
  amount and no doubt was lost. The Gardena fee schedule's own date went; its link and check date stay.
- `test/browser/check-offline.cjs` holds a word budget: first screen 90, fullest panel 95.
- **Not cut:** the signed-in sheets (Mine, Friends, Invite, Result, Vote, Profile).

## The two walks

**Newbie, phone, Santa Monica, Saturday 10 AM, "where do I play, and is it free?"**
- Before: the button chose a park with one court. Now a guess about one or two courts counts as 4 more miles; it chose Marine Park
  (3 courts, free, 1.7 miles). Price, booking, lights, address and Directions are on the screen without scrolling.
- Still weak: 0 "likely open" and 296 toss-ups; the list starts with 109th Street, far from the player.

**Club player, desktop, Tuesday 6:30 PM, "lit, bookable, what does it cost?"**
- Lighted + Reserve gives 11 sites; Cheviot Hills shows $10 before 4 PM, otherwise $14, 14 courts, lit.
- Still weak: "Likely full" is a guess, and it is the one thing this player came for. Hence the sources below.

## Demand sources

Today 19 of 303 sites have a level, all typed in by hand, without a source.

| Source | What it holds | Verdict |
|---|---|---|
| Our own reports and pickups | court, day, hour, open or full | the moat; nobody else can supply it |
| [Mark Gozonsky's court guide](https://freepublictenniscourts.com/) | 200 posts by one player who visited the county's courts; a crowd remark for about 24 of our sites, 20 of them without a level today | best first fill; link each remark, ask the author first |
| City booking records | hours booked per court at the 9 City pay sites | the only hard numbers; ask Recreation and Parks under the Public Records Act |
| [PlayTennisLA](https://playtennisla.com/) | public posts with court, day and hour | a competitor; ask, do not copy. Its terms did not load for us |
| X | posts at $0.005 each, counts at $0.005 a request | cheap; posts rarely name a court and hour. Not tested |
| Reddit | player talk | closed to new API users since 2026-10-31, the rest ends March 2027 (trade press); its terms bar revenue use without approval. Ask a question there, do not collect |
| Google "popular times" | how busy a whole park is | not in the official API; the terms bar scraping |
| Discord, Meetup, The Tennis Garage | players at Mar Vista and Penmar | not data: a place to find the first reporters |

**Conflict found:** we call Barrington "low" demand; the guide says to expect a wait. The level needs a source, like a price.

**Not checked:** RAND's counts of LA park users, the City's needs assessment and the City's booking pages refused our reader.
No demand level was changed.
