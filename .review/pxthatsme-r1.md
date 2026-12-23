Round: 1
Findings: 2
Blockers: 0
Majors: 0
Minors: 2 (1 for the landing, 1 old and test only)
Tests: fail (9 old tests in one plans file; they fail the same on main without this branch, and depend on the time of day. Everything else passes.)

Checked: `claude/guest-votes-move-read-s9ylti` at `6a83e2b2a`, merged locally with `origin/main` at `6db548251`. The merge was not pushed. Both were still the newest at the end of this check.
Reviewer: a fresh session that did not write the code. Made-up data only.

**Ready to land.** A member who moved their guest answer to their account can open the plan on web and phone, while voting is open and after it is decided. Votes that were moved before the fix open too. On `main` today, every one of these plans shows "Something went wrong".

## The questions asked

| Question | Answer |
|---|---|
| Does the plan open on the web? | **Yes**, open and decided, by the plan link and by the plan code. |
| Does it open on the phone? | **Yes**: the plan, vote and result screens. |
| Votes already moved? | **Yes.** Four people moved their votes on main's server and could not open their plan. The merged server, on the same database, opened all four. |
| Is their vote still theirs? | **Yes.** The page marks it as their pick or their In and Pass, and it is counted once. |
| Do the new tests catch the fault? | **Yes.** On `main` without the fix, 4 of the 5 new API tests fail. |
| Which `main`, and what fails there? | `6db548251`. See "What fails on main". |

## The change

"My votes" may now say that a vote was made on the plan link's page. Sending a vote may not say so, and the server refuses it (tested). No migration and no change to stored votes: the fix is in the reading, which is why older moved votes work. The web and phone apps do not use this word, and their released builds do not check answers against the contract, so people need no app update. Only the API has to be deployed.

## Tried on the merge

- **Real browser, production build of the web app, real API and database.** Four plans: "Simply decide" and the open vote, each joined by link (phone size) and by code (desktop size). A guest voted, signed in, and said the place was theirs. On main's API: a server error and "Something went wrong", 4 of 4. On the merged API: opened with the vote marked, 4 of 4. After the organiser locked it: opened with "It's on" and the winner, 4 of 4.
- **The phone app's own screens against the real API**, with answers checked against the contract. Two plans, each open and decided. Merged: all open. Main: all show the error. This ran in the test renderer, not on a phone.
- **Every plan and account read, not only the vote.** 24 reads as the moved member, the organiser and another friend, on 7 kinds of plan (simple, drinks, open vote, one place, pick a time, pick both, "I decide"). Six of them were read while open, decided, booked and past; "I decide" was read while open and decided, by the moved member and the organiser only. By link and by code. The guest also gave limits, and suggested a place where the plan allows it. No server error anywhere.

## Findings

1. [minor, for the landing] `STATUS.md`. The merge with `main` conflicts here, at the top of the file. It is the only conflict. Fix: keep both sides.
2. [minor, old, test only] `apps/api/test/contract/plans-late-close.test.ts:279`. Nine tests fail when they run in the evening, Nairobi time. They passed for the builder earlier. They make a dinner 8 hours from now, then move the plan's times back to act as if time had passed. From about 18:00 that dinner is after 02:00 the next day, and moving it back across midnight changes when the vote closes in the middle of the test. Run at 18:10 on `main`: a dinner up to 7 hours 40 minutes away passes, 8 hours fails. The cause is read from the code and fits those runs. Fix: make the dinner at a set time of day, as its own small job.

The branch also mends two older WhatsApp tests, which pxwajoin's review had asked for. Both changes are right: each test now reads its own day and its own job, and still checks the same thing.

## What fails on main

`main` at `6db548251`, without this branch:

| Test | `main` | This branch merged |
|---|---|---|
| `plans-late-close.test.ts`, "no place could win when the vote closed" (9 tests) | Fails | Fails the same |
| WhatsApp `webhook.test.ts`, "stores each event once, sealed" | Fails in 1 of 2 runs | Passes, 2 of 2 |
| WhatsApp `order-and-crash.test.ts`, "keeps the delivery and cost rows" | Fails in 1 of 2 runs | Passes, 2 of 2 |
| The branch's new `guest-votes-read.test.ts` | 4 of 5 fail | Passes |

The nine also fail on `41ff0ef42`, the main this branch was built on, when run in the evening.

## Tests run

Local database stack, all 143 migrations. Every run had its own fresh copy of the database.

API plans, with votes, pitches, the plan flow and privacy, in two parts:
- `Test Files  15 passed (15)`, `Tests  231 passed (231)`
- `Test Files  1 failed | 18 passed (19)`, `Tests  9 failed | 293 passed (302)`. The nine are finding 2.
- `plans-late-close.test.ts` alone, merged: `Tests  9 failed | 24 passed (33)`. On `main`: `Tests  9 failed | 24 passed (33)`

API guests and auth:
- guests: `Test Files  10 passed (10)`, `Tests  152 passed (152)`
- auth: `Test Files  5 passed (5)`, `Tests  122 passed (122)`

API modules, each with its own settings:
- whatsapp, run 1: `Test Files  10 passed (10)`, `Tests  82 passed (82)`. On `main`: `Tests  1 failed | 81 passed (82)`
- whatsapp, run 2: `Test Files  10 passed (10)`, `Tests  82 passed (82)`. On `main`: `Tests  1 failed | 81 passed (82)`
- whatsapp offline, with the real SQL: `Test Files  4 passed (4)`, `Tests  29 passed (29)`
- ask: `Test Files  15 passed (15)`, `Tests  118 passed (118)`
- takes: `Test Files  11 passed (11)`, `Tests  143 passed (143)`
- seen: `Test Files  2 passed (2)`, `Tests  20 passed (20)`
- advisory: `Test Files  3 passed (3)`, `Tests  39 passed (39)`
- consents: `Test Files  1 passed (1)`, `Tests  31 passed (31)`
- editorial: `Test Files  1 passed (1)`, `Tests  6 passed (6)`
- freshness: `Test Files  2 passed (2)`, `Tests  20 passed (20)`

More plan tests, not asked for:
- other plan, limits, scenario, pitch and party tests: `Test Files  16 passed (16)`, `Tests  129 passed | 10 expected fail (139)`
- group flow, bill, messages, change alerts, the night and the album: `Test Files  11 passed (11)`, `Tests  122 passed (122)`

Contracts: `Test Files  26 passed (26)`, `Tests  357 passed (357)`.
Type checks: API, contracts, web and phone all clean. Lint of the files the branch changes: clean. Web production build: passes.

The branch's new test on `main`: `Tests  4 failed | 1 passed (5)`.

The browser walk, the phone screens and the reads above were throwaway checks. They are not in the repository.

## Not checked

- A real phone, or the live server and its data.
- The rest of the API suite, and the full web and phone test suites.
