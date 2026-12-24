# pwfix-chk-g: one check of two fixes, pwfix-squarephone and pwfix-takeundo

Round: 1

| | pwfix-squarephone | pwfix-takeundo |
| --- | --- | --- |
| Blockers | 0 | 0 |
| Majors | 0 | **1** |
| Minors | 1 | 1 |
| Closes its majors from `pwalk11-r1`? | A yes, B yes | C yes |
| Ready to land? | Yes, see "Merging" | After the major is fixed |

Tests: pass

Reviewed: squarephone at `158f9f16f` and takeundo at `ab1e03a52`, both merged locally with `oracle/stack-1224d` at `7debf0ce3`. The merge was not pushed. Report only: nothing was fixed.
Reviewer: a session that wrote neither fix. Made-up people and places only.

How it was checked: the code was read, the tests and type checks were run on the merged copy, and 12 extra tests were written and run (10 on a real database). The extra tests are not in the repository. The apps were not walked in a browser or on a phone.

## Are the majors closed?

| Major | What was seen | Closed |
| --- | --- | --- |
| A, the Custom amount boxes vanish | With a bill of 4,000 and 4,500 typed, the message shows, every box stays and keeps what was typed. Correcting the amount brings the figures back. Stack d already had this fix, from `pwfix-squareup`. | Yes |
| B, a leaver who owes becomes "Friend" | The others read the first name, also when the organiser removed the person. The phone's list, reminder and shared message use it, and so does the web page. No in-app reminder is queued. | Yes |
| C, no new Take after Undo | Undo or Delete, then Post, works for a place and for an event. A second live Take is still refused. | Yes |

The new tests are real. With stack d's code, both new Takes tests and the new square-up database test fail. With the fixes they pass.

## pwfix-squarephone

### Majors

None.

### Minor

1. `apps/mobile/src/features/night/screens/SquareUp.tsx`. **It fixes major A a second time, so it conflicts with stack d.** See "Merging".

### What was right

- A guest by the link still never sees members' names.
- Someone who leaves and then deletes their account has no name left on the bill. The total stays right.
- Someone who comes back is reminded in the app again.
- The bill still settles when the leaver's part is confirmed.
- When the person who paid leaves, the bill still reads as before: closed, with no name for them.
- The hand-over's limit about a reminder queued before the person left is harmless. The sender looks up the person's place in the plan again before it sends.

## pwfix-takeundo

**Does delete-and-post get round a moderation hide? No.**

- A Take hidden or removed by a moderator can't be deleted, and a new one is refused.
- A Take hidden automatically can be deleted, but it still counts, for a place and for an event.
- Two posts sent at the same moment give one Take.

### Major

1. `apps/api/src/modules/takes/takes.ts`, createTake, the 30-day check. **A Take that was reported, but not hidden yet, stops counting once its author deletes it.**
   - What happens: the author can post the same words again at once. The new Take has no report on it. The moderator who opens the report is told "The reported item is gone. Dismiss the report to close it." Nothing points to the new one.
   - Why major: most reports wait for a person, from 1 hour for a first look at harm to 7 days for a venue's dispute. The person who reported it must find the Take and report it again. Before this fix the same words could not come straight back. It is not a hide, so the brief's own line holds, but the result for the person who reported is the same.
   - Smallest fix, tried in the local copy and taken out again: in the same check, also count a deleted Take that has an open or "reviewing" report from a user or a venue. Three lines of SQL. The new Take is then refused, a plain Undo still works, and the Takes and moderation tests pass (`85 passed`).
   - It needs its own message, because "was hidden" would be untrue. "Our team is still checking your last Take here." matches what Delete already says. It also needs a test.
   - Leave out reports the system files, so that Undo keeps working on a Take the author marked as a safety report.

### Minor

1. `apps/api/src/modules/takes/takes.ts` and `README.md`. **"Its 30 days still run" is true for 14 days only.** The nightly clean-up erases deleted Takes 14 days after they were deleted (`private.retention_sweep`), and the count goes with them. The message gave 23 January; a new post was accepted on day 15. This was so before the fix. The risk is small, because new words go through the same automatic checks. Either keep held ones for 30 days or say 14 days in the message and the README.

### What was right

- Undo, then the same words again: no report is filed, the booking badge stays, and the place counts one Take.
- A Take whose phone number was edited out is live again, so it can be deleted and replaced.

### Known limits, not counted

- A Take held by mistake and then deleted still blocks a new one. The hand-over says so.
- Undone Takes still count towards the 5 a day. That is the written rule.

## Merging

- Takes merges cleanly.
- Square-up conflicts with stack d in `SquareUp.tsx` and `night/__tests__/screens.test.tsx`.
- For `SquareUp.tsx`, keep stack d's whole file. Do not only settle the marked conflicts: the merge also leaves `const rows` in the file twice, outside the marks, and that does not compile.
- For the test file, both new tests pass on stack d's screen. They test the same thing, so one is enough.
- The server part of square-up (major B) merges cleanly and is needed.

## Tests run, on the merged copy

| What | Result |
| --- | --- |
| Takes module, database | `Test Files 11 passed (11)`, `Tests 145 passed (145)` |
| Takes and shared-bill SQL tests, 5 files | 157 checks, 0 failed (52, 58, 9, 15, 23) |
| Square-up and neighbours, API with database, 6 files | `Tests 9 passed (9)`, `Tests 13 passed (13)`, `Tests 57 passed (57)` |
| Trust rules | `Test Files 5 passed (5)`, `Tests 69 passed (69)` |
| Phone, the night folder | `Test Files 9 passed (9)`, `Tests 225 passed (225)` |
| Web, night square-up and the guest's | `Test Files 2 passed (2)`, `Tests 50 passed (50)` |
| Extra tests by this check | 12 passed: 6 Takes, 4 square-up, 1 phone, 1 web |
| Type checks: `apps/api`, `apps/mobile`, `packages/contracts` | no errors |
| Lint: takes, square-up and the phone's night folder | no errors |

Not run: the full suite, as the brief asks, and the web app's type check, as no web file changed.
