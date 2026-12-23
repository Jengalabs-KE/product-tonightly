# pwfix-askhalal

Status: finished

Model: sonnet. Effort: medium. Started from `oracle/stack-1224d`.

## What pwfix-askneeds already covered

Only needs saved on the member's own profile: the words and a "Change your food needs" button. It showed no places to check. A typed "Halal dinner in Westlands" still said "Nothing on our list yet for food in Westlands".

## What changed

"Halal dinner in Westlands" now reads:

> No place on our list for food in Westlands is confirmed halal yet. Places to check with them first: A (Westlands), or B (Westlands).

The places are shown under "Places to check". Each card says "Halal not confirmed. Ask them first."

- `services/agents/src/finder/router.ts`, `answer.ts`, `level1.ts`: the words, and a new `toCheck` list on the "nothing found" answer (up to 3, or the WhatsApp limit).
- `toCheck` is separate from `closest` and `options`, which still hold only what fits. The hard-limit evaluation was not changed and passes.
- Places to check ignore only the diet. Budget, age, no alcohol and area still apply. A menu flagged for a named allergy is never offered.
- A member with a saved need gets the places to check too, under the same saved-need sentence.
- In a Plan or on WhatsApp, a need nobody typed is not named: "confirmed to fit yet", "Not confirmed for every diet".
- API: `stream.ts` checks the places to check before sending; `guest.ts` offers them to a guest on a plan instead of "I don't know of anything like that". README updated.
- Web and phone: the "Places to check" list. An older app build shows only the words, which name the places.

## Tests run (changed files and neighbours, not the full suite)

Failed first: 8 of the 9 first finder tests (the ninth is the "nothing there at all" case, which should not change), the new web test, the new phone test and the 3 new API tests.

```
services/agents, test/finder, the finder-related test files and eval:  Test Files 35 passed (35)   Tests 1158 passed (1158)
apps/web, the three Ask test files:                                   Test Files 3 passed (3)     Tests 85 passed (85)
apps/mobile, src/features/ask:                                        Test Files 16 passed (16)   Tests 371 passed (371)
apps/api, Ask config, filters "to-check level1":                      Test Files 1 failed | 2 passed (3)   Tests 17 passed | 3 skipped (20)
First screens: 62 measured, 0 over 300.0 KB.
```

- The one API file that failed could not reach a database (connect ECONNREFUSED 127.0.0.1:54422). Its 3 tests were skipped.
- Type checks pass for services/agents, apps/web, apps/mobile and apps/api. Lint passes on services/agents and the changed web, phone and API folders.

## Done when

- M8, a food need that leaves nothing in an area is said as "not confirmed yet", never as no food: done.
- The places to check are offered: done, in words and as cards, web and phone.
- A test that failed first for each: done.
- Tests of changed files and neighbours, type checks: done, except the database tests.

## Known limits

- API tests that need the database did not run (no Docker here). Beside this change: `apps/api/src/modules/ask/test/` (ask, saved-answers, going-out, event-source-switch) and `apps/api/test/guests/guest-pitch-ask.test.ts`.
- Not walked in a real browser or on a phone. Screens were checked by tests only.
- When some picks are left, the answer still says only "Left out N places that don't fit your needs".
- "Tonight" goes through Explore, so places to check can come from a neighbouring area. Each is named with its own area.
- A typed need that only a live web find could meet still reads "Nothing on our list yet", which is about our list only.

## What is left

- Run the database tests above and walk `/ask` again with "Halal dinner in Westlands".
- `STATUS.md` was left for the orchestrator.
