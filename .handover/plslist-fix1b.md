Status: finished
Model and effort I ran as: sonnet, medium
What I did: Rebuilt the copy claim check in `tests/unit/store-listing.test.ts`: whole-sentence exact map instead of keyword patterns, banned list now runs on name, Google title and each keyword, no all-caps or label lines skipped except today's exact headings and labels (case-sensitive), colon parts checked separately.
Added test cases for bypass cases (a) to (d), append cases, and a row 17 assertion. Reworded row 17 (now `check`) to say the test is a guard against known bad phrases and a person reads each sentence; not proof.
Files changed: tests/unit/store-listing.test.ts, docs/store/listing.md, .handover/plslist-fix1b.md
Wiring files touched: none
Tests run and result:
- `pnpm --filter @tonightly/tests exec vitest run unit/store-listing.test.ts`: pass. "Test Files 1 passed (1)", "Tests 73 passed (73)"
- `pnpm --filter @tonightly/tests lint`: pass (eslint, no output)
- `pnpm --filter @tonightly/tests typecheck`: pass (tsc --noEmit, no output)
Self-check against the brief:
- (a) name, title, keyword banned: test "(a) ..." passes, four cases.
- (b) all-caps and label lines: test "(b) ..." appends each line to every claim field; only the exact headings/labels now skip.
- (c) five sentences: test "(c) ..." runs each in every claim field.
- (d) "Plansy takes M-Pesa.": test "(d) ..." in every claim field.
- Append cases: test covers a row-mapped sentence and allow-listed ones (age, not-the-venue, launching).
- Real document passes: "every copy sentence in every claim field ..." now includes name, title and keywords, and passes.
- Row 17: test asserts status `check`, the words "guard against known bad phrases", "person reads each sentence" and "not proof".
- Earlier cases: none removed or weakened; whole file 73 of 73.
Known limits: The exact-sentence map must be edited whenever copy changes (by design). Banned phrases are still a list: a new false claim in unlisted words fails only because it is not in the exact map. Row 17 changed from `ok` to `check` (allowed by the brief). I did not run the new cases against the old check to see them fail first. Finding 2 (`stripConfirm`) is untouched.
What is left or risky: nothing

## Founder said
nothing
