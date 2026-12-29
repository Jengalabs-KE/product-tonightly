# pxsize-rev: hand-over

Status: finished

Task: check, round 1, of the room on the plan page of the website (`4afb7abb3`).

Model and effort I ran as: as the brief sets them (effort: high). The name is given in the session's chat, not in this public file.

Founder said: nothing was typed in this session beyond the brief.

## Result

`.review/pxsize-r1.md`. 0 blockers, 1 major, 3 minors. May it land: **no**, not before the major is mended.

The major: on some slow lines the terms question now comes after the page has stopped waiting for it, where `main` asks in time. The next opening asks. A wait of 4 seconds in place of 3 mends it (tried).

## What changed

Two files: the report and this hand-over. No code. Every try was made in side copies, which are gone.

## Tests run

```
apps/web/src/consumer        Test Files  74 passed (74)   Tests  1275 passed (1275)
packages/contracts           Test Files  30 passed (30)   Tests  378 passed (378)
files on the terms, with the tried fix   Test Files  20 passed (20)   Tests  338 passed (338)
new tests without their change           Tests  2 failed (2), as they should
size check before and after  67 measured, Budget kept, both times
```

Types of apps/web and lint of the plan folder: exit 0. Not run: the whole web suite, the API and the database tests (nothing there changed).

## Done when

| Line | Result |
|---|---|
| The report is pushed | yes, `.review/pxsize-r1.md` on this branch |
| No test runs any more | yes; the servers I started are stopped |

## Known limits

- The slow lines were made by the browser. No real phone.
- What our server guards (a block, a private plan, the no to Tilly) was read, not run: nothing there changed.

## What is left

- Finding 1, then a short second look at that one number. The two test cases of finding 2 can go with it.
- The branch name breaks the repository's naming rule (decision 146). It was assigned, and I pushed only there. Take the files over without the name.
