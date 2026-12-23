Round: 2 (check of fix 1)
Findings: 3
Blockers: 0
Majors: 0
Minors: 3
Tests: fail (1 old API test and 1 old phone snapshot; both fail the same on main without this branch. 3 more failed once by chance and pass when run again. Everything else that ran passes.)

Checked: the pt4 fix branch (`pt4-fix1-merge-review-qgsvqk`) at `6c00995ef`, against the first review (`.review/pt4-r1.md`: 1 major, 8 minors).
Merged locally with `origin/main` at `ce15cfbc15dbe0c4f4889925a77819d54b07d83b`. Not pushed.
`main` moved during this check, from `f58ce8595` to `ce15cfbc1` (pxclosed). Everything was run on the first merge, and the changed parts again on the newer one.
Reviewer: a session that did not write the code. Made-up data only, on throwaway local databases and containers.

**The major is closed, and nothing broke.** It was tried with real containers, which the fix session could not do. Ready to land, with one small merge conflict (below).

## The major: the web could still show a real venue's number after the switch

**Closed.** The switch was run on this machine with the branch's own `compose.yaml`, a production build of the web and the API, and only the two sign-in settings changed, as the runbook says. A visitor kept loading a real-looking place the whole time.

| Compose file | When | Web container | Number and buttons | "Booking isn't available" note |
|---|---|---|---|---|
| This branch | before the switch | first one | shown | no |
| This branch | during, about 9 seconds | being replaced | error page, nothing shown | no |
| This branch | first visit after | **a new one** | **gone** | yes |
| Before the fix | first visit after | the same one | shown | no |
| Before the fix, then the runbook's command in step 6 | first visit after | a new one | gone | yes |

- The new web container starts only when the new API is healthy, so it cannot pick up an old answer.
- A made-up venue keeps its buttons, with its reserved number.
- The new check in `test-staging.sh` works: with the setting taken out of the web service, it fails.
- The site is down for about 9 seconds at the switch. That is normal for this set-up.

## The eight minors of round 1

| # | Result |
|---|---|
| 2. The refused link carried the address in a header | Closed. Taking the fix out makes two tests fail |
| 3. The clean-up of a venue's own words | Closed as asked. Two small side effects: findings 1 and 2 |
| 4. `/health` with the database down | Closed. Taking the fix out makes a test fail |
| 5. The tester privacy page | Closed. The words match what the app does. Nilay still reads the new notice and answers question 11 |
| 6. The web night page said to call the venue | Closed for places and events. Not for a thing to do: finding 3 |
| 7. The phone's dead "Source" button | Closed, by its tests. Not tried on a phone |
| 8. A made-up venue with a number outside the reserved range | Closed. Tilly does not offer it or draft there; taking both checks out makes two tests fail. The runbook's count ran as written: 0 with reserved contacts, 1 with a real-looking number, 1 with a real-looking site |
| 9. The runbook on `.env.staging` | Closed |

## Findings

1. [minor] `apps/api/src/lib/venue-guard.ts:139`. **A spaced number typed right after the word "Box" now stays in a venue's text.** The new rule keeps the digits after "Box" as a post box without looking at what follows them. Before this fix the same text was hidden. It is an unlikely thing for a venue to write, and the app makes no button of it. Fix: keep a post box only when no more digits follow, and add the case to the test.
2. [minor] `apps/api/src/lib/venue-guard.ts:146,148`. **Some harmless words are now hidden.** A missing space after a full stop, before a two-letter word ("Try our burger.it is good"), reads as a web address. A plot number with slashes ("LR No. 209/12345/67") and three prices with slashes ("1000/1200/1500") read as a phone number. The hand-over names the prices. It only shows while testers are on, and it errs on the safe side. Fix, if wanted: leave out two-letter endings that are common words (in, is, it, no, so, to), and numbers after "LR No.".
3. [minor] `apps/web/app/(consumer)/night/_night/load.ts:49-52`. **The web night page can still say "message or call the venue yourself" while testers are on.** It does so when the plan's pick is a thing to do, because only places and events are asked for the note, and when that one look-up fails. No number or button is shown. Fix: ask for the activity's note too, and leave the sentence out when the look-up fails.

## For whoever lands it

- **Merge conflict with the newer `main`, in two files:** `apps/web/app/(guest)/_components/guest/IDecideGuest.tsx` and `apps/web/src/consumer/plan/IDecideHome.tsx`. Each is one import line where both sides added names. Keep both: `iDecideClosedLine` from `main`, and `isMadeUpVenueName, MADE_UP_VENUE` from this branch. With both kept, the type checks and the tests of those pages pass.
- No migration. No new setting: the web is given one that the API already had.
- `.handover/pt4-fix1.md:5` gives the full branch name with its prefix, and so do two merge messages. Shorten the first, and land the files, not the history.

## Tests

### Everything, on the merge with `f58ce8595`

- API, full suite in four parts, each on its own database: `Tests 506 passed | 1 expected fail (507)`, `Tests 2 failed | 380 passed | 5 expected fail (387)`, `Tests 1 failed | 580 passed | 4 expected fail (585)`, `Tests 517 passed (517)`
- API modules, each with its own settings:

  | Module | Count |
  |---|---|
  | advisory | `Tests 39 passed (39)` |
  | ask | `Tests 124 passed (124)` |
  | consents | `Tests 31 passed (31)` |
  | editorial | `Tests 6 passed (6)` |
  | freshness | `Tests 20 passed (20)` |
  | seen | `Tests 20 passed (20)` |
  | takes | `Tests 143 passed (143)` |
  | whatsapp | `Tests 82 passed (82)` |
  | whatsapp/test-offline, with a database | `Tests 29 passed (29)` |

- Contracts: `Tests 357 passed (357)`
- Notify: `Tests 278 passed (278)`; database: `Tests 116 passed (116)`; SQL: `total 27 checks, 0 failed`
- WhatsApp service: `Tests 870 passed (870)`
- Web: `Test Files 162 passed (162)`, `Tests 2509 passed (2509)`
- Web first screens: `63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB`
- Phone: `Tests 2 failed | 2114 passed | 2 skipped (2118)`; phone against the API: `Tests 5 passed (5)`
- Staging files: 167 ok, 0 FAIL
- Type check: API, web, phone, contracts, notify, WhatsApp and `tests` pass. Lint: API, web, phone, contracts, notify and WhatsApp pass.

### The changed parts, on the merge with `ce15cfbc1`

- API guard, unit and database: `Tests 86 passed (86)`
- Web: made-up venue, "I decide" (both files with the conflict), night, bill split, called-off and plan views: `Tests 506 passed (506)`
- Phone: Ask booking row, place page, booking sheet: `Tests 57 passed | 2 skipped (59)`
- API modules: advisory `39 passed (39)`, ask `124 passed (124)`, consents `31 passed (31)`, editorial `6 passed (6)`, seen `20 passed (20)`
- Staging files: 167 ok, 0 FAIL
- Type check: API, web, phone and contracts pass.

**Not finished on this newer merge when the report was sent:** the full API, web and phone suites, the first-screen check, the takes, freshness and whatsapp modules, contracts, notify, the WhatsApp service, and lint. The report was sent early at the sprint keeper's request. The run goes on, and its counts will be added here. The newer `main` changes how plans, guest pages and closed places work, so run the full API and web suites once on the final merge.

### What failed, and why it is not this branch

| Test | What was seen |
|---|---|
| API `plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off" | Fails the same on `f58ce8595` without this branch |
| Phone `ui/__tests__/screens.test.tsx`, "Ask (answer)" snapshot (a "Book" button is not in the saved picture) | Fails the same on `f58ce8595` without this branch |
| API `guest-pitch-ask.test.ts`, 2 tests | Chance. The first forbids "123" in a text that holds a random plan id, and this id had it. The second fails because the first stopped early. The file passes when run again: `Tests 21 passed (21)` |
| Phone `night/__tests__/screens.test.tsx`, "a 90 minute trip says Leave now" | Failed once while another phone run was going. Passed three times out of three alone: `Tests 98 passed (98)` |

Not run: a deploy to the real server, the images built from the repository's own Dockerfiles (the containers here held the same build, made outside Docker), a real phone, Safari, and the full browser tests.

Verdict: clean. No blockers or majors. Ready to land after the two-line merge fix and one full API and web run on the final merge. The three minors can be one small later row.
