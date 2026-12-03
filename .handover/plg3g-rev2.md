# Hand-over: plg3g rev2 (review round 2)

Status: finished

- Session: plg3g-rev2-a1, branch `oracle/plg3g-rev2-a1` (committed here, not pushed: the launch brief says the orchestrator reads this folder)
- Model and effort I ran as: Fable 5.2 (claude-fable-5-2), high
- Started 3 Dec 2026, 14:52 UTC; finished 14:58 UTC
- Reviewed: the fix diff `0a37b44e6..origin/oracle/plg3g` (5ad1aefd). Report only, nothing fixed.

## Result

Report: `.review/plg3g-r2.md`. Round 2: 5 findings, 0 blockers, 0 majors, all minor. Tests: pass. Verdict: minors only.

- Round 1 major 1 (join limit shared by all guests): fixed for the join limit. It is now 20 joins per plan per hour, counted under the plan row lock.
- Round 1 major 2 (held guest could never be approved): fixed. The join is refused with 409 `join_needs_approval` before anything is written.
- Round 1 minor 3 (non-loop plans) and low 5 (error codes): fixed.
- Round 1 minor 4 (hand-over claims guest removal): still open on this branch. The corrected file is only on `origin/oracle/plg3g-fix1-mac`.

The five findings, short:
1. One person with the link can lock a plan: 20 joins block everyone for the hour, 39 fill it for good, and the organiser has no way out.
2. The `read`, `write` and `vote` class limits are still one bucket for all guests on the site (the open half of round 1's finding 1). Do not put real guest traffic on these routes before the trusted-address follow-up lands.
3. An honest group of more than 20 guests in an hour hits the limit and gets a confusing message.
4. The contract comment still says a guest is held on approval-needed plans; the message "Ask the organiser to add you." names something no route does.
5. Round 1's finding 4, as above.

## Tests run and result

All on the server, on my own database `tonightly_plg3g_rev2` (built with `apps/api/scripts/test-db.sh`, 46 migrations, dropped at the end). No container started. Every run went through the heavy gate.

- `vitest run test/contract/guest-plans.test.ts test/contract/plans-lifecycle.test.ts` (in `apps/api`): pass. "Test Files  2 passed (2) / Tests  44 passed (44)".
- `vitest run` (in `packages/contracts`): pass. "Test Files  1 passed (1) / Tests  9 passed (9)".
- Attacks: a temporary test file of 7 attacks on the two majors and the loop check: "Test Files  1 passed (1) / Tests  7 passed (7)". What each proved is in the report.
- Not run, as the brief says: the full suite, lint, typecheck, CI.

## What I did outside the two files

- `pnpm install --frozen-lockfile` in this folder and a build of `@tonightly/geo` and `@tonightly/huddle-engine` (their `dist` is not committed; the API tests import them). Both are git-ignored.
- A temporary test file `apps/api/test/contract/zz-rev2-attacks.test.ts` for the attacks. Deleted after the run, never committed. `git status` is clean apart from the report and this hand-over.

## Self-check against the brief

- Each of round 1's two majors is marked fixed, with code lines, the named test and attacks: yes, in the report.
- The report has the count lines, `Tests:` and `Verdict:`: yes.
- Report and hand-over committed: yes. Not pushed, because the launch brief says this session never pushes.
- Only `.review/plg3g-r2.md` and `.handover/plg3g-rev2.md` changed in commits: yes.

## Known limits

- I did not read the guest page (`oracle/pguest`, `oracle/pguest2`), so I did not check what a guest sees on the page for 429 or 409 `join_needs_approval`, or whether the page limits callers itself. Finding 2 rests on round 1's reading that the page calls the API from its own server and forwards no browser address.
- Severity is my call under decision 144: findings 1 and 2 need a hostile person, so I set them as minor (a forged input). If abuse of a plan link counts as normal use for you, they are majors.

## Founder said

Nothing. Nilay did not type in this session.
