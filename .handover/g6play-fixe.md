Status: finished
Model and effort I ran as: sonnet (claude-sonnet-5-5), medium
What I did: Merged origin/main first (clean). The only major in .review/g6play-r3.md (#1) is about the hand-over, not the code. I ran the full lint, typecheck and test gate for `@tonightly/tests` through the heavy gate, looked at all 16 shots, and wrote this hand-over. No code changed.
Files changed: .handover/g6play-fixe.md (only)

Correction to fix 2's hand-over: vitest IS installed (root devDependency; the package's `test` script is `vitest run`). "vitest not installed in this repo yet" was wrong.

| Finding | Change | Test |
| --- | --- | --- |
| r3 #1 major: tests gate not earned (no lint, no typecheck, only one vitest file, only 2 of 16 shots looked at, wrong vitest line) | Ran lint, typecheck and test for `@tonightly/tests` with the heavy gate. Looked at all 16 shots, light and dark. Corrected the vitest line (above). | Output below |
| r3 #2, #3 (minors) | Not touched (#2 needs photos.js, outside the list; #3 is for the orchestrator to confirm tests/** is allowed, which this brief's file list does) | n/a |

Tests run and result (all via ~/Work/repos/Jengalabs-KE/agency-plan/orchestrator/bin/heavy -- pnpm --filter @tonightly/tests run <script>):
- lint: pass. Output ended `$ eslint .` with no findings, exit 0. (pnpm printed `ERR_PNPM_IGNORED_BUILDS esbuild` from its pre-run install step. It is a warning about build scripts, and eslint ran after it.)
- typecheck: pass. Output ended `$ tsc --noEmit` with no errors, exit 0.
- test: pass.
    RUN  v5.1.2 /home/ubuntu/Work/state/wt/g6play-fixe-a1/tests
     Test Files  11 passed (11)
          Tests  201 passed | 4 expected fail | 48 todo (253)
- python3 design/prototype-v2/shoot.py streak stamp-earned challenges crew-board drop reactions feed-live level (CHROME set to the Playwright chromium-1255 binary, since none is on PATH): ran to the end, wrote 16 shots (8 screens x light, dark). I looked at all 16. Every one renders, with no clipping, overlap or script error. The "LOUNGE" sign on the drop hero is the known r3 minor #2.
- bash design/prototype-v2/check-kit.sh --list: all eight rules 0 and "Clean." (rule 6, restyles a kit class: 0; rule 5, inline style: 0; rule 7, font under 12px: 0). r3 had the baseline of 148 hits before the group's work, so after = 0. I did not run it before, because I changed no code.
- chromium --headless=new --no-sandbox --virtual-time-budget=15000 --dump-dom index.html | grep -c 'class="fr ': 464 frames. The board renders with no script error. This is a different count from the 218 the r3 reviewer reported, probably because main has since gained screens from other groups.

Self-check against the brief:
- Each blocker and major has a fix and a test or quote: r3 has 0 blockers and 1 major. The major is a process gap and is closed by the pasted output above and the shot review.
- No file outside the list changed: `git diff --stat origin/main` shows only the merge of main plus this hand-over. This session touched only .handover/g6play-fixe.md (shots are not tracked in git status, nothing to commit there).
- Status: finished is written and committed (the orchestrator reads this folder, no push).
Known limits: Plain `pnpm turbo ... --filter='...[origin/main]'` was not run, because r3 found turbo cannot spawn tasks in this container. I ran the package scripts directly. The shots were taken at rest, not scrolled.
What is left or risky: Open minors from r2 and r3 (#2 photos.js "LOUNGE" hero via the orchestrator, `.gm-pod .a .av` etc.) are as listed in r3 "Carried open".

## Founder said
nothing
