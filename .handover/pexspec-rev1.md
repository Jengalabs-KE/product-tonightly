# Hand-over: pexspec rev1 (review round 1)

Status: finished
Model and effort: opus, high (fresh review session; did not write the code)

## What I did
- Reviewed `git diff 0d35a481...62644ef0` (`oracle/pexspec` against main) to the goal: bars and clubs kind, about 71 rows with about 40 at night, open map points, free only where the page says so (Nilay, 4 Dec).
- Report: `.review/pexspec-r1.md`. 13 findings: 0 blockers, 3 majors, 7 minors, 3 lows. Verdict: fix needed.
- Majors: (1) round 1 not earned: no definition of done per edge case and no pasted check output; (2) bars and clubs already live in `places` (built categories), and the spec does not say whether the place row still shows, so either duplicate cards or `kinds: [place]` loses every bar; (3) the Tonight order "events, then places, then things to do" now puts every restaurant ahead of every bar.

## What ran
- `git fetch origin main oracle/pexspec`; worked from `62644ef` (the tip of `oracle/pexspec`).
- `git diff --stat`, greps of the spec and `plan/`, and a read of the built category seed.
- No tests: the diff has no test file and no workspace package, so there is nothing to typecheck and the lean turbo filter selects nothing. `pnpm install` was not run, as nothing needed it.

## Files changed
- `.review/pexspec-r1.md` (new)
- `.handover/pexspec-rev1.md` (new)

## Next
- Fix round on Opus for the 3 majors and the minors, then review round 2.

## Founder said

Nothing.
