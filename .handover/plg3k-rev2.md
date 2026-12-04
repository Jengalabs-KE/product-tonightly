# Hand-over: plg3k rev2 (review round 2)

Status: finished
Model: Opus (claude-opus-5-5), effort: high
Branch: claude/plg3k-rev2-a1-msl2of (base 54417f2 on oracle/plg3k)

## What I did
- Reviewed the fix diff `250383ac..54417f2` against round 1's two majors. Report: `.review/plg3k-r2.md`.
- Round 1 major 1 (removed place still listed and votable): fixed on every HTTP list, totals and vote route.
- Round 1 major 2 (Keep on a guest-only Can't put no line): fixed; the engine change alters nothing else.
- New major: removals are ordered by the first Can't of any kind, guest flags included, so a later member Can't
  or Remove on a guest-flagged place puts back a place already removed. The fix's own floor test is that case and
  fails against the engine (reproduced here with `applyStep1`).
- Minors: realtime totals and openVotes still carry removed places; own-vote counts include them; removed places
  come back at the lock. Lows: the helper loads the whole loop per call; one spacing typo in the test.

## Result
Findings 6: blockers 0, majors 1, minors 3, lows 2. Tests: fail. Verdict: fix needed.

## Tests run
- huddle-engine `test/v2/open.test.ts`: 25 passed.
- contracts `test/cant.test.ts`: 8 passed.
- api `test/contract/plans-cant.test.ts`: not run. It needs the Supabase Docker stack; no Docker daemon here.
  Read against the code: the floor case fails (finding 1).

## Next
A fix round for finding 1 (and the minors if cheap), then review round 3.

## Founder said

(nothing)
