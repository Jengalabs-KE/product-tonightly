# pdes90 rev1 hand-over

Status: finished
Model: opus, effort: high
Base: oracle/pdes90 at c36cae43
Report: `.review/pdes90-r1.md`

## Result

Round 1 of the review of the test database fix (`apps/api/scripts/test-db.sh`).
Findings: 5. Blockers 0, majors 1, minors 3, lows 1. Verdict: fix needed.

- The fix does what the goal says and nothing more. Its filter drops realtime policies and their comments
  and keeps everything else; I checked this over a made-up pg_dump 17 dump.
- Major 1: the builder ran neither lint nor typecheck, and the full API run was red (the brief makes a
  missing lint run a major). I ran both here and they pass. What is left: shellcheck, and logging the 3
  `linkouts.test.ts` failures (they fail on main too) as their own item.
- Minors: no checked-in test for the filter; every realtime policy is dropped, not only ours; other
  object types in auth or storage could break the copy the same way, and the script does not warn about it.

## What ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done.
- `pnpm --filter "@tonightly/api^..." build`: done.
- `pnpm --filter @tonightly/api typecheck`: pass.
- `pnpm --filter @tonightly/api lint`: pass.
- `bash -n apps/api/scripts/test-db.sh`: pass.
- Filter over a made-up dump (scratch only, not committed): pass.
- Not run: database build, API suite, web `e2e:db` (no Docker daemon in this session); shellcheck (not
  installed).

## Notes for the orchestrator

- The brief's spec link has no `## pdes90` section (`FIX-SPEC-2026-12-04.md` covers pdes01 to pdes12).
  I reviewed to the goal line and the fix1 hand-over.
- No after screenshots in `.shots/` for pdes90; none are needed for a script change.

## Founder said

(nothing)
