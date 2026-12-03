Check: g6play targeted, after fixf (head 95e2834)
Reviewer: opus, high
Result: clean

Scope: the fixf brief, `.handover/g6play-fixf.md`, the part's own commits (`git log --first-parent origin/oracle/g6play..HEAD`: de2e380, merge 7256e59, 95e2834) and `.review/g6play-r3.md`, the newest review. There was no earlier check file, so this is c1.

The part changed only `.handover/g6play-fixf.md` (`git diff --stat 7256e59..HEAD`: 1 file). The merge of origin/main changed none of the 4 prototype files, photos.js or `tests/unit/drop-photo.test.ts` (`git diff --stat origin/oracle/g6play..HEAD -- <those files>`: empty). So the screens are the same as the ones round 3 shot and scored. The `apps/mobile/.../takes` lines in `git diff origin/main..HEAD` come from main moving on after the merge (be34fb6, pltakfx). They are not from this part.

| Finding | Severity | Fixed / still open / new | Evidence (file:line or test output) |
| --- | --- | --- | --- |
| r3 #1: tests gate not earned. Lint, typecheck and test not run or pasted for `@tonightly/tests`; wrong "vitest not installed" line; not every shot looked at | major | Fixed (the gate part). The shot part is still open, but it is now only a minor (see the next row) | `.handover/g6play-fixf.md:5-10` pastes lint, typecheck and test, and `:11` corrects the vitest line (`tests/package.json:10` `"test": "vitest run"`, root `package.json:34` vitest). I re-ran them on this Mac. `pnpm --filter @tonightly/tests run lint`: exit 0. `run typecheck`: exit 0. `run test`: exit 0, "Test Files 11 passed (11) / Tests 201 passed \| 4 expected fail \| 48 todo (253)". These match the hand-over. |
| Shots not looked at by the fixer (left from r3 #1) | minor | Still open, and the hand-over says so | `.handover/g6play-fixf.md:16` says "I did NOT look at all 16 screenshots". No prototype file changed since round 3, which rendered and looked at all 54 shots (diff above is empty). So nothing on screen can have regressed. It is a process gap only. |
| r2 major 1: drop hero and ambient show other events' photos | major | Fixed, and it stays fixed | `design/prototype-v2/screens-game.js:136` and `:141` both use `jazz`. `npx vitest run unit/drop-photo.test.ts`: 1 passed. |
| r1 majors 1-5 (crew board, stamp, challenges, feed counts) | major | Fixed, and they stay fixed | Round 3's table marks them fixed. The prototype files are unchanged since then (diff above). |
| Lint exit code hidden by a pipe in the fixer's run | minor | New, now settled | `.handover/g6play-fixf.md:6`. My run gives exit 0 with no output. |

Minors carried open, unchanged and not counted again: r3 #2 (the `jazz` stand-in shows a "LOUNGE" sign under the drop title; the orchestrator must swap it in photos.js), r3 #3 (`tests/unit/drop-photo.test.ts` reads the source text in a fixed slice; the fixf brief now lists `tests/**`), and the r2 minors and lows listed in r3.

Tests not run here: the `pnpm turbo ... --filter='...[origin/main]'` run and database tests. This part changed no code, so only the `@tonightly/tests` package scripts above apply. No Docker or database was needed.

Verdict: no blocker or major left open, and none new.
