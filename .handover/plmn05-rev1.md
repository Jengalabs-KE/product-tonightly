# Hand-over: plmn05 rev1 (review round 1)

Status: finished
Model: opus. Effort: high.
Branch: claude/plmn05-rev1-a1-1rzwst, started from oracle/plmn05 at a42a68c.
Started 2026-12-04 13:58 UTC, finished 14:02 UTC.

## Result

Report: `.review/plmn05-r1.md`. Round 1: 3 findings, 0 blockers, 0 majors, all minor. Tests: pass (typecheck and lint;
the two database tests NOT RUN, no Docker here). Verdict: minors only. Review of this part can stop.

## The seven fix findings

1. Fixed. The test now makes the confirmed time and the requested time differ, and fails a route that reads the requested time first.
2. No longer true on `main`, as the builder said: `plans-guests.test.ts:170-183` reads `error.code` and `ApiCallError.code`.
3. Fixed. Three tests; each matches the route code (`guests-admin.ts`, `guests/routes.ts`).
4. Left, named. The brief text is cut off and `plg3e-r1.md` is not in the repo. Needs the full text.
5. Left, named. Cut off. The gap comment is still in `shapes-bc.test.ts` (about line 166). Needs the full text.
6. Left, named. Cut off, but still true as far as the text goes: "a tie on the place and on the slot" (`shapes-bc.test.ts:127`) has no slot tie (both answer slot 1).
7. Fixed in the README; the rule matches the route. Gaps: the README does not list the "not a confirmed table" 409 and the 404 cases (report finding 1), and `bookings/self/access.ts:7` still says "any approved member (read, check-in)", which the builder did not name (report finding 2). `packages/contracts/src/bookings.ts:11` is named by the builder as off the list.

## Next

- A later part, allowed to touch `packages/contracts/src/bookings.ts` and `apps/api/src/modules/bookings/self/access.ts`, fixes the two stale lines, and adds the two missing refusals to the README.
- Findings 4 to 6 need their full text from the original report before anyone fixes them.
- The two contract tests go to the batched server database gate.

## Files changed

- `.review/plmn05-r1.md` (new)
- `.handover/plmn05-rev1.md` (new)

## Founder said

Nothing.
