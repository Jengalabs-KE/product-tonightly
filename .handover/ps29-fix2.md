Status: finished
Model and effort I ran as: sonnet, medium
What I did: Changed the hidden-place check in section 9 to expect 2 picks (this month and next month) with the message 'a hidden place keeps its picks in both months'.
Traced every other count in section 9 and section 10 by hand; all were right. Fixed the file header (line 4) to say a removed place loses its picks and a hidden one keeps them.
Files changed: supabase/tests/ps29_editorial_test.sql, .handover/ps29-fix2.md
Wiring files touched: none
Tests run and result: `pnpm --filter @tonightly/admin exec vitest run test/unit/editorial-rules.test.ts`: pass (Test Files 1 passed (1); Tests 10 passed (10)). The pgTAP file was NOT run (no database here); it was only traced by hand.
Database tests for the batched gate: supabase/tests/ps29_editorial_test.sql
Count table (rows built in sections 1 to 8: this month has places 1 to 10, published, place 5 removed; next month places 1 to 20, published; month +2 places 11 to 20, not published):
| Check (line) | Rows counted | Expected |
|---|---|---|
| 207 picks of place 6, all months | this month + next month (month +2 holds only 11 to 20) | 2 (was 1: fixed) |
| 208 anon rows this month, place 6 hidden | 10 published, minus place 5 removed, minus hidden place 6 | 8 (right) |
| 210 auto_remove audit rows for place 6 | none yet, a hide writes none | 0 (right) |
| 213 anon rows this month, place 6 live again | 10 minus place 5 | 9 (right) |
| 215 position of place 6 this month | same as saved ed_pos | equal (right) |
| 218 picks of place 6, all months, after removed | both rows go | 0 (right) |
| 219 audit rows for place 6 | one per removal at least | >= 1 (right) |
| 221 positions this month | 9 picks minus place 6 | 1 to 8 (right) |
| 224 picks of place 7, all months, after delete | both rows go | 0 (right) |
| Section 10 | unpublish, anon sees 0, one unpublish audit row | 0 and 1 (right) |
The file uses no_plan(), so there is no fixed plan(n) to update.
Self-check against the brief:
- Hidden-place check expects 2: line 207 now reads `..., 2, 'a hidden place keeps its picks in both months'`; the table above shows why.
- Every other count in sections 9 and 10 traced and right: table above; no other count changed.
- Header says what the file checks: new line 4 reads "a removal that keeps a live month showing, and a removed place losing its picks while a hidden one keeps them."
- No file outside the list changed: only the test file and this hand-over.
Known limits: pgTAP not run here; the trace relies on section 6 and 6b adds as read in the file.
What is left or risky: nothing. Findings 2 and 3 of .review/ps29-r2.md are minors and are not in this part.

## Founder said
nothing
