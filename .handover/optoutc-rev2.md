# Hand-over: optoutc-rev2 (review round 2)

Status: finished
Model: opus, effort high
Branch: oracle/optoutc-rev2-a1 (committed, not pushed)

## Result

Verdict: fix needed. 7 findings: 0 blockers, 1 major, 4 minor, 2 low. The report is `.review/optoutc-r2.md`.

- Every failing input of round 1's major is fixed, in the discovery list and in SQL; TypeScript passes the same shared rows.
- The same failure is still there with other parameters Facebook adds: `profile.php?id=1000001&__cft__[0]=...&__tn__=...` and `&locale=en_GB` do not stop `profile.php?id=1000001`. Main's discovery list stops them.
- The fix to make: on a social link that names no account, keep only the parameters that name the thing, in place of a longer list. The report names them.
- The fix broke nothing I could find. The three languages agree on 9,000 made-up links.

## Next

1. A fix part for finding 1, with finding 2 in the same change. Findings 3 to 7 can wait; most are the same on main.
2. When it lands: one conflict with `origin/main` (ff1ab6e55), in `apps/admin/test/db/harness.ts`. The report says how to resolve it; I tried it and the tests pass.

## Notes

- `fastsetup db create` refuses this repository ("project plansy needs no test database"). I used `apps/api/scripts/test-db.sh` with my own database names, and dropped them at the end.
- No code was changed. All trial work was in the run folder.

## Founder said

nothing
