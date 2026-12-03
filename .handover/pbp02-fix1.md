Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed majors 1 to 5 of review round 1 in `docs/product/21-trending-and-good-for.md`, one commit each, pushed after each.
Each fix was also made everywhere else the doc stated the old rule (parts 1 to 10, tables, routes, the worked examples G3, A1, A4).
Documents only: no code, no test files. Tests the findings ask for are written into the doc as required tests under their build rows.
Files changed: docs/product/21-trending-and-good-for.md, .handover/pbp02-fix1.md
Wiring files touched: none
Tests run and result: none: documents only (`git diff --check` clean; diff touches only the two files above)

Self-check against the brief:
- Plan hand-off `hardLimits`: part 8 field table says server only; `GET /handoffs/:handoffId` and `GET /me/data-export` rows say it is never returned; A1 sample hand-off no longer lists it; part 9 hand-offs row and the rules table (line 32) agree. `price.under_budget` is dropped for a Plan hand-off, and no reason carries a member's budget amount (reasons row). Tests (a) and (b) are in the `handoffs` table row under `pbp68`. The booking agent re-reads members' limits (step 2).
- Explore and Tilly `trend` lift: part 7 step 3 bases it on `score_nobuzz` (signal 5 left out), `filters.trendingOnly` uses the same no-buzz list; signal 5 row says only Trending lists read it. Cap is a number: `trend` at most 0.03 in `ranking.explore.weights`, under the smallest `good_for` gap (0.04), with a database check. `pbp49` tests (order unchanged when `buzz_observations` or `buzz_weight` change; cap respected) are in the `app_config ranking.explore` row.
- Family 5: weight 0, no voice, no counting family (part 6 row, part 7 step 1). Reworked examples: 7 picks + 2 crews = 8.6 / 11.6 = 0.74 Likely, with or without the venue; 4 picks = 4/7 = 0.57 Hidden, with or without it. `pbp46` test named.
- Cheap eats: part 5 row (events and things to do) now needs food or drink category plus a sourced food price a head at or under the line; free entry stays `price.free`. Evidence line "Free entry" removed from `gfe.fact`; G3 and A4 changed to no cheap-eats chip. Grep of free/cheap read: remaining hits agree.
- `POST /handoffs`: part 8 "How it is written" states run ownership (caller's, or the caller's signed-out session claimed once at sign-in), Plan organiser only, `partySize` and `slot` as the only client-set fields with their checks, and required tests. Route table has the new body and a row for the sign-in claim.
  A4 walk: run made signed out, held by the browser session; she signs in, the session's runs are claimed once; the app asks party size 4; `POST /handoffs { runId, itemId: Bustani, partySize: 4 }`; the server checks run owner, 4 within 1 to the item's largest group and the request (no size named), the first open slot in the weekend window is used; the hand-off is written with `groupSize: 4`. A second account on the device using that `runId` is refused as not found.
- Each of the two requested tests is in the doc under its row (`pbp68`, `pbp49`).

Majors:
1. Part 8 (`reasons` and `hardLimits` rows, agent step 2), part 9 hand-offs row, part 10 `handoffs` table row and the two routes, A1.
2. Part 2 signal 5 row; part 7 "Order in Explore and Tilly" step 3; part 10 `trending_inputs()` and `app_config ranking.explore` rows.
3. Part 6 family 5 row; part 7 step 1.
4. Part 5 `cheap_eats` row; part 4 `gfe.fact` line; G3; A4.
5. Part 8 "How it is written", the `partySize, slot` and `createdBy` rows; route table (`POST /handoffs`, sign-in); A4.

Known limits: findings 6 to 20 (minor and low) are left as they are: all still open. I did not edit the plan.
Numbers I chose that the founder may want to change: `good_for` lift of 0.12, 0.08 and 0.04 and a `trend` cap of 0.03 (the finding asked for a number but gave none).

What is left or risky:
- Plan row `pbp48` says "a free day market at a garden venue is cheap, outdoor and families". Under major 4 a free market is outdoor and families but not cheap eats unless it is a food market with a sourced food price. The plan row needs updating by Nilay; I did not edit the plan.
- The trend lift needs a second stored score (`score_nobuzz`) on `trending_entries`; `pbp33`/`pbp49` own it.
- A Plan's `partySize` upper limit ("people 'in' plus guests the organiser added") is my reading; a reviewer may want it tightened.

## Founder said
nothing
