Status: finished
Model and effort I ran as: the model the brief launched, effort high. The session reports the same model as configured and as last served, so no switch or fallback. The model's name is in the chat only: this session's rules keep model names out of files pushed to a repo (an earlier commit of this file, ac19244, did name it).
What I did: `packages/ranking/src/explore.ts` holds the Explore rules as plain code: the one request shape, the six windows in city time with the holiday rule, the day parts, and `applyExploreRules` (status rule, hours, hard limits, Tonight rule, mix rule, cut). 71 unit tests in `test/explore.test.ts`, with a fixed clock and three property tests of 300 runs each. No database, no network, no new dependency.
Files changed: packages/ranking/src/explore.ts (new), packages/ranking/src/index.ts, packages/ranking/test/explore.test.ts (new), .handover/pex30-build.md (new)
Wiring files touched: packages/ranking/src/index.ts (one export block for explore.ts, nothing else)

Tests run and result:
- `pnpm install --frozen-lockfile`: exit 1, and not because of this part. All 1192 packages were downloaded and added, then pnpm 12.23.0 stopped with `ERR_PNPM_IGNORED_BUILDS: Ignored build scripts: esbuild@0.25.12, esbuild@0.27.7, esbuild@0.28.2, sharp@0.34.5`. The repo has no list of approved build scripts, and the file that would hold it (`pnpm-workspace.yaml`) is outside my list. Everything needed here was installed and works.
- `pnpm turbo run lint typecheck test --filter=@tonightly/ranking`: fails in this cloud container before any task starts, on the base too (`unable to spawn child process: Exec format error (os error 8)`). Run through `pnpm`, turbo picks up a broken `pnpm` launcher from pnpm's own tools folder. The same turbo, the same tasks, started directly, pass:
- `node_modules/.bin/turbo run lint typecheck test --filter=@tonightly/ranking`: pass.
  ```
  @tonightly/ranking:test:  ✓ test/explore.test.ts (71 tests) 496ms
  @tonightly/ranking:test:  Test Files  9 passed (9)
  @tonightly/ranking:test:       Tests  156 passed (156)
   Tasks:    5 successful, 5 total
  ```
  Lint and typecheck are two of the 5 tasks. Before my change the same command gave `Test Files 8 passed (8)`, `Tests 85 passed (85)`: the 85 older tests still pass, plus 71 new.
- `pnpm --filter @tonightly/ranking run build`: pass (the new exports compile into `dist`).
- `git diff --stat origin/main -- packages/ranking/test`: `packages/ranking/test/explore.test.ts | 961 +`, `1 file changed`. No existing test file changed.
- No GitHub Actions, no CI run, no database test.

Self-check against the brief (each "Done when" line and the test that shows it, all in `test/explore.test.ts`):
- Tuesday 10:00: "Tuesday 10:00" has `today` 10:00 to 17:00, `tonight` Tue 17:00 to Wed 05:00, and `today` returning the museum only, with `leftOut` `{ hours: 2 }` for the nightclub and the 21:00 event.
- Friday 16:30: "Friday 16:30" has `today` 16:30 to 17:00, `tonight` from 17:00 leaving out the place that closes at 16:45, and `weekend` Fri 17:00 to Sun 24:00.
- Saturday 23:30: "Saturday 23:30" has `tonight` 23:30 to Sun 05:00, `today` with `dayOver`, the offers Tonight and Tomorrow and no cards, and `weekend` from now to Sun 24:00.
- Sunday 01:00 belongs to Saturday night: "city day starts at 05:00" checks city date `2026-12-05` and the label "Tonight, Sat 5 Dec, 01:00 to 05:00".
- Holiday rule: "holiday rule" has the three cases (Monday holiday ends Mon 24:00, no holiday ends Sun 24:00, Friday holiday starts Thu 17:00) and three more (on the holiday Monday itself, a mid-week holiday, a Friday and Saturday weekend).
- Tomorrow and picked day: "tomorrow and picked day" checks the day span 06:00 to 17:00 and the night span 17:00 to 05:00 for both.
- City time: "city time" runs every window under three process time zones (UTC, Los Angeles, Kiritimati), checks the machine clock really moved, and gets one identical result. Two London cases: the weekend the clocks go forward (the night is 8 hours, still 20:00 to 05:00 local) and the weekend they go back (13 hours, still 17:00 to 05:00).
- Day parts: "day parts" has 15:00 to 18:00 as afternoon and sundowner, no end taken as 3 hours (20:30 reaches late, 20:29 does not), an overlap under the minimum not counted, and 05:00 to 06:00 shown as morning.
- Cancelled and ended never: "cancelled and ended" loops over the six windows with a cancelled event, an event past its end, one ending this minute, and events with no end that started 6 and 9 hours ago. None is a card, none is counted.
- Hard limits: "hard limits" has a top-scored over-budget place, an under-age event and rows with `limitsHit`. None is returned; `leftOut` is `{ age: 2, allergy: 2, budget: 2, diet: 1, faith: 1 }`.
- No tonight event dropped for its score: "tonight events first" has the table case (two lowest-scored events lead), 25 events with limit 20 (25 cards, events only), and a property test over random scores, kinds and limits.
- Mix rule: "mix rule" has table cases for category runs and area share, and a property test (300 runs) that checks every slot from the outside, that no card is lost or doubled, and that reversed and re-sorted input gives the same output.
- Kinds: "kinds" checks `["activity"]` returns only activities and the default returns all three.
- Nothing personal leaves: "pure" checks cards carry only kind, id, category, area, status, times, flags and display (no score, no parts, no limit hit), with `Date.now` and `fetch` spies never called and the system clock faked to 1999.
- Older tests and no changed test file: the count lines and the diff stat above.
- The turbo run passes: the count lines above, with the note on how it was started.
- The server part is named under "What is left or risky".
- Status is finished and pushed.

Known limits (choices I made where the brief and the context pack are silent; each has a test):
1. The mix rule is greedy. Each slot takes the best-scored card that breaks no rule there. It does not hold a strong card back to keep a later run short. So a list can break the rule near its end where a full re-shuffle could have avoided it (two restaurants on top of six bars come out as R R B B B B B B). I chose this because looking ahead pushes the best cards down the first screen to tidy cards far below the cut. When every card left breaks a rule, the category rule is kept before the area rule.
2. Fitting a window. A place fits when it is open at least 60 minutes inside the window, an event when 30 minutes of it are inside. When the window or the row's own time is shorter than that, all of the shorter one must be inside. So an event with 10 minutes left tonight is counted under `hours`, and a place open through the last half hour of today still shows. `now` is different: any overlap with the next 2 hours fits.
3. A span that reaches the minimum in no day part takes the one day part it overlaps most (a 20-minute event is still an afternoon event). The spec's letter would give it none, and a day-part filter would then hide it.
4. A row with no hours and no day parts is kept: time cannot remove what it knows nothing about. The database decides what to send for unknown hours.
5. Budget: a known price above the cap is removed; an unknown price is not. "Free only" removes everything not known to be free. Age: removed only when the row has an age limit above the youngest person. No 10% tolerance here; the Plan and profile cap arrive through `limitsHit`.
6. A row is counted once in `leftOut`, under the first rule it fails: `hours`, then `budget`, `age`, then `limitsHit` (allergy, diet, faith, age, budget, then any other key by name).
7. A time sent as text must carry its offset. Text with no offset is not read (it would mean the machine's zone), and such an event is counted under `hours`.
8. `today` between midnight and 05:00 gives `dayOver`: the city day is still yesterday, and its daytime is over.
9. A picked day under way starts now. A picked day that is over gives a window with no spans and no cards. A `day` request with no real date throws a RangeError; the API should turn that into a 400.
10. The weekend settings are "weekend days" plus "starts 1 day before the first day at 17:00", not "Friday 17:00" as a fixed weekday. This way a city whose weekend is Friday and Saturday starts on Thursday with no other change. Holidays join in a chain (a Monday and Tuesday holiday both join). A mid-week holiday makes no weekend.
11. The same row sent twice shows once, with its higher score.
12. Tonight with more fitting events than the limit returns every event, even above 40.
13. Not read here, left to the database: the travel bound for `now` (45 minutes; the setting `nowTravelMinutes` is carried for it), `where`, `categories`, group size, kids, setting, bookable and the cursor.
14. The default limit is 8 when `source` is `tilly`, else 20, as the request table says. The source changes nothing else.
15. An odd screen size uses the rounded-down half (2 of 5).
16. Labels are English only.

What is left or risky:
- The server part of row `pex30` is still open: the SQL function and its migration `20261207120000_pex_04_explore.sql`, `sql-tests/pex_001_explore_test.sql`, `test/db/explore.test.ts`, the client method over it (`client.ts`, which builds `ExploreCandidate` rows and calls `resolveExploreWindow` and `applyExploreRules`), and moving the feeds' own "tonight" (`tonightEnd`, fixed to UTC+3 today) onto these windows. It waits for `pex20`, `pex24` and `pex14`.
- The SQL half must send what this code reads: `openSpans` as instants around the window for places, `startsAt` and `endsAt` for events, curated `dayParts` for things to do, `limitsHit` for the profile and Plan limits, and `category` and `areaId` for the mix rule. If it keeps its own copy of the window maths, the two must be tested against each other.
- The settings live here as defaults. Reading `explore.time.*` from the settings table is the server part's.
- `packages/ranking/README.md` does not describe `explore.ts` yet; it is outside my list.
- The install and the `pnpm turbo` launcher fail in this cloud container as described under "Tests run". A fix would be an approved-builds list in `pnpm-workspace.yaml`. That file is not mine and I did not touch it.

## Founder said
- 2026-12-03 14:33 UTC, typed in this session (it reads like an automated kit check, not Nilay's own words; recorded as it came): "Kit check: no new commit on your branch for 10 minutes. Push your work and your hand-over now (Status: finished or blocked), then, if your brief has a Next: list, go on with its next item."
  What I changed because of it: I committed and pushed the work in progress at once (commit ac19244) with a hand-over. I kept `Status: started` in that commit because neither `finished` nor `blocked` was true yet: the code was written but not tested. I then pushed after each step (tests in 3896610, this hand-over last). The brief has no Next list.
