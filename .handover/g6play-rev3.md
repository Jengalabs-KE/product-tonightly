# Hand-over: g6play rev3 (review round 3)

Status: finished
Model and effort I ran as: opus, high
Branch: claude/g6play-rev3-a1-7fevay (review only; no prototype file changed)

## Result

Verdict: **fix needed**. 3 findings: 0 blockers, 1 major, 2 minors. Tests: pass. Full report: `.review/g6play-r3.md`.

The round-2 major is fixed. The drop's hero and ambient both use the event's own `jazz` photo, and the new test fails before the fix and passes after. All round-1 majors still hold. Fix 2 broke nothing. Every screen scores 9.

The one major is the round gate (decision 144 (6)), not the screens. Fix 2 ran one test file and no lint or typecheck, pasted neither, and wrongly says vitest is not installed. It looked at 2 of the 16 shots. I ran the package's lint, typecheck and tests myself and all pass, so the fix is to the hand-over only: run them, paste the output, and look at every shot.

Minors: (2) the `jazz` stand-in's "LOUNGE" sign now sits under the hero title "Jazz on the Terrace"; swap the photo in photos.js through the orchestrator. (3) tests/unit/drop-photo.test.ts is outside the group's file list, and it checks the source text.

If g6play is a large build (cap 3), this is the last round. The major goes to ONE targeted check (`.review/g6play-c1.md`), and Nilay is told that round 3 still found a major.

## What I ran

- `pnpm install --frozen-lockfile` in a separate worktree of oracle/g6play. It stopped on ignored build scripts (esbuild, sharp), but the packages installed.
- `pnpm --filter @tonightly/tests run lint` (exit 0), `run typecheck` (exit 0) and `run test` (3 files, 24 of 24 passed).
- drop-photo.test.ts against the round-2 screens-game.js: 1 failed. Against the fix: passes.
- `pnpm turbo run lint typecheck test --filter='...[origin/main]'`: turbo could not spawn tasks here ("Exec format error (os error 8)"), so I ran the package scripts directly instead.
- Playwright: all 27 group ids, light and dark (54 shots), plus the scrolled end of all 8 main screens. 0 page errors and 0 console errors. I looked at every shot. One dark loading shot drew its tab icons late; a reshoot at 4 s showed them.
- index.html has 218 frames with no script error. motion.html has no script error.
- `check-kit.sh`: the group's files had 148 hits on main and have 0 on the branch.
- Every go, data-go and back target in screens-game.js is a screen.
- Shots stayed in the scratchpad. Nothing under shots/ was committed.

## Founder said

nothing
