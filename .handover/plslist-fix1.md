Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed majors 1 to 4 in `docs/store/listing.md` (feedback line dropped, review notes now true, row 4 `not ready`, blockers 4, 12, 13). Also reworded "people who went" (minor 7, needed by the new check).
Rewrote the claim check in `tests/unit/store-listing.test.ts`: every sentence of every prose field (incl. promo, short, review notes) must hit the banned list, an exact allow-list entry, or map to a `works` row.
Files changed: docs/store/listing.md, tests/unit/store-listing.test.ts, .handover/plslist-fix1.md
Wiring files touched: none
Tests run and result:
- `pnpm --filter @tonightly/tests exec vitest run unit/store-listing.test.ts`: pass. `Test Files  1 passed (1)`, `Tests  67 passed (67)`
- `pnpm --filter @tonightly/tests lint`: pass (`eslint .`, no output)
- `pnpm --filter @tonightly/tests typecheck`: pass (`tsc --noEmit`, no output)
Self-check against the brief:
- whatsnew promises no feedback: line removed; test "what's new text promises no in-app feedback" plus banned `/feedback|tell us|what you think|we read/` over every field.
- review.notes claims no consent or AI notice: now says provider TO CONFIRM and that the app does neither yet (TO CONFIRM sentence); test "review notes claim no AI consent step..." passes.
- Row 5 and blocker 4 say "say in the Ask screen that Tilly is an AI": test "row 5 and blocker 4 ..." reads both. Section 5 AI chat row no longer reads as if a consent exists.
- Both checks cover all fields: one function `checkCopy` over CLAIM_FIELDS; test puts each scratch sentence into promo, short and review.notes and expects problems.
- Phrases caught: one in-memory case per phrase ("Book tables", "pay deposits", "tell us", "after the person agrees", "people who went", plus two extras), in every claim field; the real document passes.
- Claim-to-row: CLAIM_ROWS maps sentences to F-IDs that must be `works`; unmapped sentence and non-works row each have a test. Allow list is exact sentences only. TO CONFIRM text is cut up to its sentence end, the rest of the field still checked (test).
- Row 4 `not ready`, section 8 items 12 and 13: test reads them.
- Row 17 evidence reworded to match the new test.
- Whole test file passes (67).
Known limits: The row mapping is keyword-per-sentence, so it proves a sentence touches a works row, not that the whole sentence is true; the banned list and allow list carry the rest. Allow-list truths (location asks first, 18+, no payments) were taken from the round 1 review table, not re-checked in code. Apple/Google name, title, keywords and URL fields are not claim-checked.
What is left or risky: Minors and lows 5, 6, 8, 9, 10, 11, 12, 13 of `.review/plslist-r1.md` are untouched (plan chat reporting, "Tonightly" in SMS, shared-location answer, F14 photos, row 7 citation, "ai"/"user" substring topic checks, F08 web search, handover model note). The round 2 reviewer may check finding 7's wording (done here).
Blocked on: n/a

## Founder said
nothing
