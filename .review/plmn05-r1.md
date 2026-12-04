# Review: plmn05, round 1

Diff: `origin/main...origin/oracle/plmn05` (base 56b566e0, tip a42a68c). Files: `bookings-self-checkin.test.ts`,
`plans-guests.test.ts`, `bookings/self/README.md`, `.handover/plmn05-fix1.md`. Reviewer: opus, effort high, a fresh session.

Round: 1
Findings: 3
Blockers: 0
Majors: 0
1. [minor] apps/api/src/modules/bookings/self/README.md:13 The check-in row lists its refusals as if complete (not In 403, outside the window 409, closed plan 409 `plan_closed`, already checked in 409), but the route also refuses a booking that is neither confirmed nor an unanswered self booking (draft, waiting for the organiser's OK, counter-offered, declined, cancelled: 409 `conflict`, "Only a confirmed table can be checked in", `routes.ts:365`), and gives 404 to a member not yet approved and to a stranger (`memberPlan`). Suggested fix: add "not a confirmed table (409 `conflict`)" and "not an approved member (404)" to the list.
2. [minor] apps/api/src/modules/bookings/self/access.ts:7 Still says `memberPlan` is "any approved member (read, check-in)". This is a third stale statement of the check-in rule, beside `packages/contracts/src/bookings.ts:11`; the hand-over names only `bookings.ts`. Both files are off this part's list, so this is a naming gap, not a fix gap. Suggested fix: name `access.ts:7` with `bookings.ts:11` in the follow-up, one line each: "a member who is In, from 60 minutes before the table time to 4 hours after it, not on a closed plan".
3. [minor] .handover/plmn05-fix1.md:22 The typecheck is summarised ("no errors in the changed test files", errors only in `services/notify`), not pasted, so the round's test evidence cannot be checked from the hand-over. The database tests were never run (allowed by the brief and named). Suggested fix: paste the command's output, or its error lines, in the hand-over.
Tests: pass
Verdict: minors only

## The seven fix findings

1. Fixed. The test now makes `confirmed_slot` (3 hours away, outside the window) differ from `requested_slot` (10 minutes away, inside), asserts they differ, and expects 409 `conflict`; then swaps them and expects success. A route that read `requestedSlot` first, or alone, fails the first half; a route that read `confirmedSlot` alone fails nothing, which is right (an unanswered booking has no confirmed time and is covered by the other window tests). Matches `routes.ts:367`. The `bookings_scope` trigger on `requested_slot` only recomputes `night`; no trigger refuses the admin updates.
2. Confirmed no longer true on `main`. `plans-guests.test.ts:170-183` reads `ApiCallError.status`, `.code` and `.message` (fields of `ApiCallError` in `packages/contracts/src/client.ts:4`) and the raw body as `body.error.code` and `body.error.message`. The file has not changed on `main` since `d10af45`. Nothing to fix.
3. Fixed, three tests, checked against `plans/guests-admin.ts` and `guests/routes.ts`:
   - Unticking "they know": `setGuestTheyKnow` calls `unclaim` (token cleared, votes, Can'ts and slot answers deleted, state `in`) before writing `they_know = false`; the old token then finds no row in `loadGuest` and gets 401. The row check (`tokenHash: null, n: 0`) relies on the admin client's camel-case columns, as the other tests in this folder do.
   - Late claim on a locked plan: `claimGuestName` uses `takesIn`, which takes `locked`; `card.you` is `{ firstName, state }` per the `GuestCard` contract. `lockIt` is in scope (same `describe`).
   - Another plan's guest id: `find` (they-know, claim, approve) and the scoped `delete` (remove) both filter by `plan_id`, so each gives 404; the final `toEqual(guests)` would catch a they-know change leaking across plans.
4. Left, named by the builder: the brief's text is cut off (`sc-04.test.ts:26-103`, "not walked on the API: open-vote ..."), and the original report `plg3e-r1.md` is not in the repo. I cannot judge it from the cut text either. Needs the full text in a later part.
5. Left, named: cut off. The gap comment ("a slot tie goes to the earlier slot ... the lock never writes the winning slot to the Plan") is still in `shapes-bc.test.ts` (now about line 166). Needs the full text.
6. Left, named: cut off. Still true on `main` as far as the cut text goes: the `describe` is titled "shape C: row 4, a tie on the place and on the slot" (`shapes-bc.test.ts:127`), but Brian and Sam both answer slot 1, so there is no slot tie in the test. Needs the full text, then a rename or a real slot tie.
7. Fixed in the README only. The README's rule matches the route: In only (`me?.state !== "in"` gives 403 `forbidden`), 60 minutes before to 4 hours after the confirmed time, else the requested time (`CHECK_IN_OPENS_BEFORE_MS`, `CHECK_IN_CLOSES_AFTER_MS`, edges inclusive), closed plan is `cancelled`, `expired` or `happened` (409 `plan_closed`), already checked in 409 `conflict`. Gaps: finding 1 above. `packages/contracts/src/bookings.ts:11` is off the list and named by the builder; `access.ts:7` is not named (finding 2 above).

## Round earned

- The fix brief has a "Done when". The builder's hand-over has what was done per finding, files changed, tests run, self-check and known limits.
- The typecheck was run and reported, not pasted (finding 3). The database tests were not run (no database), and are named as never run.
- No file outside the allowed list changed. No secrets, real names, phone numbers or local paths; guest names are made up. No vendor name in the diff.

## Tests

`Tests: pass` means every test that could run here passed. The database tests could not run.

- Typecheck, `apps/api`: `pnpm --dir apps/api exec tsc --noEmit --pretty false` after `pnpm install --frozen-lockfile` and building `packages/geo` and `packages/huddle-engine` (their types come from `dist`). Exit 0, no output, `src` and `test` included. A first run before those two builds showed only "Cannot find module '@tonightly/huddle-engine' / '@tonightly/geo'" errors and their knock-on implicit-any errors, none in the reviewed files: a set-up gap, not the code.
- Lint, the two changed tests: `pnpm --dir apps/api exec eslint test/contract/bookings-self-checkin.test.ts test/contract/plans-guests.test.ts`. Exit 0, no output.
- NOT RUN: `test/contract/bookings-self-checkin.test.ts` and `test/contract/plans-guests.test.ts` (vitest). No Docker daemon in this session (`/var/run/docker.sock` missing), so no database. They go to the batched server database gate. My read of each new or changed test against the route code is under findings 1 and 3 above.
