# Latency check (plan/04 B25: p95 under 300 ms)

Run on the server `jenga-cloud` (4 cores, shared with other build sessions) on 30 Nov 2026, against
`tonightly_b25_scale`: 10,285 live places (10,000 open-data Nairobi places copied read-only from the
shared database, plus B33's 315 made-up ones) and 5,142 live events (5,000 invented, plus B33's 150),
every place and event with a 1,024-number vector from the local hashing embedder.

1,056 calls: the relevance queries and 20 everyday ones (each twice: text only, and with a query
vector from a stand-in for a paid provider that takes 150 ms per call), page 3 of search, chips with
no words, search and Events tonight inside a Plan (every member's limits), page 4 of For You, Nearby
and Events tonight, and every feed 24 times, for signed-out visitors and each fixture person, from six
spots around Nairobi. Times are what the API would see: parsing, the query vector, the database
call and the mix rules.

| Call | Runs | p50 ms | p95 ms | Max ms |
| --- | ---: | ---: | ---: | ---: |
| feed in a Plan | 16 | 18 | 43 | 43 |
| feed:business_this_month | 24 | 52 | 71 | 72 |
| feed:collections | 24 | 9 | 32 | 32 |
| feed:deals | 24 | 6 | 8 | 10 |
| feed:events_tonight page 4 | 4 | 19 | 24 | 24 |
| feed:events_tonight | 24 | 20 | 24 | 24 |
| feed:for_you page 4 | 4 | 220 | 249 | 249 |
| feed:for_you | 24 | 214 | 227 | 237 |
| feed:friends | 24 | 11 | 16 | 22 |
| feed:nearby page 4 | 4 | 130 | 155 | 155 |
| feed:nearby | 24 | 137 | 180 | 210 |
| feed:new_this_week | 24 | 106 | 151 | 217 |
| feed:opening_soon | 24 | 12 | 15 | 18 |
| feed:right_now | 24 | 44 | 62 | 75 |
| feed:this_weekend | 24 | 60 | 73 | 80 |
| feed:trending | 24 | 10 | 16 | 20 |
| search chips | 4 | 30 | 34 | 34 |
| search in a Plan | 16 | 41 | 66 | 66 |
| search page 3 | 80 | 77 | 158 | 377 |
| search+vector (150 ms provider) | 320 | 57 | 232 | 793 |
| search | 320 | 47 | 169 | 227 |
| **All, one at a time** | 1,056 | 51 | **214** | 793 |
| **All, 4 at once** | 1,056 | 68 | **280** | 688 |

Load average on the server during the run: 6.2 on 4 cores (other sessions were building).

**Second run after the last review fixes** (same data, 30 Nov 2026 06:26): one at a time p50 51 ms,
**p95 217 ms**; 4 at once p50 104 ms, **p95 414 ms**, with the server at load 9.9 from other sessions.
One call at a time stays well under 300 ms on every run; four at once depends on what else the
4-core server is doing (280 ms at load 6, 414 ms at load 9.9). Production has its own database;
re-check the concurrent number on staging (B34) before calling it met. The
slowest single calls (793 ms) are searches that wait for the slow stand-in provider; the vector is
only asked for when the words find fewer results than a page, so most searches never wait for it.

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
7. Meaning search only when the words find fewer than 20 candidates (in SQL) and the first page is
   not full (in the client, so the provider is not even called); taste neighbours computed by the
   embeddings job instead of on every For You call.
8. After review: the same pool of 300 for every page of a feed (pages never repeat), and cheap
   queueing while B08 recomputes or purges.

## Run it again

```bash
RANKING_DB_NAME=tonightly_b25_scale bash scripts/db-create.sh --fresh
export RANKING_DB_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b25_scale
npx tsx scripts/load-scale.ts --places 10000 --events 5000   # about 30 s
npx tsx scripts/embed.ts                                     # about 50 s
npx tsx bench/bench.ts                                       # about 1 min; exit code 1 if p95 >= 300 ms
```
