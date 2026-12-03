Status: finished
Model and effort I ran as: fable, high
What I did: Reviewed the pex40 build commit (`git diff 608f8257 f31c33a5`, tip still f31c33a5) against the Explore spec and the plan row. Checked each claim of the build hand-over, ran both kits' tests, typecheck and lint, and measured real tap heights of the web parts in a headless browser.
Wrote the report `.review/pex40-r1.md`. Report only; nothing fixed. Changed only the two files this part may touch.
Verdict: fix needed (Round 1, Findings 15, Blockers 0, Majors 2). Major 1: the reason filter fails open, so personal reasons show on a shared screen unless the caller marks each one. Major 2: on the web the kind chips are 36 high to tap, not 44.
Tests run and result (in `../pex40-under-review` at f31c33a5, each under `timeout 900`):
- pnpm --filter @tonightly/ui-native test: pass. "Test Files  9 passed (9) / Tests  735 passed (735)"
- pnpm --filter @tonightly/ui-web test: pass. "Test Files  8 passed (8) / Tests  682 passed (682)"
- pnpm --filter @tonightly/ui-native typecheck: pass (no output)
- pnpm --filter @tonightly/ui-web typecheck: pass (no output)
- pnpm --filter @tonightly/ui-native lint: pass (no output)
- pnpm --filter @tonightly/ui-web lint: pass (no output)
- Not run: repo-wide checks, database tests, any GitHub Action.
What is left or risky:
- A fix part, then round 2. It needs `packages/ui-web/src/styles/kit.css` in its file list (the chip fix is one line there).
- pui03, pex41 and pex42 should wait for the fix: see "Ready for pui03, pex41 and pex42?" in the report.
- Native tap sizes are not proven: the test reads words, and hitSlop may be clipped by the parent on Android. The Mac lane list is under "Not checked" in the report.
- `pnpm install --frozen-lockfile` ended with "Ignored build scripts: esbuild, sharp"; everything was installed and all checks ran.

## Founder said
nothing
