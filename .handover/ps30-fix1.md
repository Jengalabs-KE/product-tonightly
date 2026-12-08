Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed findings 1 to 7 of `.review/ps30-r1.md`, each with a test. A hidden area is now left out of the finder's saved answers, live web finds, events with no place, multi-day windows and the three notify pushes, and Tilly says why first.
Files changed:
- supabase/migrations/20261209093000_ps30_advisory.sql (new helpers `private.area_of_point`, `place_area`, `event_area`, `area_hidden_at`, `advisory_changed_at`; execute to `service_role`)
- apps/api/src/modules/advisory/rules.ts, apply.ts, store.ts
- apps/api/src/modules/ask/catalog.ts
- apps/api/src/modules/advisory/test/tilly.test.ts, apps/api/test/contract/advisories.test.ts
- services/agents/src/finder/router.ts, explore.ts (`empty.reason`), services/agents/src/types.ts (`TonightEvent.notices`)
- services/agents/test/advisory-finder.test.ts (new), services/agents/eval/suites/advisory-run.ts
- services/notify/src/producers.ts, services/notify/test/advisory-pushes.test.ts (new), services/notify/test/db/advisory-pushes.test.ts (new)
- docs/product/25-area-advisory.md, .handover/ps30-fix1.md
Wiring files touched: services/agents/src/types.ts (one optional field), supabase/migrations/20261209093000_ps30_advisory.sql. Not touched: `runtime.ts` (see "What is left or risky" 1), `cache.ts`, `tools/mocks/index.ts`.

router.ts blocks I changed (ps114 edits the parse step and `answerCache.set`; I did not touch those two spots):
- `FinderDeps` and a new `AdvisoryTarget` type, the constructor (reads the hooks), two small helper types.
- In `ask()`: the cache-hit block (key now holds the advisory version; saved options are re-checked for every origin; an empty result is rebuilt), the line before `level1` (older-path hidden-area check), the two escalation conditions (`advisoryStop`), and the `picked.length === 0` block (message from the reason sentence).
- `level1` older path (window goes with the place query), `absorbFinds` (live and known finds), `eventCandidate` (cautions), `liveCandidate` (notices), a new `advisory*` helper group before `answerKey`, `answerKey` (one optional parameter, first in the array), and a new `advisoryMessage` function.

Findings fixed:
1. Finder cache: the answer key holds an advisory version (the Nairobi day plus every advisory not lifted or over); a raise or a lift gives a new key, so an answer made before it is not served, including a cached "no results" and a cached "leaving it out". In the cache-hit block every saved option and closest option is re-checked by `optionAllowed` (hidden dropped, warn note re-added), for rules-read, model-read and cached parses alike; an answer left with no options is built again. A failed version read means no saved answer is used. `reply` is built from the same check for places and events. Hooks reach the finder through the catalogue (`tools.things`), see "What is left" 1.
2. Live web: no escalation when the area is hidden (`empty.reason: "area_advisory"` on the find_things path, the hook on the older path). A live find (and a known place or event a find led to) in a hidden area is dropped; a warned one carries the message.
3. `reply.empty.sentence` (reason `area_advisory`) is the first sentence of the message, with or without closest options and for a Plan. The older path asks the same through the `hiddenArea` hook, says the same, and puts the reason on each closest option.
4. Warned events show the caution with and without a venue: `TonightEvent.notices`, set by `adviseTillyEvents`, pushed into `check.cautions` with the venue's notices in `eventCandidate`.
5. `areasFor` now uses `private.place_area` and `private.event_area` (polygon fallback, lowest priority wins).
6. A window is checked on every Nairobi day it covers: hidden on all drops, some days keeps with the message; a night to 05:00 counts as the evening's day; `find_things` and the named-area check use the window; the older path sends its window with the place query (only when a time was asked; an Ask with no time is judged now).
7. Notify: Thursday weekend ideas (Saturday noon), event at your favourite place (event start) and new this week (today and tomorrow) use `private.area_hidden_at`, other ideas still go.

Tests run and result:
- `pnpm --filter @tonightly/api exec vitest run --config src/modules/advisory/vitest.config.ts`: pass. ` Test Files  3 passed (3)` / ` Tests  39 passed (39)`
- `pnpm --filter @tonightly/agents test`: pass. ` Test Files  32 passed (32)` / ` Tests  1864 passed (1864)`
- `pnpm --filter @tonightly/agents eval:suites`: pass. ` Test Files  1 passed (1)` / ` Tests  4 passed (4)` (ADV-01 now also checks the message: reason first, staff message, an offered area)
- `pnpm --filter @tonightly/notify test`: pass. ` Test Files  12 passed (12)` / ` Tests  224 passed (224)`
- `pnpm --filter @tonightly/api typecheck`: output was `$ tsc --noEmit` and nothing else (exit 0). `pnpm --filter @tonightly/api lint`: `$ eslint .` and nothing else.
- `pnpm --filter @tonightly/agents typecheck`: `$ tsc --noEmit`, nothing else. `... lint`: `$ eslint .`, nothing else.
- `pnpm --filter @tonightly/notify typecheck`: `$ tsc --noEmit`, nothing else. `... lint`: `$ eslint .`, nothing else.
- `pnpm --filter @tonightly/api exec vitest run --config src/modules/ask/vitest.config.ts`: not run, "no tests": its global setup needs the database on port 54422 (all of its tests need a database). Listed below.

Database tests written and not run (need Docker and the local stack; run on the server):
- `pnpm --filter @tonightly/api exec vitest run test/contract/advisories.test.ts` (new case: event with no place and place with no area inside a hidden area's polygon, SQL helpers)
- `pnpm --filter @tonightly/notify test:db -- test/db/advisory-pushes.test.ts`: helper days and fallback, favourite-place push, weekend ideas
- `pnpm --filter @tonightly/api exec vitest run --config src/modules/ask/vitest.config.ts` (existing Ask tests that run the changed catalog.ts)
- `pnpm exec supabase test db` (the migration changed; `supabase/tests/ps30_advisory_test.sql` and `001_coverage_test.sql` must still pass)

Self-check against the brief:
- Event with no place / place with no area inside a hidden area left out: SQL in the migration + `areasFor`; unit test "area lookup (finding 5)" in advisory/test/tilly.test.ts (the query uses the shared fallback); database test in apps/api/test/contract/advisories.test.ts (written, not run).
- Several-day window, hide on one later day: tilly.test.ts "a weekend window with a hide on one later day keeps the place, with the message"; all days: dropped; "next week" not judged on today; night to 05:00. All pass.
- Cached answer before a hide / lift: services/agents/test/advisory-finder.test.ts, model-read and rules-read (follow-up chip), "not served once an advisory changed", "not served after a lift", note re-added, failed version read. All pass.
- Live web on, hidden area: no web, pages or social calls; a live find in a hidden area is dropped (same file). Pass.
- Message has the staff message and an offered area: older path, find_things with no closest and for a Plan (advisory-finder.test.ts), and ADV-01 in eval:suites. Pass.
- Warned event shows the caution with and without a venue: advisory-finder.test.ts "a warned event shows the caution" and tilly.test.ts "a warned event shows the message as a notice, with a venue and with none". Pass.
- Three notify pushes: services/notify/test/advisory-pushes.test.ts (the SQL asks the helper for the right moment; other ideas still returned) passes; database test written, not run.
- Database tests listed above; Status finished and pushed.

Known limits:
- The notify unit tests check the SQL text and the values it is sent, not real rows; the real behaviour is in the written database tests. "New this week" has no database test, only the unit test.
- Hooks come through the catalogue because `createTilly` (`services/agents/src/index.ts`) is outside this part's list and does not pass new options to the finder.
- A person who names a venue on the older path still has it dropped when its whole area is hidden over the asked days (finding 12, left).
- The `advisory_changed_at` SQL helper is added but not used by the code (the version is built from the advisory ids and the day); it is for the server to read if wanted.
- A failed advisory read gives a never-matching cache key, so those answers are not served from or kept in the cache for useful life (they sit in the in-memory map until their time ends).

What is left or risky:
1. `services/agents/src/index.ts` (outside my list): to pass the hooks explicitly instead of through `tools.things`, add `optionAllowed`, `hiddenArea` and `advisoryVersion` to `TillyOptions` and forward them in `new Finder({...})`. Not needed now: the router falls back to the same methods on `tools.things`, which `runtime.ts` already sets to the catalogue, so `runtime.ts` needed no edit.
2. `services/agents/src/tools/interfaces.ts` (outside my list): add `window?: { from: string; to: string }` to `PlaceQuery`, so the router's local `PlaceQuery & { window }` type can go.
3. `services/notify/src/producers/saved-place.ts` (outside my list, and the one the jobs actually run for "event at your favourite place"): add `and not private.area_hidden_at(private.event_area(e.id), e.starts_at)` to its events query. The same line is already in the older `produceFavouritePlaceEvents` in `producers.ts`, which `jobs.ts` no longer calls.
4. The route-wide `places/discovery.ts` etc. are unchanged by this round.
5. Findings 8 to 12 and 14 left as the brief says: 8 (Quick re-pick, Trending, collections, area browser), 9 (`planId` with no `at` uses now), 10 (staff message in `publicFlags`), 11 (ps25 merge conflicts: keep `, true` on `eventsByIds` and use ps25's `eventWindow`; add a test that `searchEvents` leaves a hidden-area event out), 12 (named venue dropped), 14 (`GET /events` lists advisories of every city). Finding 13 is met by the pasted command output above.
6. STATUS.md not updated (outside my list).
7. When ps114 lands: it also edits `router.ts` near the parse step and `answerCache.set`; my edits are elsewhere, but the `answerKey` argument list and `ask()` cache-hit block are close, so a merge may need a hand check.

## Founder said
nothing
