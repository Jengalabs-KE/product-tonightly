# Hand-over: pui13 rev2 (review round 2)

Status: finished
Model and effort: opus, high
Branch: claude/pui13-rev2-a1-bs44qx, started from oracle/pui13 at 5d3a429. I did not write this code or review round 1.

## What I did

I reviewed the fix diff `git diff 6c01460f origin/oracle/pui13 -- apps` against the fix brief's "Done when" and re-ran the round 1 attacks. The report is `.review/pui13-r2.md`.

## Result

- Round 2: 4 findings, 0 blockers, 0 majors (2 minor, 2 low). Tests: pass. Verdict: minors only.
- Round 1 majors 1 to 4 are all fixed. Each has the evidence in the report. Five of the new tests fail on the old source and pass on the fix.
- Minors:
  1. After someone turns personalisation off in Settings and comes back, Today shows the personal reasons for one more consent read (longer if that read hangs).
  2. If the app goes to the background and the phone's system then closes it within the 5-second Undo time, a Why-sheet "Not for me" is lost and the pick comes back.
- Lows:
  3. With no port, consent reads still run on every focus.
  4. Two comments in `port.ts` still say the fixture is always used.
- Note for Nilay: EAS preview builds are release builds, so testers on them see no picks shelf until pex35 lands, unless `EXPO_PUBLIC_PICKS_FIXTURE=1` is set for that build environment.

## Tests (in apps/mobile)

- `vitest run src/features/tonight`: 67 passed.
- `pnpm typecheck`: pass.
- `eslint src/features/tonight`: pass.
- Old-source check of the new tests: 5 failed, 3 passed, as expected.
- Not run: the shots script (needs a browser), device runs, and suites outside the brief. No GitHub Actions were run.

## Files

- `.review/pui13-r2.md` (new)
- `.handover/pui13-rev2.md` (this file)

## Founder said

Nothing.
