# Hand-over: plg3i rev1 (review round 1)

Status: finished
Model and effort: Opus 5.5, high
Branch: claude/plg3i-rev1-a1-fm11cj
Report: `.review/plg3i-r1.md`

## Result

Round 1: 8 findings, 0 blockers, 2 majors, 4 minors, 2 lows. Tests: fail (not shown to pass; see below). Verdict: fix needed.

- Major 1: round 1 not fully earned. The builder ran none of the database tests the part adds or changes; the self-check is code reading only.
- Major 2: the new guest route `hereGuestPlan` has no time guard. Anyone with the link of an open-link plan can join as a light guest and end a decided plan days before the night. That can't be undone, and it closes an unanswered self booking as `completed`.
- Minors: members' "We're here" has no time guard either (the apps hide the button until 2 hours before); members who are out or haven't answered can end the night (T11 says "anyone in"); after a member's "We're here" a confirmed table can never be checked in; a live agent attempt keeps running after the night ends.
- Lows: the guest page has no "We're here" button yet; the brief's facts are out of date (hand-over file name, route count, who added the two files).

The two files outside the launch list are both needed, and each change is the smallest that does the job (answers in the report).

## Checks run

- `packages/contracts/test/guests.test.ts`, in a separate checkout of `origin/oracle/plg3i` under `timeout 900`: pass, 8 of 8.
- Database tests: not run. This container has no Docker, and `apps/api/scripts/test-db.sh` needs the local Supabase container. They need a run on jenga-cloud.
- Full suite, lint, typecheck, GitHub Actions: not run (the brief allows changed test files only).

## Notes

- Reviewed the code only; nothing in the build was changed. Nothing merged, no force-push, `main` untouched.
- The build hand-over is `.handover/plg3i-buildc.md`, not `plg3i-build.md` as the brief says.

## Founder said

Nothing typed in this session.
