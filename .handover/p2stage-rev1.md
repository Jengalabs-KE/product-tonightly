# Hand-over: p2stage rev1 (review round 1)

Status: finished
Model and effort I ran as: Opus 5.5 (opus), high
Branch: claude/p2stage-rev1-a1-l929ut (base: oracle/p2stage at 62fbd46; diff reviewed: main 1788b1b94...oracle/p2stage)

## Result

Report: `.review/p2stage-r1.md`. Round 1, 13 findings: 3 blockers, 3 majors, 5 minors, 2 lows. Tests: fail. Verdict: fix needed.

- **Blocker 1:** both image builds fail at `pnpm install`. pnpm 12 stops on unapproved build scripts (esbuild). CI passes `--config.strict-dep-builds=false`; the Dockerfiles do not. Reproduced.
- **Blocker 2:** both image builds fail at the build step. Only the app is built, not the workspace packages it imports from `dist/`. Reproduced. `--filter "@tonightly/api..."` and `"@tonightly/web..."` fix it; both builds pass here with that change.
- **Blocker 3:** nobody can sign in on staging. The API logs mock SMS codes only in local runs, and Google and Apple sign-in are off. Fixing this needs Nilay's call and the API owner.
- **Majors:**
  - The runbook's direct `docker compose` commands (read the log, start the tunnel) fail without the settings file. Reproduced.
  - Backup and restore as `postgres` over Supabase-owned schemas very likely fail and leave staging stopped. This is reasoning only; nothing was run, because there is no Docker daemon here.
  - Round 1 was not fully earned: no lint ran, and the image build commands were never run.

What passed: dry runs of every command change nothing. The compose file validates. The built API starts with the staging settings. Zero cost holds: no paid service, key or vendor, and every free limit is named. Nothing under `.github` changed, and `main` is untouched. No secrets or personal data are in the files.

## What I did not do

Report only, no fixes. No image was built with Docker, because this container has no Docker daemon. The install and build commands were run directly instead. Nothing was deployed. No account was made.

## Founder said

nothing
