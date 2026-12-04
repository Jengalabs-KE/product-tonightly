# plmn12-fix1 hand-over

Status: finished
Model: sonnet, effort: medium

## What I did
- Finding 1 (json_validity share): still true. The harness (`harness.ts`) is off the list, so I applied the 98% mark per task inside the test. In the full careless-model run, `review.draft` JSON validity must be under 98% and `booking.read_reply` at least 98%. The Takes-only check stays. The gap now shows in the full run.
- Finding 2 (open point wording on Google-owned hosts): not done. The fix is in `docs/product/20-explore-and-things-to-do.md` (off the list). Making the reader refuse `blogspot.com` instead would change which blog hosts are read, which is a founder decision. The reader still lists `blogspot.com` as "blog" (`page-reader.ts:53`) and `NEVER_FETCH` has only `google.com` and `maps.google.com` from Google.

## Files changed
- services/agents/eval/bakeoff/bakeoff.test.ts
- .handover/plmn12-fix1.md

## Tests run
- `pnpm exec vitest run eval/bakeoff/bakeoff.test.ts` (services/agents): Tests 10 passed (10), Test Files 1 passed (1)
- `pnpm exec tsc --noEmit` (services/agents): no errors

## Self-check
No file outside the list changed. No migration or workflow change. The new assertions were added to a passing test; I did not first see them fail, because they assert the careless-model gap that already existed.

## Known limits
The 98% mark per suite is applied in the test, not in the harness's pass rule.

## What is left or risky
- Finding 2: needs Nilay to pick: add the Google-owned hosts (`blogspot.com`, `blogger.com`, `googleapis.com`, `gstatic.com`) to the doc list at lines 388-389 (and, if wanted, to `NEVER_FETCH`), or reword the open point at line 777 to say the list covers Google's own pages and short links only.
- A real per-suite json_validity rule would need a change in `harness.ts`.

## Blocked on
Nothing.

## Founder said
(nothing)
