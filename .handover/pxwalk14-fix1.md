# pxwalk14-fix1: repair of round 1, the staff console and its sign-in page

Status: finished

Branch: the one assigned to this session. Its name does not follow the repository's branch-name rule; it was used as assigned.
Base: pxwalk14 at 2c7ea4757, which already holds origin/main d9959bbac. Source: `.review/pxwalk14-r1.md`, copied in.
Model: the one the brief set (not named, as the repository is public). Effort: medium.

## What changed

| Finding | Now |
|---|---|
| Major 1 | Mended. Both sign-in steps share one state, so the newest answer shows. After a wrong code, "Send again" and "Use another email" work, and the right code of the new email signs in. The buttons are shut while an answer is on its way. |
| Major 2 | Mended. The page is no longer refreshed under the second person, so the message stays until they go on. |
| Minor 1 | Mended by the fix named, for places and events. When 20 version rows came back, the oldest edit is left out. If one edit fills all 20, it reads "Updated". |
| Minor 4 | Mended. The queue's editor has lists for category, status, how to book and kind of change. An event is not offered "Everyday", which it may not have. |
| Minor 5 | Mended. A place's kind, special days, other lists, and "now:" on Categories are in words. |
| Minor 6 | Mended by the fix named, in all name searches of the console. |
| Minor 7 | Mended by the fix named. |
| Minor 8 | Mended by a line under the buttons. The refusal itself is still not shown. |
| Minor 9 | Mended. "Someone else" is said only when another member of staff did sort the place; otherwise the place "is no longer waiting". |
| Minors 2, 3 | Rows added to `docs/OPEN-ITEMS.md`. |

What staff can not do today with special days: they can see them, but not add, change or take one out.

Who may sign in, how often a code may be asked for or tried, and what a refusal says are not changed. No page says whether an account exists; a test holds that both cases read the same. No database step and no API file.

The table in `.handover/pxwalk14.md` says what is so now for N1 and N27.

## Words changed, for the owner

- Sign-in, new: "You can ask for a new code a minute after the last one."
- Categories, new: "This place is no longer waiting. Reload the page to see the list as it is now."
- Categories: "now: Stays" in place of the code; the same for the other ten.
- Place page, new: "These are the first 10. Type more of the name."; "special days"; special days as "2027-01-01 closed (note)"; a kind such as "cocktail bar" without the underscore.
- Queue editor: the words of the lists, the same as on the place page. "—" stands for no value.

## Tests run (local stack, made-up data)

At the end, one after the other, nothing beside them:

```
Console, unit and database   Test Files  45 passed (45)   Tests  655 passed (655)   (before: 43 and 635)
Venue claims                 Test Files  2 passed (2)     Tests  58 passed (58)
Collections                  Test Files  7 passed (7)     Tests  100 passed (100)
Browser: phone and slow line, newest answer   7 passed (45.6s)
Types, lint (console)        exit 0, exit 0
```

One red run: the collections tests first gave 6 failed, 94 passed, because two workspace packages were not built on this machine. After building them, with nothing else changed, the 100 above passed.

New tests on the old code (`app` and `src` of 2c7ea4757):

```
Sign-in, who sorted, editor lists (walk14-fix1, walk14-fix1-more)   Tests  9 failed (9)
The other files with new cases (5 files, first form of walk14-fix1)  Tests  14 failed | 85 passed (99)
Search in the database       Tests  1 failed | 16 passed (17)
Browser, newest answer       2 failed
```

Every new test is red there. In that second line two sign-in tests passed on the old code; they were then folded into tests that fail there, which gives the first line.

Older tests changed, none weaker:
- `walk15-reads`: the exact search text now has `%` for each run of spaces, as minor 6 asks.
- `walk14-pages`, `walk14-checks`: their stand-ins follow the new names; what they expect is the same.

The browser tests ran on the development server with the local stand-in, with the machine's own browser named in a config that is not committed. Not run: the other browser specs, a production build, the API tests.

## Done when

- 1, the newest answer shows, with tests from a wrong code: yes, by unit test and in a browser.
- 2, the second person can read it, with a test in a page that is refreshed: yes, in a browser, two people, two seconds later still there.
- 3, minors 1, 4 to 9 mended; 2 and 3 have rows: yes.
- 4, the table is brought up to date: yes.
- Counts here, pushed: yes.
- No test runs any more: yes. The console, the database stack and the container service started here are stopped.

## Known limits

- Two saves in the same instant can still both land (the row for N27 stays).
- With spaces standing for any signs, a search for two words also finds names with other words between them.
- A listing with exactly 20 version rows loses its oldest line, though it was whole.
- The wait of a minute is what the check named; the real wait is set in the sign-in service and was not looked at. The local set-up waits a second.
- The local sign-in email holds a link and no code. Whether the live email shows the code the page asks for was not looked at.
- In "Correct fields", the kind of place is free text, and its hint still shows the stored word.

## What is left

The two new rows (special days), and the rows pxwalk14 left.
