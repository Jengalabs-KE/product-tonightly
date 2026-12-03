Status: finished

Model and effort I ran as: fable, high

What I did:
- Tilly now turns an Ask into the one Explore request by rules alone (English, Swahili, Sheng) and answers it through one tool, `find_things`, over places, events and things to do, on fixtures.
- "Tonight", "today", the day parts and the other windows are the Explore spec's, in the city's own time. A card with no source is dropped before the answer.
- The database side is one seam: `DbCatalog.findThings` in the API, wired in `runtime.ts`, to be replaced by `ranking.explore()` (rows pex30 and pex35).

Files changed:
- `services/agents/src/util/clock.ts`: city time from an IANA zone (clock changes handled). Older names and call shapes kept.
- `services/agents/src/finder/explore.ts` (new): the Explore request and reply (strict, no free text), day parts, windows, one bounds constant (`EXPLORE_TIME`), cards, the no-source filter.
- `services/agents/src/finder/query.ts`: `resolveWindow` takes its hours from the Explore windows; `exploreWhen`; `toExploreRequest`.
- `services/agents/src/finder/rules.ts`: day parts, with kids, outdoors and indoors, free, date idea, things to do, "what's on", events, near me, in three languages.
- `services/agents/src/finder/router.ts`: an Ask with a time (or for things to do) goes to `find_things` once; no-source cards dropped; tonight shows events first; no personal reason on a plan answer; "I couldn't find ..." with the closest things; "today" after 17:00 says it looked at tonight.
- `services/agents/src/tools/interfaces.ts`: `ThingsSearch`, `FindThingsOptions`, `EventsSearch.get`, `Tools.things`.
- `apps/api/src/modules/ask/catalog.ts`: `DbCatalog.findThings` (the seam), `getEvent`, the city's own time zone.
- Eval: `services/agents/eval/suites/explore-set.ts` (new, the 80 Asks), `eval/suites/explore-run.ts` (new), `eval/explore-asks.test.ts` (new), `eval/suites/run-suites.ts`, `eval/suites.test.ts`, `eval/run.ts`.
- Tests: `services/agents/test/clock.test.ts`, `test/explore-window.test.ts`, `test/explore-rules.test.ts`, `test/find-things.test.ts`, `test/finder/explore-finder.test.ts` (all new); `test/finder.test.ts` (two expectations changed, below); `apps/api/src/modules/ask/test/find-things.test.ts` (new, needs the database).
- `.handover/pex44-build.md` (this file).

Wiring files touched:
- `services/agents/src/types.ts`: `THING_KINDS`, `ThingToDo`, and the new optional fields on the parsed Ask (`kinds`, `thingKinds`, `filters`, `nearMe`, the new parts of day).
- `services/agents/src/tools/mocks/index.ts`: `MockThings` (the fixture `find_things`), 25 made-up things to do with a source and 2 with none (`th_090`, `th_091`), `get` and `readAll` on the place and event mocks, `things` in `createMockTools`.
- `apps/api/src/modules/ask/runtime.ts`: the catalog gets the clock, and `things: catalog` is added to the tools.

Tests run and result:
- `pnpm install --frozen-lockfile`: exit code 1 with `ERR_PNPM_IGNORED_BUILDS` (build scripts of esbuild and sharp ignored). The packages were installed and every command below ran. I did not approve the builds.
- `pnpm turbo run lint typecheck test --filter=@tonightly/agents`: does not start in this container. Every task ends with `Exec format error (os error 8)` before it runs (`Tasks: 0 successful, 3 total`). The same run through the local binary works:
  `./node_modules/.bin/turbo run lint typecheck test --filter=@tonightly/agents`
  `Test Files  22 passed (22)`
  `Tests  503 passed (503)`
  `Tasks:    3 successful, 3 total`
  (The base had 16 files and 402 tests.)
- `pnpm --filter @tonightly/agents run eval`:
  `Test Files  4 passed (4)`
  `Tests  72 passed (72)`
- `pnpm --filter @tonightly/agents run eval:suites`:
  `Test Files  1 passed (1)`
  `Tests  3 passed (3)`
  Suite line: `Explore Asks (rules alone) | 80 | 72 of 80 right ...; 0 model calls | right: 77/80; model calls: 0; not plain English: 34/80; right en: 44/46; right sw: 13/14; right sheng: 12/12; right mixed: 8/8 | yes`
- `./node_modules/.bin/turbo run lint typecheck --filter=@tonightly/api` (again the local binary):
  `Tasks:    4 successful, 4 total`
  The last run replayed turbo's cache; the API files have not changed since the fresh run that passed.
- Not run, as the brief says: the API `test` and `test:db`, `eval:live`, the `bakeoff` script, any CI. (`eval` includes the bake-off harness test, which runs on fixtures and calls nothing.)

Self-check against the brief:
- 80 new Asks, at least 72 right by rules alone, no model call: 77 of 80. `eval/explore-asks.test.ts` scores window, date, day parts, kinds, filters and area; a spy model proves 0 calls and one `find_things` request per Ask.
- The set is exactly 80, unique ids, at least 27 not English: 80, unique, 34 not English (14 Swahili, 12 Sheng, 8 mixed). `eval/suites.test.ts` and `eval/explore-asks.test.ts`.
- Every older eval case and agents test passes: yes, 503 of 503. Two older expectations changed, both in `services/agents/test/finder.test.ts`, both because Ask now uses the Explore spec's windows:
  - "tonight runs from 6pm to 3am": `18:00 to 03:00` became `17:00 to 05:00` (now named "tonight runs from 5pm to 5am").
  - "Friday night runs 8pm to 4am": `20:00 to 04:00` became `17:00 to 05:00` (now named "Friday night runs 5pm to 5am").
  No eval case changed. `eval/run.ts` was widened, not loosened: its checks now also know a thing to do as one of our own records and check its source, price and age like a place.
- Ask's "tonight" equals Explore's, 17:00 to 05:00 city time: `test/explore-window.test.ts`, "tonight".
- Tonight at 01:00 is the night in progress, now to 05:00; at 10:00 it starts 17:00: same file.
- Today is now to 17:00; "today" at 18:30 is answered with tonight and the intro says so: same file, and `test/finder/explore-finder.test.ts`, '"today" asked after 17:00' (the line is "It is after 17:00, so I looked at tonight, not today.").
- Tomorrow and a picked day split into day and night; "Saturday late" is Sat 23:00 to Sun 05:00; at 01:00 on Sunday the label still says Saturday night: `test/explore-window.test.ts`.
- This weekend is Fri 17:00 to Sun 24:00, from now when asked during it: same file.
- City time: `Europe/London` is right for tonight on both sides of both 2026 clock changes; Nairobi unchanged: `test/clock.test.ts`.
- "something to do Saturday afternoon with kids, outdoors, under 1,500" gives `window: day`, 2026-12-05, `dayParts: [afternoon]`, `kinds` with `activity`, `filters: { kids: true, setting: outdoor, pricePerHeadMax: 1500 }`, and the same in Swahili and Sheng: `test/explore-rules.test.ts`.
- "date idea" is a tag and "free" is `filters.free`, in three languages: same file (with "gluten-free", "free wifi" and "I'm free on Saturday" not read as a price).
- The request carries no free text: property test over the 80 Asks in `eval/explore-asks.test.ts`; the strict schema refuses `q` and any unknown field.
- `find_things` returns places, events and things to do from fixtures; `source: tilly`, limit 8 or less: `test/find-things.test.ts`.
- A card with no source is dropped, for each of the three kinds: `test/find-things.test.ts` (the two no-source fixtures, one place and one event stripped of sources, and a careless tool whose three bare cards the finder drops itself).
- Tonight puts events first and never drops a fitting event for another kind: `test/finder/explore-finder.test.ts`, "events first".
- A plan answer carries no personal reason: same file, "for: { plan }".
- The empty reply says "I couldn't find ..." and offers the closest things: same file, "nothing found".
- `DbCatalog.findThings` typechecks against `ThingsSearch` and is wired in `runtime.ts`: the API typecheck passes. The database test is `apps/api/src/modules/ask/test/find-things.test.ts`. Run it on the server, from `apps/api`: `npx vitest run --config src/modules/ask/vitest.config.ts src/modules/ask/test/find-things.test.ts`.
- Hand-over says finished and is pushed: this file.

Known limits:
- The 80 Asks and the rules were written by the same hand, so 77 of 80 flatters the rules. The three misses are harder Asks I left untuned on purpose: "for two" is not read as a group of two (XA-020), "a quiet place to read" asks for places only but gets all kinds (XA-025), and "kesho kutwa" (the day after tomorrow) is read as tomorrow (XA-053). Misses by language: English 2, Swahili 1, Sheng 0, mixed 0.
- This weekend knows no public holidays (row pex25).
- An Ask with no time, an Ask for a named venue, and "next week" or "this month" stay on the older search. An Ask for things to do with no time uses the "now" window.
- A thing to do goes into the answer as kind `place`, with its thing kind as the category, because `finder/answer.ts` (off limits) has no `activity` kind.
- The model's prompt (`finder/classify.ts`, off limits) does not know the new fields. The rules add them to any parse (`withExploreWords`), so a model parse still reaches `find_things` correctly.
- The card's price, booking and action shapes, and the shape of `EXPLORE_TIME`, are my reading of the spec. pex30 and pex35 may want other names.
- "Near me" is carried in the request but neither the fixture tool nor the catalog measures distance yet.
- The database seam has no things to do, no hard-limit counts and no personal order. Its reply is not checked against the card schema, because real names can be longer than the fixture limits.
- The finder is built with one city time (the runtime passes Nairobi). `DbCatalog.findThings` reads the city's own zone from `public.cities` and falls back to Nairobi.
- Answers read by rules alone are not cached. That is the older behaviour and I left it.

What is left or risky:
- Run the Ask API tests on the server. Asks with a time now go through `DbCatalog.findThings`, so run the existing Ask tests as well as the new `find-things.test.ts`. The query that reads `time_zone` from `public.cities` has not run against a real database.
- `services/agents/src/index.ts` (off limits) does not export the Explore functions and types. The catalog imports them by path. Add the exports and switch the imports when that file is open to a part.
- `finder/answer.ts` should get an `activity` kind, and `classify.ts` the new fields, in a later part.
- The two environment problems above (`pnpm install` exit code, `pnpm turbo` not starting) are in this container, not in the code. Check them once on the server.

## Founder said
- 2026-12-03 14:41 UTC (typed in this session; it reads as the orchestrator's kit check, written here word for word): "Kit check: no new commit on your branch for 10 minutes. Push your work and your hand-over now (Status: finished or blocked), then, if your brief has a Next: list, go on with its next item."
  What I changed because of it: I committed and pushed the work so far at once, with a hand-over that said the work was still in progress. From then on I pushed after every step. The brief has no "Next:" list, so there was nothing further to go on to.
