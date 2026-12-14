Status: blocked
Model and effort I ran as: Sonnet 5.5
What I did: Added GET /today (one engine, chips, rows) with web and phone Today rows. Explore, shots and the DB gate are not done.
Files changed: packages/ranking/src/today.ts (+test), packages/contracts/src/discovery.ts and routes.ts, apps/api/src/modules/places/today.ts and discovery.ts, apps/api/test/today.test.ts, apps/web TodayRows.tsx, (consumer)/page.tsx, today.test.tsx, apps/mobile features/tonight/today/*, TonightScreen.tsx, todayRows.test.tsx
Wiring files touched: apps/api/src/app.ts, packages/contracts/src/routes.ts, apps/api/src/modules/places/discovery.ts
Tests run and result: contracts 132 pass, ranking 342 pass (incl. 7 new). Web earlier 956 pass, 6 fail in test/collections.test.ts; I then restored the collections tiles in the home page, but the re-run (api, web, mobile lint/typecheck/test) was still queued in heavy and NOT seen. API today.test.ts (9) and mobile todayRows test never seen to pass.
Database tests for the batched server gate: none written; no migration added.
Self-check against the brief: Today rows/chips/ordering, no everyday places, no started events, no-consent and empty/failed states are built with unit tests (unverified in the last run). Explore not touched. Screenshots in .shots/pb3 not made.
Known limits: live feeds carry no friends saves, trending activity or weekly hours; web Today renders as a guest (no personal rows).
What is left or risky: Old sort code removed: web home homeTiles-adjacent fetches (listEvents tonight/week, searchPlaces drinks, eventWheres, browseRange, weekRange, static TIMES) and mobile TimeChips, RightNow, FeedRow shelves, TrendingNow in TonightScreen. Explore, map pins, search, place page not reworked; shots, final test run not done.
Blocked on: heavy queue slot for the final test run.

## Founder said
nothing
