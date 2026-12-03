Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed majors 1 to 7: Today in three cards with All clear and a tick, `primary-soft` nav, no visible "Tonightly", Places opens on the 50 latest edits, no screen codes in the sidebar, flat table header with 48/56 rows and pill buttons, a new shots set (1440, 1280, 390; light and dark; empty and full queue).
Also fixed low 12 (sub-heads 13 px) and the queue filter row (200 wide, 40 tall, ghost Filter). The e2e and shots could not run here (no Docker), so no screenshots were taken.
Files changed: apps/admin/app/globals.css; app/(console)/{claims,staff,places,queue}/page.tsx; src/components/{Nav,QueueBench,TodayGroups,Empty}.tsx; src/components/today-groups.ts; src/server/data.ts; e2e/shots.config.ts; e2e/shots/shots.spec.ts; test/unit/polish.test.tsx; removed docs/design/admin-polish-2026-12-04/after/*.
Wiring files touched: apps/admin/src/server/data.ts (homeCounts gains three counts, placeSearch ordering).
Tests run and result:
- `pnpm --filter @tonightly/admin test`: pass, "Test Files 3 passed (3) / Tests 41 passed (41)"
- `pnpm --filter @tonightly/admin exec vitest run -c test/collections/vitest.config.ts --project unit`: pass, "Test Files 3 passed (3) / Tests 33 passed (33)"
- `pnpm --filter @tonightly/admin typecheck`: pass (tsc --noEmit, no errors); `lint` (eslint .): pass, no output
- `pnpm --filter @tonightly/admin e2e`: NOT RUN. `docker ps` fails: "failed to connect to the docker API at unix:///var/run/docker.sock ... no such file or directory", so no local Supabase stack.
- `pnpm --filter @tonightly/admin shots`: NOT RUN, same reason. `docs/design/fix-2026-12-04/pdes12/` holds no images yet.
Self-check against the brief:
- Three cards with right members, All clear + tick, role-limited: `todayGroups` unit tests (founder, moderator, curator, no role, all zeros, role-limited all-clear) pass.
- Nav uses `primary-soft` and `primary-text`: asserted on globals.css in polish.test.tsx.
- No visible "Tonightly": widened name test (all app/src ts, tsx, css; allows `@tonightly/`, `tonightly.test`, container and setting names) passes. Seeded demo rows outside apps/admin: not searched beyond a quick grep that found none; not mine.
- Places no filter lists up to 50, newest edit first: `placeSearch` orders `updated_at` descending when no name and no listing; rendered-page unit test shows rows and the "edited most recently" line. Ordering itself is not covered by a database test.
- No "X1" to "X11": unit test renders Nav; badge counts kept. No e2e spec uses the codes (git grep).
- Header no fill, rows 48/56, pill buttons with 44 hit: CSS assertions in polish.test.tsx. The 56 row rule uses `:has(td .small, td br, td .sub)`, a guess at "second line", not seen in a browser.
- Filter row one line at 1440 and wrap at 1280, empty and full queue shots: spec written and typechecks, NOT run, so not shown true.
Findings:
1 fixed. 2 fixed. 3 fixed. 4 fixed. 5 fixed. 6 fixed (visually unchecked). 7 partly: config, checks and specs written; shots not taken (no Docker). 8 partly: 200 wide, 40 tall, ghost Filter done; "Mine" is still a checkbox (no kit Switch on this base; swap when pui29 lands). 9 left. 10 left (ActionForm default variant). 11 fixed (tests rewritten). 12 fixed. 13 left. 14 left.
Data health definitions used: sources = sources with `paused = true` (count on `sources`, read only if `canOpen("sources")`); quality = sum of `possible_duplicates` over `admin_quality_by_area` (`canOpen("quality")`); discovery = `discovery_alerts` with `resolved_at` null, as the queue's discovery panel reads them (`canOpen("queue")`). Each read throws on error.
Known limits: no screenshots, no e2e run. The sidebar `.code` CSS rules are now unused. `git grep` finds no e2e spec that uses the old Today group names, the Places "Search by name" line or the X codes; the e2e itself did not run.
What is left or risky: run e2e and shots where Docker is (server), look at the shots, check the 56 row rule. Findings 9, 10, 13, 14.

## Founder said
nothing
