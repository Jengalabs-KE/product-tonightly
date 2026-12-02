# Hand-over: b44v rev3 (review round 3)

Status: finished
Model and effort: opus, high (fresh review session; I did not write this code)

What I did: reviewed the changes on oracle/b44v since round 2 (42c0d4b..98edc62): the fix2 change, the live part and the claims part. I checked that the round 2 major is fixed with a passing test, and ran the tests on the branch as it is. The report is `.review/b44v-r3.md`.

Result: Findings 8, Blockers 0, Majors 2. Tests: fail. Verdict: fix needed.
- Round 2 major 1 is fixed: the venue suite passes 47 of 47.
- Major 1: the b44v_01 constraint on venue_page takedowns breaks the admin seed. The whole admin browser suite, including the new claims browser tests, fails before any test runs.
- Major 2: claims proved by documents cannot be checked. Staff see only file names; no screen or route opens the files.
- Minors: approval with no reason is possible through the generic admin action; a curator sees "No decision yet" on a decided claim; the claims tests are outside the shared test config.
- Lows: a test name, unused code, and merge commits that name `claude/` branches.

Tests I ran (details in the report):
- Venue suite: 47/47.
- Full API suite: 147/148. The one failure is a chat rate-limit timing test outside this branch; it passed on re-run.
- Web: 179 + 101.
- Admin: unit 21, database 99, claims unit 22, claims database 4.
- Typecheck and lint pass for api, web and admin.
- pgTAP: 1/2341 fails (round 2 minor 2, still open).
- Claims browser tests: fail at setup (major 1).

Files changed: .review/b44v-r3.md, .handover/b44v-rev3.md. No product code changed. Temporary local edits I made to test were reverted and never committed: the admin seed, an API test logger and a playwright config.

Known limits:
- The claims browser tests were not seen passing. Even with the seed patched, sign-in needs the access gateway and the mail server, which this container did not run.
- I made no attack round, because this round has majors.

Next (decision 144): if round 3 is the last allowed round for this build, fix majors 1 and 2, then do one targeted check (.review/b44v-c1.md). Nilay should be told: a large build's round 3 still found majors. Major 2 has a product choice for him: build a staff document viewer, or hide the documents method until one exists. Minors and lows go to OPEN-ITEMS.md.

## Founder said
nothing
