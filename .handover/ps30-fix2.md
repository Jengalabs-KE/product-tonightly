Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the 3 majors of review round 2, each with a test that fails without the fix (checked by stashing the source file).
1) Saved-place alerts (the notify.alerts path) now skip hidden areas. 2) The finder judges the area the person named, not its neighbours: reason first, other areas searched, no live web. 3) A warned event with no place shows its caution on find_things and as a known event from a live find.

Findings:
| Finding | Change | Test |
|---|---|---|
| 1 saved-place.ts | events query: `not private.area_hidden_at(private.event_area(e.id), e.starts_at)`; offers query: `private.place_area(d.place_id)` at now and now + 24 hours; doc table rows (about lines 63 and 103) now agree and match the code | services/notify/test/advisory-pushes.test.ts "saved-place alerts (the notify.alerts path)" runs `produceSavedPlaceAlerts` and checks the job runs it; failed before the fix. Database cases written in test/db/advisory-pushes.test.ts |
| 2 router.ts | hidden check on `[query.area]` for every path (was: near list, older path only). When hidden and "near", the named area is dropped from the list searched; reason sentence goes first in the options intro; `advisoryStop` stays true so no web, page or social call | advisory-finder.test.ts "only the named area is hidden": older path, find_things, and the two no-reason cases (nothing hidden, only a neighbour hidden). The two hidden-named tests failed before the fix |
| 3 router.ts | `withEventNotices` pushes the `optionAllowed` notices into the option's cautions, once (no duplicate with a venue's note), in the find_things event branch (`cardCandidate`) and the known-event branch (`absorbFinds`) | advisory-finder.test.ts "a warned event with no place, when the catalogue's get returns no notices": find_things, and the deep-search known event (the test checks `findByTitle` was called). `events.get` returns no notices. Both failed before the fix |

Files changed:
- services/notify/src/producers/saved-place.ts
- services/notify/test/advisory-pushes.test.ts
- services/notify/test/db/advisory-pushes.test.ts
- services/agents/src/finder/router.ts
- services/agents/test/advisory-finder.test.ts
- docs/product/25-area-advisory.md
- .handover/ps30-fix2.md

Wiring files touched: none

Tests run and result:
- `@tonightly/agents exec vitest run test/advisory-finder.test.ts test/find-things.test.ts test/finder.test.ts`: pass, "Test Files 3 passed (3), Tests 52 passed (52)"
- `@tonightly/agents eval:suites`: pass, "Test Files 1 passed (1), Tests 4 passed (4)"
- `@tonightly/api exec vitest run --config src/modules/advisory/vitest.config.ts`: pass, "Test Files 3 passed (3), Tests 39 passed (39)" (needed `pnpm --filter @tonightly/huddle-engine build` and `@tonightly/geo build` first; build output is not committed)
- `@tonightly/notify exec vitest run test/advisory-pushes.test.ts test/al-producers.test.ts test/jobs-wiring.test.ts`: pass, "Test Files 3 passed (3), Tests 35 passed (35)"
- tsc --noEmit for agents and notify: no output (clean). `pnpm lint` for agents and notify: clean.
- `pnpm install --frozen-lockfile` exits 1 only for ignored build scripts (the environment).

Database tests owed (server gate):
- services/notify/test/db/advisory-pushes.test.ts, new describe "saved-place alerts, the notify.alerts path" (two cases: event push and offer push). Run on the server with Docker, as the notify db tests are run.

Self-check against the brief:
- notify.alerts sends no event push for a hidden area and no offer push for a place hidden today or tomorrow: the SQL in `produceSavedPlaceAlerts` has both checks; the fake-tx test quotes them; the database case is written, not run.
- Only the named area hidden, neighbours returned: intro starts with the reason, no option from that area (tools drop hidden-area records like the catalogue), web, page and social calls 0. Tested older path and find_things.
- Nothing hidden, or only a neighbour hidden: no "leaving" sentence, named area answered as before (test).
- Warned event with no place: caution shows on find_things and on a known event from a live find, with `events.get` returning no notices (tests, each failing without the fix).
- Doc push table matches the code: row now describes saved-place alerts with the event start and today-and-tomorrow rules; the "not filtered yet" line is removed.
- No file outside the list changed: `git diff --stat` against 7fd85ab shows only the seven files above.

Known limits:
- The reason sentence is put in the options `intro`, which has no 200-character cap in the finder code (finding 8 left as is).
- When the named area is hidden and "near" is not set, the older path still skips the search and shows closest things as before.
- The offer check uses SQL `$2 + interval '24 hours'` for tomorrow, not a second JS parameter.
- The known-event branch makes one more `optionAllowed` call per known event (it already made one for the allowed check).
- The new finder tests drop hidden-area records in the mock tools, as the real catalogue does; the mocks alone do not.

What is left or risky: Findings 4 to 8 left as the brief says (4 closest() window, 5 weekend events checked at Saturday noon, 6 hooks reach the finder by cast, 7 failed version read cached and one read per option, 8 sentence over 200 characters). Existing tests that hid a whole area list now also drop its records in the mock tools; ps114 also edits router.ts (`FinderDeps`, eval suites), and I changed only the code around line 343, `intro`, `cardCandidate`, `absorbFinds` and one new helper before `hiddenAreaFor`.

## Founder said
nothing
