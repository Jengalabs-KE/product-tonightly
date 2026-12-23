# pf29 review, round 1 (run pf29-rev1-a1)

Status: finished

- Model: claude-sonnet-5-6 (Sonnet 5.6), effort high
- Kind: review only; no code changed
- Reviewed: `oracle/pf29` (b7711f698) against 76cfb9e5c
- Report: `.review/pf29-r1.md`

## Result

Fix needed: 0 blockers, 4 majors, 5 minors, 1 low. The named tests pass.

The four majors:
- A wish can be read as a refusal ("can't say no to sushi"), and the thing asked for is hidden.
- "niko na 5k, max 1k each" now gives a 5,000 budget; before it gave 1,000.
- "tarehe 31 jioni" now means today, and the booking assistant drafts a table for tonight.
- The booking assistant still picks a rooftop after "sio rooftop".

## Checks

- Agents 343 passed, ranking 40 passed, API 44 passed, typecheck and lint 9 of 9.
- The `level1.test.ts` failure in the API ask module also happens on the base.
- The merge with today's `origin/main` is clean; the merged tree was not tested.
- Dependencies were installed with `pnpm install --frozen-lockfile`. The test database `tonightly_pf29rev` was made and dropped.

## Founder said

Nothing.
