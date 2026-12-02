Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed both majors from .review/p9huddle-r1.md (findings 1 and 2), each with tests that fail before the fix and pass after.
Also changed finding 8's `in_overridden` ground (it sits on lines I had to change for finding 1): it now uses each person's latest vote, with the pick as an In until they vote on that place.
Files changed: packages/huddle-engine/src/v2/decide.ts, plan.ts, repick.ts, types.ts; packages/huddle-engine/test/v2/open.test.ts; .handover/p9huddle-fix1.md

| Finding | What I changed | Test |
|---|---|---|
| 1 major | New `votesWithPicks` in decide.ts. `decideOpen` (kind `vote`) and `everyoneVoted` count each person's latest pick as one In on that place until they vote on it. One In per person per place. `groundFor` in repick.ts reads picks the same way. | open.test.ts: 04 example B 3 / C 2; B picker votes In on C (B still 3); B picker votes Pass on B (B drops to 2); organiser's pick counts as their In |
| 2 major | `decideOpen` returns `nothing_passes`, no placeId, new why code `everyone_passed` ("Everyone passed on every place. Plansy will offer 2 new places, or the organiser can just pick.") when every place is guarded and none has an In. `lockStep` never locks on `nothing_passes`; it gives a `cutoff` prompt at the cutoff. | open.test.ts: everyone passes on everything gives no winner and lockStep action is not `lock` |
| 8 (minor, same lines) | `in_overridden` uses the latest vote per place plus the unvoted pick; a later Pass no longer counts. It still accepts an In on any place other than the winner, not only the leading place; this part is not fixed. | none added |

Tests run and result:
- pnpm --filter ./packages/huddle-engine typecheck: pass
- pnpm --filter ./packages/huddle-engine test: pass. `Test Files 14 passed (14)`, `Tests 174 passed (174)` (169 before, 5 new)
- pnpm lint (eslint .): pass, no output
- Before the fix (src stashed): 5 of the new tests fail.
- git diff --stat: only the files listed above and this hand-over.

Self-check against the brief:
- Each blocker and major has a fix and a test: there were no blockers; the 2 majors are in the table, with tests that failed before the fix (run with src stashed).
- No file outside the list changed: all changes are under packages/huddle-engine/ and .handover/.
- Hand-over says finished and is pushed.

Known limits:
- Minors 3 to 7, 9, 10, 12 are not fixed (the brief says majors only). Minor 8 is only part-fixed, as noted in the table.
- Finding 11 (api and mobile tests) is not run: it needs Docker on the server.
- `quickRepick` is unchanged; its picks are not carried in (kind `repick`).
- A vote on a place replaces the pick on it whatever the order in time.
What is left or risky: The minors above, for a later round. Run the api and mobile tests on the server before merge.

## Founder said
nothing
