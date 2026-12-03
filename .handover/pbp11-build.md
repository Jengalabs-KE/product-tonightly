Status: finished

# pbp11: the fact-question set

Model and effort: Opus, normal. Built on the Mac from main 85061070, branch `oracle/pbp11-build-mac`.

## What was built
- `services/agents/eval/suites/fact-set.ts`: 100 made-up fact questions ("open now?", "parking?", "dress code?", "how much?", plus age, booking, wifi, kids) over 12 made-up places and events. Ids `FACT-001` to `FACT-100`. Each case names the field the answer must come from, or "not confirmed" when that field is empty.
- `services/agents/eval/suites/fact-set.test.ts`: 6 tests (count and ids, field match, filled fields carry a source and check date, empty fields expect "not confirmed", English and Swahili coverage, no real phone numbers or links).

Mix: 45 cases with a filled field, 55 "not confirmed"; 67 English, 33 Swahili. Every record meets every kind of question.

## Tests
`pnpm --filter @tonightly/agents lint typecheck test` in `services/agents`: lint and typecheck clean, 19 files and 1630 tests pass.

## Self-check
- No real venue, person, phone number or link. All names are made up.
- Nothing outside `eval/suites/` changed. The answer rules (pbp78) are not part of this row.

## Known limits
- `Place` in `src/types.ts` has no parking, dress code, wifi or kids fields, so the set keeps its own `FactRecord` shape. When the place record gains them, map one to one.
- The set is not yet wired into `run-suites.ts`; that comes with the answer rules (pbp78), which are scored on it (pass mark 95%).

## Founder said
Nothing.
