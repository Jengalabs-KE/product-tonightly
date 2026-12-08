# Hand-over: ps111 rev2 (review round 2)

Status: finished
Model: opus (Opus 5.5), effort: high
Branch: claude/ps111-rev2-a1-yi5vfd, based on oracle/ps111 at f2a5626

What I did: reviewed the fix diff 114fc40..f2a5626 against round 1's blocker. Report: `.review/ps111-r2.md`.

Result:
- Round 1 blocker: fixed. With every name compose passes as `${X:-}` set to "" (and to " ", a tab, a newline), `liveFromEnv` gives mode `fixture` and does not throw; `providerFromEnv` gives the fixture provider. The STAGING.md switch-off (empty `TILLY_MODEL_PROVIDER`) now works.
- Findings: 4 (0 blockers, 0 majors, 3 minors, 1 low). Verdict: minors only.
  - minor: `isCompat()` and the `describeLive` label do not trim, unlike the fixed `mode()`; a padded `openai-compat` with no usable host now reads `live` with an empty fixture provider instead of `off`.
  - minor: blank (" ") chain keys and models count as set (from the build, not the fix).
  - minor, pre-existing on main: `TILLY_MODEL_PROVIDER=off` is documented but `providerFromEnv` throws on it, so every Ask fails.
  - low: `describeLive` prints a blank provider as the label.
- Tests: the four targeted vitest files pass (102 tests); `infra/staging/test-staging.sh` passes. Two of the four new tests fail on the pre-fix code, as they should.
- Fix scope: only the three named files and the fix hand-over changed. No secrets, no `main` change, no paid calls, no workflows.

Notes: pnpm's pre-run install stopped on ignored build scripts (esbuild, sharp), so I ran vitest from the root `node_modules/.bin` with `--root services/agents`. No network calls to model hosts, no keys.

## Founder said

Nothing.
