# pfsecip-rev: first review of the per-visitor link limit

Status: finished

Ran as: opus, effort high (as the brief set it).

## What changed

Report only: `.review/pfsecip-r1.md`, and this file. No product code changed. The merge with main was local and was not pushed.

Result: 0 blockers, 1 major, 6 minors. Tests: pass.

The major: on the guest routes, wrong codes that arrive together can get more answers than are left. The previews already hold. It is older than this branch and the harm is small, but the brief makes it a must.

## Tests run

On `origin/claude/rate-limit-audit-e7si7i` merged with `origin/main` (06399e11c):

- API, six groups on separate databases: `Tests 108 passed (108)`, `Tests 115 passed (115)`, `Tests 74 passed (74)`, `Tests 31 passed (31)`, `Tests 28 passed (28)`, `Tests 33 passed (33)`
- Web guest pages: `Test Files 29 passed (29)`, `Tests 313 passed (313)`
- Console: `Test Files 1 passed (1)`, `Tests 3 passed (3)`
- Phone: `Test Files 26 passed (26)`, `Tests 387 passed (387)`
- Front door check: 17 ok, 0 FAIL. Staging check: 117 ok, 0 FAIL.
- Type check of API, web, console and phone: exit 0 each. Lint of the changed API files: exit 0.

## Done when

- Branch reviewed merged with main, merge not pushed: done.
- Main lacks `link-misses.ts`, so reviewed what the branch adds to `oracle/pfsecmd`: done.
- Caller cannot choose their address: met. Cannot escape the limit: met on previews, not on guest routes (finding 1).
- Visitors behind one front door never all shut out: met with the settings in place (findings 2 and 3 say when not).
- Setting stated and safe when missing: met, with a gap (finding 3).
- Diff tests and type check run: done, all pass.
- No steps to abuse anything, no site address: done.
- Counts and "Tests" at the top of the report: done.

## Known limits

- Nothing was tried on the live server, a live link or a real phone.
- Not known whether `GUEST_GATEWAY_SECRET` is set on the server.
- An early API run failed because the test databases had not been made. Rebuilt the repo's normal way, every group passed.
- The branch name given to this session names a vendor (decision 146). Rename when landing.

## What is left

- Settle finding 1, then a short check of that fix.
- Findings 2 and 3 are best done before the next deploy.
