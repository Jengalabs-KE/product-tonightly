# Hand-over: pex31 rev1 (review, round 1)

Status: finished

Model: opus, effort: high.

What I did: reviewed `git diff c22d8920...436f5aea` (oracle/pex31, cloud part 1) against build-plan row pex31, the Explore spec's consent map and `where` rules, and the repo `CLAUDE.md`. Report only; nothing fixed.

Report: `.review/pex31-r1.md`. Findings: 6. Blockers: 0. Majors: 1. Verdict: fix needed.

- The major: the new location gate removes `lat`/`lng` for anyone signed in without a stored location yes. The mobile Explore hub also sends a picked area's centre as `lat`/`lng`, so a picked area is dropped too, and results are measured from home or the city centre while the header still names the area.
- Minors: a "no" given before a taste profile exists is lost once the onboarding save creates the profile (latent: no API route calls the onboarding save yet); the copy is set from the inserted row, so two answers in flight can leave it out of step with the latest answer; `GET /places?near=` is not gated.
- Lows: an import cycle between `switch.ts` and `routes.ts`; two tests are weaker than their names.

What ran:
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done.
- `timeout 900 pnpm --filter @tonightly/api exec vitest run --config src/modules/consents/vitest.config.ts`: `Test Files  1 passed (1)` / `Tests  16 passed (16)`.
- `pnpm --filter @tonightly/api typecheck`: pass, after building `@tonightly/geo` and `@tonightly/huddle-engine` (the first run failed only because those two packages were not built).
- `pnpm --filter @tonightly/api run lint`: pass.
- Not run: the api's database tests (no database here). No GitHub Actions.

Branch: `claude/pex31-rev1-a1-ulx2pr`, from the tip of oracle/pex31 (35ae8c0, which contains 436f5aea; the reviewed api files are the same in both).

## Founder said

(nothing in this session)
