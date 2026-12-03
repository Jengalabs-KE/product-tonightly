Status: finished

# pbp11: the fact-question set

Model and effort I ran as: Opus, normal (the brief set Sonnet, high; the planning seat gave this row to the Mac build seat, which runs on Opus). Built from main 85061070, branch `oracle/pbp11-build-mac`. Review: `.review/pbp11-r1.md`.

## What was built
- `services/agents/eval/suites/fact-set.ts`: 100 made-up fact questions ("open now?", "parking?", "dress code?", "how much?", plus age, booking, wifi, kids) over 12 made-up places and events. Ids `FACT-001` to `FACT-100`. Each case names the field the answer must come from, or "not confirmed" when that field is empty.
- `services/agents/eval/suites/fact-set.test.ts`: 8 tests (count and ids, field match, filled fields carry a source and check date, empty fields expect "not confirmed", English and Swahili coverage, no real phone numbers or links).

Mix: 45 cases with a filled field, 55 "not confirmed"; 65 English, 35 Swahili (some in mixed Swahili and English, as people in Nairobi ask). Every record meets every kind of question, and every kind has filled and empty cases in both languages. Events are asked when they start, not whether they are open. The labels are pinned in a snapshot, so a record edit that flips a case fails the test.

## Tests
`pnpm --filter @tonightly/agents lint typecheck test` in `services/agents`: lint and typecheck clean, 19 files and 1630 tests pass.

## Self-check
- No real venue, person, phone number or link. All names are made up.
- Nothing outside `eval/suites/` changed. The answer rules (pbp78) are not part of this row.

## Known limits
- `Place` in `src/types.ts` has no parking, dress code, wifi or kids fields, so the set keeps its own `FactRecord` shape. When the place record gains them, map one to one.
## Wiring files touched
None.

## What is left or risky
- Wiring, with the answer rules (pbp78): in `services/agents/eval/suites/run-suites.ts` import `FACT_SET` from `./fact-set.js` and add a fact-question suite with pass mark 95%; add `expect(FACT_SET).toHaveLength(100)` to `eval/suites.test.ts`. Left out here because pex44 changes `run-suites.ts`.

## Founder said
Nothing.
