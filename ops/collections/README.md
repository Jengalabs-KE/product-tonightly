# The 12 curated collections

**What they are for:** on day one of the beta the Explore tab shows 12 hand-picked lists. Each one answers a real group moment ("Friday night in Westlands", "Tables for 8 or more"). The feed ranks published collections from `curated_collections` (B25).

| # | ID | Title | Kind | Size |
| --- | --- | --- | --- | --- |
| 1 | `friday-westlands` | Friday night in Westlands | Places | 10–15 |
| 2 | `big-table` | Tables for 8 or more | Places | 12–20 |
| 3 | `sunday-brunch` | Sunday brunch | Places | 10–15 |
| 4 | `rooftops` | Rooftops and views | Places | 8–12 |
| 5 | `under-1500` | Good food under KSh 1,500 a head | Places | 15–20 |
| 6 | `after-work` | After-work drinks near the office | Places | 10–15 |
| 7 | `live-music-week` | Live music this week | Events | 6–15 |
| 8 | `day-pass` | Pool day passes and staycations | Places (hotel offers) | 6–12 |
| 9 | `family-saturday` | Saturday with the kids | Places | 10–15 |
| 10 | `birthday-night` | Birthday dinners | Places | 10–15 |
| 11 | `new-this-month` | New this month | Places | 5–12 |
| 12 | `big-events-2027` | Big dates in Nairobi this year | Events | 8–20 |

Full rules (must, prefer, never, spread, re-check days, publish date) are in `collections.toml`. **No venue is picked here.** Venues are chosen only after a person has checked them.

## How a collection gets built

1. During the top-500 check, the curator asks the questions the collections need (groups of 6 or 8, rooftop, brunch, cake, kids, happy hour). The script in `messages/claim-it-free.md`, section 6, has them.
2. The curator tags venues that meet a collection's `must` rules in the checklist's `collections` column, for example `friday-westlands;big-table`.
3. Check readiness:

   ```bash
   python3 ops/tools/opscheck.py collections ops/venues/top500-checklist.csv
   ```

   It counts tagged venues that are checked and fresh (inside `recheck_days`) and says how many more each place collection needs. Event collections are filled from the events feed.
4. In the console, build the collection: title and occasion from `collections.toml`, items in the order the `prefer` rules give. Publish when it reaches `min_items`.
5. Re-check members on the `recheck_days` cycle. Drop any member that closes, opts out or fails a check, the same day.

## Why these 12

They follow the core jobs in `docs/product/02` (decide where a group goes: Friday night, dinners, birthdays, after work, weekends) and the launch categories in doc 16 (Food, Drinks, Nightlife, Events, partner hotels, business). Each is answerable from facts we can lawfully hold and check: hours, seats, booking method, price band and venue-confirmed details. None depends on a Google or vendor rating.

Swap a collection only with the founder's yes, and keep the count at 12 (`opscheck.py validate` checks it).
