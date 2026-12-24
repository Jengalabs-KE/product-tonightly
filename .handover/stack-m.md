# stack-m: one checked piece joined onto main

Base: `origin/main` at `f2e09489a`. One squashed commit for the piece, then one for these notes, the status and the open items.

## What is in

| Commit | Piece |
| --- | --- |
| `4356430` | Saved food needs are kept: phone, web and API (`mac/food-needs-kept` at `377dd485a`, that commit and no later one) |

Compared file by file: every file of the piece is the same here as on its own branch, except `STATUS.md`. The notes commit then changes two lines of the piece's own notes.

## Clashes, and what was kept

| Where | Clash | Kept |
| --- | --- | --- |
| `STATUS.md` | Both sides added entries at the top | All of them. The piece's entry no longer says that a full run and a second check are to come |

**That was the only clash.** No other file is changed by both. Where the piece meets main's latest changes, read and tested:

| Where they meet | Both sides' behaviour |
| --- | --- |
| "A phone's pages belong to the person signed in" (main) and the sign-up answers (piece) | Main starts each page afresh when a person leaves. The piece keeps one current copy of the answers, for one account, and empties it when the account changes. A save that waits its turn stops when someone else signs in. The tests of both pass together |
| The phone's Privacy page, under the same rule | Main's settings pages start afresh; the piece's save says what it was based on. Both stay |

## Database steps

None. **Order of release: API first, then web and phone.** An older API refuses the new field.

## Counts

| What | Result |
| --- | --- |
| Phone, first look: needsKept, needsAnyOrder, me screens | 93 passed (3 files) |
| Phone, whole suite, once | 2609 passed, 2 skipped, 0 failed (171 files). The two skipped only draw pictures when asked to |
| Of which the me screens test, whose repaired part had never run | 64 passed, 0 failed |
| Sign-up screens and lostAnswer, 40 runs under load | 40 of 40 runs passed: 2440 passed, 0 failed |
| Web, all unit tests | 2943 passed (225 files) |
| Web first-screen check, with a production build | 67 pages measured, 0 over 300.0 KB. The biggest is the plan page: 298.9 KB, as before |
| API on a throw-away database, the eight files named | 86 passed (8 files) |
| Contracts | 378 passed (30 files) |
| Type checks | contracts, API, phone, web, console, notices: no errors |
| Lint of every changed code file | no errors |

**No run lost an allergy: 0 of 40.** "Adding a need keeps the allergy saved before" passed 40 of 40. "Saves the first name" also passed 40 of 40 here.

How the load was made: one endless loop for each of the 4 processors, all 4 alive at the end of every run, two test runs side by side, load average 6.7 to 10.4. The loops were stopped by their process ids.

## Failures

None, so there was nothing to compare with main.

## Not run

- Database rules (pgTAP): the piece does not change the database.
- The rest of the API, notices, console, agents and importers.
- Browser journeys, a real phone and the full CI run.
- Nothing was run on a real site or loaded anywhere.

## To know at landing

- **One major stays open** until every phone has the new build: an older phone build can still save two of the food needs without reading the account first. It is in `docs/OPEN-ITEMS.md`.
- `docs/OPEN-ITEMS.md` gained ten rows: that major, six minors, one gap in a test and two test repairs. No row was removed.
- The 40 runs did not show the "saves the first name" fault, so its cause is still not known.
- The plan page has 1.1 KB left under the first-screen limit.
- No switch changed. Parties stay off.

## Verdict

**Ready for the merge session.** The piece is in, the one clash is settled with every entry kept, the full phone run has 0 failures, and no run lost an allergy.
