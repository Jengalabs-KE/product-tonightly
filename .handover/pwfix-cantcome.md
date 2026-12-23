# pwfix-cantcome

Status: finished

Ran as: sonnet, effort medium (as the brief set).

Branch: `claude/pwfix-cantcome-n2vycd` (the branch this session was assigned). Its name does not follow the
`cloud/tonightly-<task>` rule in the repository; rename it when it is landed.

Base: `origin/oracle/stack-1224a` (9f6e3dfc7). `origin/main` was already inside it, so there was nothing to merge.

## What changed (walk fault M4, catalogue D7)

- Web plan page: "I'm in / Maybe / Can't make it", "Leave this plan" and "Call the plan off" now stay while a
  table is asked for or booked (also on "locked", which had them already). They go once the night has happened.
- Web, calling off a saved table: the page shows the words for the venue. Plansy sends nothing.
- Web: an organiser who is alone on a decided plan is not offered "Leave this plan". "Call the plan off" is there
  and gives the venue's words, which leaving would not.
- Web leave sheet: new words for a decided plan (it no longer talks about pitches and votes).
- Phone: "Call the plan off" now stays on a decided plan until the night has happened, and shows the venue's words
  with a button to share them. "Can't make it" was already on every phone screen.
- Counts, table: leaving a decided plan, or being taken off it, now offers the organiser the smaller table, as
  "Can't make it" already did (API: `plans/fork.ts`, `routes.ts`, `night.ts`). This includes "Leave the first
  plan?" and a new organiser after the old one left.
- Counts, booking page (web and phone): the organiser is told "N people are coming now, and the table is for M.
  Tell them." when the two differ.
- Counts, bill: no change needed. A new split already leaves out people who said they can't come.
- No database change.

## Tests that failed first

- `apps/api/test/integration/pwfix-leave-table.test.ts`: 2 failed, 1 passed before the fix.
- `apps/web/src/consumer/plan/_tests/booked-way-out.test.tsx`: 6 failed, 2 passed before the fix.
- phone `screens.test.tsx`, "a table asked for or booked (D7)": 4 failed before the fix.

## Tests run (not the full suite)

API, against a local database (the new file, the group-message file and the plan contract files beside it):

    Test Files  7 passed (7)
          Tests  95 passed (95)

Web, `src/consumer/plan/`:

    Test Files  24 passed (24)
          Tests  685 passed (685)

Phone, `src/features/plan/` and `src/features/night/`:

    Test Files  21 passed (21)
          Tests  389 passed | 2 skipped (391)

Type checks: API, web and phone, no errors. Lint: the changed folders, no errors.

Three web page snapshots were updated on purpose: the two booked plan pages (the buttons are back) and the
"asked" booking page (the count line; its made-up table is for 1 while 2 are coming).

Web first-screen check: **not green, and was not green before this change.**

    OVER /me: 300.1 KB of 300.0 KB
    First screens: 63 measured, 1 over 300.0 KB; biggest /me at 300.1 KB.

The same two lines come out with this work set aside. Every other page is within the limit. `/me` was left as it is.

## Done when

- A friend can say they can't come once a table is asked for or booked (web and phone): done.
- A friend can leave: done on web. The phone app has never had "Leave this plan", at any stage; none was added.
- The organiser can call it off (web and phone): done.
- The counts for table and bill follow: done, as above.
- Each fix has a test that failed first: done.
- Tests of changed files and neighbours, type checks: done. First-screen check: run, one page over (see above).

## Known limits

- The venue's words show after calling off, while that page stays open. After a reload they are gone.
- A booking made by the booking assistant or the desk still cannot be called off from this button; the server
  says to use the booking screen. Unchanged.
- A bill split that was already shared keeps its parts when someone then drops out. Unchanged.
- Looked at in tests only, not walked in a real browser or on a phone.

## Left

- `/me` first screen, 0.1 KB over.
- The other faults in the walk report (M1 to M3, M5 and the minor ones) are not part of this task.
