# Hand-over: plwplan, review round 2

Status: finished
Model and effort: Opus 5.5, effort high

What I did: I reviewed the fix diff `e8a8a02c..origin/oracle/plwplan` (part `fix1`) against round 1 finding 1, and wrote `.review/plwplan-r2.md`.

Result: Round 2, 0 findings, 0 blockers, 0 majors. Tests: pass. Verdict: clean.

- Round 1 major (finding 1, the "Pitch a spot" sheet had no gutter): fixed, at `apps/web/src/consumer/plan/plan.css:207`. It is checked by reading the cascade, by the two committed 390 PNGs, and by my own 1440 drawing.
- New test: fails without the fix ("1 failed | 52 passed (53)") and passes with it.
- Other sheet ("Call the plan off?"): not in a card, and it keeps its 16px gutter.
- Merge with `main` 85061070: `git merge-tree` is clean, and no file is changed on both sides. `main`'s new kit CSS uses only `.gf-`, `.bz-` and `.xc-` classes. The "/" Tilly shortcut skips form fields. No clash with the plan pages. I did not merge.
- Round 1 open items 2, 11 and 12 are still there, and this fix does not make them worse. They are not reported again.

Tests run:
- `timeout 900 pnpm --filter @tonightly/web exec vitest run -c src/consumer/plan/vitest.config.ts`: pass, "Test Files 5 passed (5)", "Tests 281 passed (281)". First I ran `pnpm install --config.strict-dep-builds=false` and built `@tonightly/ui-web` and `@tonightly/payments`, because their `dist` was missing.
- `kit-only.test.ts` with the fix taken out of my working copy: failed as expected, then the file was restored. Nothing committed.
- `shots-plwplan.mjs --all` into a scratch folder: 72 drawings, not committed.
- Not run: the full suite, e2e, lint, typecheck, CI.

Files changed: `.review/plwplan-r2.md`, `.handover/plwplan-rev2.md`.

## Founder said

(nothing)
