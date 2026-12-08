# Hand-over: ps204 rev2 (review round 2)

Status: finished
Model and effort: opus, high
Branch: claude/ps204-rev2-a1-o1d91x (from origin/oracle/ps204 at 5cf9cc97)
Report: `.review/ps204-r2.md`

## Result

- Round 1's major (finding 1) is fixed: a photo added by an edit starts with consent off unless the same request
  sends `photoConsent: true`. Add, swap, reorder, remove-then-re-add, omitted consent, an older client, a retried
  request, the composer and the create path were checked by reading; none puts a new picture on the place page
  without a tick.
- Round 2 found 4 items: 0 blockers, 0 majors, 3 minors, 1 low.
  1. Mixed consent (now reachable from another client) reads as off to the author, and unticking then cannot withdraw.
  2. A stale edit screen on a second device can tick consent for a photo it never showed.
  3. Doc 08 and the screen do not say that adding a photo and saving unticked takes the earlier photos down too.
  4. The tests do not pin which photo stays on, or the reorder, removal and re-add cases.
- Verdict: minors only. Tests: pass.

## Tests, typecheck and lint

- `pnpm install --frozen-lockfile`: exit 1 on the ignored build scripts note only; packages work.
- build of api and mobile dependencies: pass.
- typecheck contracts, api, mobile: pass.
- lint contracts, api, mobile: pass.
- mobile vitest (photoConsent, didYouGo, me/reskin, me/screens): 4 files, 98 tests passed.
- API database test not run (no database here); read only.

## Founder said

(nothing)
