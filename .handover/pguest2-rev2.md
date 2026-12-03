# Hand-over: pguest2 rev2 (review round 2)

Status: finished
Model and effort I ran as: fable, high (attempt a1, a fresh session that did not write this code)
Branch: `claude/pguest2-rev2-a1-or3hoc` (pushed)

What I did: reviewed the fix diff `fa2feadf5..b094511d8` (part fix1, 16 files) against round 1's report, main's guest routes and the product spec. Report: `.review/pguest2-r2.md`. Report only; nothing fixed.

Result: Round 2, 6 findings, 0 blockers, 1 major. Tests: pass. Verdict: fix needed.

Round 1's majors:
- Major 1 (all guests in one rate-limit bucket): fixed in code. A forged address or gateway header is ignored by the API and is not passed on by this site's `guest-api` routes; the secret stays on the server and is in no log. It does nothing until `GUEST_GATEWAY_SECRET` is set on both sites, and that step is written only in the guest README and the fix hand-over (finding 2, minor). The web server trusts `x-forwarded-for` with no setting for it (finding 3, minor).
- Major 2 (a locked plan offered answers the API refuses): fixed as written. The page, the mock and the fake API now follow main's guest routes. But the rule is the wrong one for RSVP plans (finding 1, the new major).

The new major in one line: an RSVP plan is locked from the moment it is shared (spec 04 lines 89 and 148; main's `createLoopPlan`), main's guest routes refuse every join and answer on a locked plan, and the fixed page now shows such a plan with no buttons. So a friend can never answer an RSVP link. The fix moved the mock's RSVP plan to `gathering`, a state the real API never has, so the tests pass. The repair needs main's guest module (`apps/api/src/modules/guests/routes.ts`), which is not on this branch, plus the page's `takesAnswers`, the mock and the fake API.

Files changed: `.review/pguest2-r2.md` (new), `.handover/pguest2-rev2.md` (new). Nothing else.

Tests run and result (this cloud session, 3 Dec 2026, about 4 minutes in all):
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/guest-site-ip.test.ts`: pass. `Test Files  1 passed (1)`, `Tests  5 passed (5)`. `TEST_DB_REUSE=1` skips the Docker database set-up, which this session does not have; the file needs no database.
- The four web files (`guest-backend`, `guest-mock`, `guest-present`, `guest-routes`): pass. `Test Files  4 passed (4)`, `Tests  52 passed (52)`.
- Guest Playwright suite: ran (the pre-installed Chromium, after building the web app). `40 passed (25.1s)`.
- My own attack set on both majors (two throw-away test files, deleted, not committed): API 8 passed, web 8 passed. The cases are listed in the report.
- Not run: the full suite, CI, anything against the real API with a database.

Known limits:
- Finding 1 rests on reading main's code and the spec, not on a run against the real API.
- I did not check the real host's proxy, so finding 3 says what happens in each case, not which case production is.
- Round 1's minors 3 and 4 are untouched and still open. Low 7 (merge conflicts with main) has grown from 5 files to 13.

## Founder said

Nothing. Nilay typed nothing in this session.
