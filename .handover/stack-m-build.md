# stack-m-build

Status: finished

Ran as: the model and effort the brief set (effort high). The name is left out, so that no vendor name goes into the repository. No helpers.

Base: `origin/main` at `f2e09489a`. Kind: build-plus.

## Result

The piece is in as one squashed commit. The full record is `.handover/stack-m.md`.

**Verdict: ready for the merge session.**

## Founder said

Nothing typed in this session, apart from the brief.

## What changed

- `4356430`: saved food needs are kept on phone, web and API.
- Then one commit: status, open items and these notes.
- The only clash was `STATUS.md`.

## Tests run

The brief has a rule for "just the diff" and also names the whole phone and web suites. The named ones were run whole. The rest of the repository's tests were not.

```
Phone, first look          Test Files  3 passed (3)       Tests  93 passed (93)
Phone, whole suite         Test Files  171 passed (171)   Tests  2609 passed | 2 skipped (2611)
40 runs under load         40 runs, exit 0 each           2440 passed, 0 failed, 0 allergies lost
Web, whole suite           Test Files  225 passed (225)   Tests  2943 passed (2943)
Web first-screen check     67 measured, 0 over 300.0 KB; plan page 298.9 KB
API, eight named files     Test Files  8 passed (8)       Tests  86 passed (86)
Contracts                  Test Files  30 passed (30)     Tests  378 passed (378)
Type checks                contracts, API, phone, web, console, notices: no errors
Lint                       no errors in changed files
```

## Done when

- One squashed commit at the commit named, neutral words, no steps to repeat an open fault: yes.
- Clashes settled with both sides' behaviour, and listed: yes, one, in `.handover/stack-m.md`.
- needsKept, needsAnyOrder and the me screens test looked at first: yes, nothing red.
- All phone tests once: yes, 0 failures.
- 40 runs with all processors busy, no allergy lost: yes, 0 of 40.
- Web, API, contracts, type checks, lint: yes, no failures.
- All database tests: not needed, the piece does not change the database.
- `STATUS.md`: every entry kept, and the words on a second check corrected: yes.
- `docs/OPEN-ITEMS.md`: every item named is added, with severity and no steps: yes.
- Nothing run on a real site, nothing loaded, no switch changed: yes.
- `.handover/stack-m.md` with counts and a verdict: yes.

## Known limits

- Not tried on a phone or in a browser.
- The first-screen check was not named in the brief. It is part of the web app's own test script, so it was run.
- The local database's network was made by hand before `scripts/db-start.sh`, as in earlier stacks.
- The branch name was given to this session. It names a vendor, so rename it when it lands.

## What is left

1. Land this: API first, then web and phone.
2. The open items it adds, the major first.
