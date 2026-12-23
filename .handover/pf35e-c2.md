# pf35e-c2: round 2 check of the first PF35E fix

Status: finished

Kind: review, report only. Ran as: Opus, high effort, as the brief asked. No helpers were started.
Report: `.review/pf35e-c2.md`.

## Result

- Blockers 0, majors 0, minors 8. Tests: pass. Ready to land.
- The major is closed on every web page and in the shared message.
- Three notifications still tell friends to pitch on a Simply decide plan. That is the one to do next (finding 1).
- `main` merged locally: `11a3e8cd56ae112c7ede3b66183d34f8dbf7ed05`. Fix branch: `c41576c5b`. The merge was not pushed.

## What changed

Two files: the report and this hand-over. No code.

## Tests run

```
Web, run 1:   Test Files  1 failed | 146 passed (147)    Tests  1 failed | 2268 passed (2269)
Web, run 2:   Test Files  147 passed (147)               Tests  2269 passed (2269)
Guest browser tests:   64 passed (43.5s)
First screens: 63 measured, 0 over 300.0 KB; plan page 295.5 KB of 300.0 KB. Budget kept.
```

Type check, lint and production build: exit 0. The one failure in run 1 is the unsteady `pf27fix.test.tsx`; it also failed once in eight runs on `main` alone.

## Done when

- **Is the major closed everywhere:** answered. Yes on the web; three notifications remain, rated minor with the reason.
- **Did the fix break anything:** answered. Nothing found.
- **All the web tests:** run twice.
- **Type check:** clean.
- **Production build:** passed.
- **First-screen check, plan page under 300 KB:** 295.5 KB.
- **Sha of main:** given above.
- **Report with counts and "Tests: pass/fail" at the top:** done.

## Known limits

- The API tests, the journey folder and the signed-in browser tests were not run. They need the local database, which is not running here.
- When the three notifications are sent was read in the code, not run.
- Turborepo cannot start `pnpm` on this machine ("Exec format error"), so I built the shared packages with `pnpm` directly.
- The assigned branch name breaks the repository's branch naming rule. I pushed only there, as told. My first commit's hand-over text also names that branch; the text is gone from this version.

## What is left

- Land the fix.
- Next task: the three notifications, and "Suggest to plan" (findings 1 and 2).
- For Nilay: should the voting time and join approval move under "More options" (finding 7)?
- A small task for the unsteady sign-in test.
