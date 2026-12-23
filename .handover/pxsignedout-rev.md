# pxsignedout-rev: first review of the signed-out and sign-in work

Status: finished

Ran as: the model and effort the brief set (its header line), no helpers. The model name is left out here, because nothing pushed may name an AI tool.
Branch: `claude/pxsignedout-rev-sa5gkd`. Report only: no code changed.

## Result

0 blockers, 1 major, 2 minors. Tests: pass. **Not ready to land** until finding 1 is fixed. The report is `.review/pxsignedout-r1.md`.

- **Major:** if a sign-in ends part way through sign-up, the page keeps that person's phone number, tastes and food or faith answers. The next person to sign up on that open page sees them. Rare, but private.
- **Minor:** a sign-out the person chose can still open sign-in, if another call is refused at that moment.
- **Minor:** an Ask answer asks its question once more as a visitor while sign-in opens.

## What changed

- `.review/pxsignedout-r1.md` (new) and this file. The merge with main was local and was not pushed.

## Tests run

- Web, every test: `Test Files  148 passed (148)`, `Tests  2283 passed (2283)`
- Type check and lint, web: exit 0 for both
- First screens: `63 measured, 0 over 300.0 KB; biggest /me at 298.2 KB.`
- The new test file against main's code: `Tests  14 failed | 15 passed (29)`
- Own checks (not kept): `Tests  8 passed (8)`
- Real browser on the built app with a stand-in API: 8 pages in 3 states, all as intended

## Done when

- The fault is closed: **yes**, checked in tests and in a real browser.
- No redirect can be sent to another site: **yes**.
- Nothing private shows signed out: **no**, because of finding 1. Every other page checked is clean.
- All tests of each changed package, type checks and the first-screen check: **run, all pass**. Only the web app changes.
- Report with counts and "Tests" at the top: **done**.

## Known limits

- Not run: API and database tests, the Playwright suite, the real API.
- Finding 3, and the part of finding 1 about the personalisation answer, were read in the code and not run.

## What is left

- Fix finding 1 (2 and 3 can go with it), then a second review.
- A separate small task, already on main: "Suggest to plan" keeps showing plan names on an open place page after another tab signs out.
