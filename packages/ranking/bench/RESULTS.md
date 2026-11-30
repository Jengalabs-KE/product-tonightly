# Latency check (plan/04 B25: p95 under 300 ms)

Run on the server `jenga-cloud` (4 cores, shared with other build sessions) on 30 Nov 2026, against
`tonightly_b25_scale`: 10,285 live places (10,000 open-data Nairobi places copied read-only from the
shared database, plus B33's 315 made-up ones) and 5,142 live events (5,000 invented, plus B33's 150),
every place and event with a 1,024-number vector from the local hashing embedder.

848 calls: the 50 relevance queries and 20 everyday ones (each twice: text only, and with a query
vector), and every feed 24 times, for signed-out visitors and each fixture person, from six spots
around Nairobi. Times are what the API would see: parsing, the query vector, the database call and
the mix rules.

| Call | Runs | p50 ms | p95 ms | Max ms |
| --- | ---: | ---: | ---: | ---: |
| feed:business_this_month | 24 | 37 | 42 | 44 |
| feed:collections | 24 | 7 | 28 | 28 |
| feed:deals | 24 | 6 | 8 | 10 |
| feed:events_tonight | 24 | 18 | 20 | 20 |
| feed:for_you | 24 | 153 | 167 | 178 |
| feed:friends | 24 | 8 | 11 | 14 |
| feed:nearby | 24 | 86 | 110 | 111 |
| feed:new_this_week | 24 | 71 | 75 | 79 |
| feed:opening_soon | 24 | 11 | 14 | 14 |
| feed:right_now | 24 | 40 | 58 | 60 |
| feed:this_weekend | 24 | 34 | 38 | 38 |
| feed:trending | 24 | 10 | 11 | 12 |
| search+vector | 280 | 51 | 199 | 383 |
| search | 280 | 39 | 135 | 157 |
| **All, one at a time** | 848 | 38 | **170** | 383 |
| **All, 4 at once** | 848 | 78 | **351** | 856 |

Load average on the server during the run: 7.7 (other sessions were building). With 4 callers at
once on a loaded 4-core machine the p95 is 351 ms; production runs on its own database.

## How it got here

The first run was far off (For You 1.6 s, one Nearby call 18 s). The fixes, in order:

1. Taste match as one sparse-vector product per row, hard limits as plain array tests, so the
   planner inlines them (they were per-row subqueries).
2. An always-false filter on an empty list wrecked the row estimates; each limit test is now skipped
   when the person has no such limit.
3. `st_dwithin` on geography makes the planner expect one row; a box test plus an exact distance
   (`ranking.within`) estimates sanely. This was the 18-second Nearby.
4. Slim row types (`ranking.pdoc`, `ranking.prow`, `ranking.edoc`, `ranking.erow`) instead of whole
   table rows, so the 4 KB embedding and long text are never read per candidate.
5. Two-stage For You: candidates by index (the 2,500 nearest within reach, team picks, friends'
   places, new and rising places, taste neighbours), then the full score for those only. Its cost
   no longer grows with the size of the city.
6. Cards (flags, display) built only for the rows returned, in every branch.
7. Meaning search only when the words find fewer than 20 candidates; taste neighbours computed by
   the embeddings job instead of on every For You call.

## Run it again

```bash
RANKING_DB_NAME=tonightly_b25_scale bash scripts/db-create.sh --fresh
export RANKING_DB_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b25_scale
npx tsx scripts/load-scale.ts --places 10000 --events 5000   # about 30 s
npx tsx scripts/embed.ts                                     # about 50 s
npx tsx bench/bench.ts                                       # about 1 min; exit code 1 if p95 >= 300 ms
```
