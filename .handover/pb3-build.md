Status: blocked (Today is finished and tested; Explore work is not finished and no screenshots were made)
Model and effort I ran as: Sonnet 5.5
What I did: Added GET /today on the one suggestion engine, with chips and rows, and put it on web Today and phone Today (the old sort code is removed).
Explore was not changed in this branch beyond what main already had. No phone-size shots were made.
Old sort code removed (named): web listEvents tonight and week fetches with showWeek, searchPlaces drinks, eventWheres, browseRange, weekRange and the static TIMES chips; phone TimeChips/TIMES, RightNow, the events_tonight and new_this_week shelves, and TrendingNow.

Files changed: packages/ranking/src/today.ts (+test), packages/contracts/src/discovery.ts and routes.ts, apps/api/src/modules/places/today.ts and discovery.ts, apps/api/test/today.test.ts, apps/api/test/contract/today.test.ts, apps/api/test/route-table.test.ts, apps/web TodayRows.tsx, (consumer)/page.tsx, today.test.tsx, apps/mobile features/tonight/today/*, TonightScreen.tsx, todayRows.test.tsx, and the mobile explore and tonight tests that named the old Tonight shelves (screens, refresh, feedsScreens, hubFake, tillyPicks, anywhere).
Wiring files touched: apps/api/src/app.ts, packages/contracts/src/routes.ts, apps/api/src/modules/places/discovery.ts (feedFor exported)

Tests run and result (counts seen):
- ranking and contracts (earlier run): 342 and 132 pass.
- web whole package (earlier run): 988 pass. Web today and collections files, re-run: 16 pass.
- api whole package (earlier run): 1347 pass. api today, coverage and route-table, re-run: 23 pass. api lint on my files: clean.
- cost-map: fails only under load (5 second timeouts). The check script itself passed on this tree (54 pass, 34 s).
- mobile explore, tonight and ask/anywhere (21 files): 486 pass, 1 fail.
- The 1 fail is explore screens "Place page > shows ratings by source..." (ZodError on the profile). It fails the same way on origin/main, so it is already failing there.

Database tests for the batched server gate: pnpm --filter @tonightly/api test:db, then vitest run test/contract/today.test.ts in apps/api (file: apps/api/test/contract/today.test.ts). No migrations added. I ran it in my own throwaway container (supabase postgres 17.12, with stubbed realtime.messages, realtime.topic(), realtime.send(), storage tables and auth.jwt()): 1 test passed. The container is removed.

Self-check against the brief:
- Today rows by time and day with chips (daytime and late-night clock): done, tested.
- Explore trending, map with tap-a-pin, search-as-you-type, chips, area switcher, place page "checked <date>": NOT verified. Search-as-you-type, the area switcher and tap-a-pin are unverified.
- No second ranking in my screens: done.
- Everyday places and started events hidden (one test each): done.
- Empty row shows its empty line and no invented number: done.
- No personal signal with consent off or no account (one test each): done.
- Empty, loading and error states on Today: done. Explore not checked.
- Phone shots in .shots/pb3/: NOT done.

Known limits: web Today is a guest render, so it has no personal rows. T25 is open: events are dropped at their start for now.
What is left or risky: Explore checks and screenshots. The mobile Place page test fails on main too.
Blocked on: Nilay's answer on T25; Explore checks and shots still to do.

## Founder said
nothing
