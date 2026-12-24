# pwfix-takeundo

Status: finished

Model and effort: as the week plan set them (effort medium).

## What changed
Major C from `.review/pwalk11-r1.md`: after Undo or Delete, the person can post a Take for that place or event again.

- `apps/api/src/modules/takes/takes.ts`, createTake: the 30-day check skips Takes the author deleted. It still counts a deleted Take that was hidden (or removed) when deleted, so delete-and-post cannot get round a hide. That case has its own message: "Your last Take here was hidden before you deleted it. You can post a new one from <date>."
- Same file, fake-review checks: the author's own deleted tries no longer count as other Takes, so Undo then post again does not look like a burst.
- `apps/api/src/modules/takes/README.md`: rule updated.
- `apps/api/src/modules/takes/test/takes.test.ts`: two new tests. The old "Deleting does not reset the clock" lines were removed, because the task reverses that rule.

No database migration. No app change (the form already keeps the words after Undo).

## Tests run
Local database stack in the session, stopped afterwards.

Before the fix (`takes.test.ts`, filtered to the three 30-day tests):

    Tests  2 failed | 1 passed | 32 skipped (35)

After the fix:

    takes module (all files):  Test Files  11 passed (11)   Tests  145 passed (145)
    test/contract/fix1-read-links.test.ts (the other test that posts a Take):  Test Files  1 passed (1)   Tests  1 passed (1)
    apps/api type check (tsc --noEmit): no errors
    eslint src/modules/takes: no errors

Not run: the full suite (per the brief).

## Done when
- After Undo or Delete, the same person can post again: yes (new test).
- The 30-day rule does not count deleted Takes: yes, except one deleted while hidden or removed (next but one line).
- Still stops a second live Take: yes (new test).
- Delete-and-post does not get round a moderation hide: yes (new test, with an automatic hide).
- A test that failed first: yes, both new tests.
- Tests of the takes module and neighbours, type check: yes.

## Known limits
- A Take deleted while hidden stays counted for its 30 days even if a moderator later dismisses the report (a deleted Take is never put back).
- The daily limit of 5 still counts deleted Takes.
- The night card's "did you go" question (`didyougo.ts`) still treats a deleted Take as written for that plan, so it does not ask again after Undo. Not changed.
- Not walked in the app.

## What is left
Nothing for this task.
