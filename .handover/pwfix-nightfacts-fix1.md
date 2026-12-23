# pwfix-nightfacts-fix1

Status: finished, with one API test failing that also fails with `main`'s source (see below).

Ran as: the model and effort on the brief's model line. No helpers.
Branch: `claude/nightfacts-guest-closed-status-e9cw7x` (the assigned one).
Holds: `origin/claude/pwfix-nightfacts-9i0k1g` and `origin/main` at `d08d1609e`. No conflicts.
The check: `.review/pwfix-chk-b.md` on `origin/claude/pwfix-chk-b-review-kctglg`.

## What changed

- **Major: the guest's page now says the place is closed.** The guest card sends the winner's `placeStatus`. The page shows "This place is closed for good" (or "closed for now", "not open yet") and "Check with Asha before you go." in place of "It's on". After the night the warning goes away.
- **Minor 1: the picture under a shared link shows the booked time.** The link preview reads the same time as the page.
- **Minor 2: an "I decide" member can answer before a late table.** Answers, votes and seats now use the table's end time, as guests' answers already did.
- **Minor 3: a closed or called-off headline is no longer green.** It uses the warning colour on the web.

## Tests run

Only the changed files and their neighbours. The full suite was not run.

Each new test was run with the source change taken out first:
- API (closed place, told time): `Tests  4 failed | 21 passed (25)`. One of the four, "I decide", failed there only because its test row was badly made. It was rewritten and run again on the old source: `Tests  1 failed | 6 skipped (7)`, `This plan is over. Answers are closed.`
- Web, guest page: `Tests  4 failed | 4 passed (8)`
- Web, headline colour: `Tests  1 failed | 6 passed (7)`

On the new code:
- API (`test/guests`, contract `plans*`, `votes*`, `vote-totals*`, `guest-*`, `bookings-told*`, `night-*`, `auth/security-t9`): `Test Files  1 failed | 43 passed (44)`, `Tests  1 failed | 730 passed (731)`
- Web (`src/consumer/plan`, `app/(guest)`): `Test Files  61 passed (61)`, `Tests  1085 passed (1085)`
- Contracts, all: `Test Files  27 passed (27)`, `Tests  362 passed (362)`
- The guest page test again after a type fix in it: `Tests  8 passed (8)`

The one failure: `plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off" (`This Plan is decided or closed. Votes and changes are off.`). It failed twice with this work and once with `apps/api/src` and the guest contract set back to `main` (`d08d1609e`): `Tests  1 failed | 32 passed (33)` each time. The cause was not looked into.

Type checks: clean in contracts, API, web and phone.
Lint: clean on the changed API files, `apps/web/app/(guest)`, `apps/web/src/consumer/plan` and the changed contract file.
Web first-screen check: **passes**. `First screens: 63 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 297.2 KB.`

## Done when

- `origin/main` merged: yes.
- The major fixed: yes.
- Minors fixed if small: all three.
- A test that failed first: yes, for the major and each minor. The vote and seat routes in minor 2 share the helper but have no test of their own.
- Tests of changed files and neighbours: run; one fails, as above.
- Type checks: clean.
- Web first-screen check: passes.
- This hand-over: written.

## Known limits

- Checked by tests only. Nobody has clicked through it in a browser or on a phone.
- On an "I decide" plan the guest sees a different page. It already has its own "closed at that time" line and was not changed.
- The check's own minors for the other fix (`pwfix-cantcome`) are not part of this task.

## What is left

- Look at the failing late-close test.
- The branch name breaks the repository's naming rule (decision 146). Rename it when it lands.
- The merge commit kept git's default subject, which holds both branch names and so breaks the rule on naming in commits (decision 146). It was already pushed, and history is not rewritten here. Reword it when landing, if that is allowed.
- `STATUS.md` was not touched, to avoid clashes with the sessions running beside this one.
