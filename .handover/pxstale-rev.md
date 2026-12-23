# PXSTALE review, round 1: hand-over

Status: finished
Model and effort: opus, high
Branch: `claude/pxstale-rev-dheh4v`
Reviewed: `claude/group-plan-version-deadline-oy1jb3` at `b81ff987`, merged locally with `origin/main` at `ce05c6e8` (merge not pushed)

## Result

Blockers 0, majors 1, minors 3. Tests: pass. Full report: `.review/pxstale-r1.md`.

The fault is fixed: all three ways are closed, no other version change leaves a deadline behind, and nothing locks twice. The major: when the lock would fall at or after the start, the plan now never decides. The phone's and the web's "In 1 hour" button leads there when the table is about an hour away.

## What changed

Only `.review/pxstale-r1.md` and this file. No code.

## Tests run

On the merged code, real database, 139 migrations, five parts:

- `Test Files  11 passed (11)`, `Tests  170 passed (170)`
- `Test Files  9 passed (9)`, `Tests  166 passed (166)`
- `Test Files  14 passed (14)`, `Tests  111 passed | 10 expected fail (121)`
- `Test Files  10 passed (10)`, `Tests  167 passed (167)`
- `Test Files  15 passed (15)`, `Tests  208 passed (208)`

New test file on main's code: `Tests  6 failed (6)`. API typecheck: clean. Lint of the changed folders: clean.

## Done when

- Three ways closed: checked, yes.
- Any other version change that leaves a timer behind: checked, none for the deadline.
- No plan locked after its start: yes for timers and votes, except a plan whose times were moved earlier through the API (finding 2).
- No plan announced after its start: not fully. A held or late message can still go out after the start. This is on main already.
- No double lock: checked, none.
- Diff tests with the database, and type checks: done.
- Report with counts and "Tests:" at the top: done.

## Known limits

- The other API test files and the web and phone tests were not run.
- Time passing was simulated by moving a plan's times back, not by waiting.
- The fix for finding 1 was tried in a scratch copy only and is not pushed. It does not cover a table less than 20 minutes away.
- The branch name was given to this session. It names the vendor, which CLAUDE.md says to avoid.

## Left

- Nilay: may a plan lock when voting closes if there is no time for the organiser's 15 minutes to confirm?
- Then fix finding 1 and do a short check.
