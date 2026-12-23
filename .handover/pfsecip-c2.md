# pfsecip-c2: round 2 check of the per-visitor link limit fix

Status: finished

Ran as: opus, effort high (as the brief set it).

## What changed

Report only: `.review/pfsecip-c2.md`, and this file. No product code changed. The merge with main was local and was not pushed.

Result: 0 blockers, 0 majors, 5 minors. Tests: pass. The round 1 major is closed.

## Tests run

On `origin/claude/pfsecip-fix1-wpuefk` (39c7c40cc) merged with `origin/main` (0730253ec):

- API, six groups on separate databases: `Tests 130 passed (130)`, `Tests 129 passed (129)`, `Tests 133 passed | 2 expected fail (135)`, `Tests 146 passed | 2 expected fail (148)`, `Tests 158 passed (158)`, `Tests 137 passed (137)`
- Web guest pages, two halves: `Tests 125 passed (125)`, `Tests 188 passed (188)`
- Staging check: 146 ok, 0 FAIL. Front door check: 17 ok, 0 FAIL.
- Type check of API and web: exit 0 each. Lint of the changed API files: exit 0.
- Own probes, not committed: wrong codes and good calls sent together, before and after the fix; the deploy script run through with a stand-in for docker.

## Done when

- Fix branch reviewed merged with main, merge not pushed: done. Three files conflicted; I kept the fix branch's side, and the report says why that is right.
- Whether the major is closed, with requests sent together by me: done. Closed.
- Whether ordinary visitors are shut out: done. Not in normal use; one small side effect (finding 1).
- Whether the deploy script breaks: done. It does not.
- No steps to abuse anything, no site address: done.
- Counts and "Tests" at the top of the report: done.

## Known limits

- Nothing was tried on the live server, a live link or a real phone. No real image build through `deploy.sh`.
- Not known whether `GUEST_GATEWAY_SECRET` is set on the server.
- The first API run failed because my groups shared one made-up phone number counter. Run again with one each, all passed.
- `scripts/db-start.sh` stopped here because this machine's docker words a missing network differently. I made the same network by hand. Not part of this review.
- The branch name given to this session names a vendor (decision 146). Rename when landing.

## What is left

- Land the fix: in the three conflicts take the fix branch's side.
- On the server, before the next deploy: set `GUEST_GATEWAY_SECRET` if it is missing, then deploy once with the profile of the link in use.
- The five minors can wait.
