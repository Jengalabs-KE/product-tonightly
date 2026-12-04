# Hand-over: plpayfx rev2 (review round 2)

Status: finished
Model and effort I ran as: opus, high
Branch: claude/plpayfx-rev2-a1-iqzp8h (from oracle/plpayfx at 8c5f7ae)
Report: `.review/plpayfx-r2.md`

Verdict: fix needed. Findings 5: blockers 0, majors 1, minors 3, lows 1.

Round 1 finding 1: not fixed. Leaving and being removed are fixed (by reading). Account deletion is not: "Delete my account" keeps the person's rows for a 7-day grace week, so the triggers fire only when the nightly sweep runs `private.delete_account`. All that week the Square up stays stuck and shows their number (finding 1, major). `getSquareUp` no longer answers 500.

Other findings: a create that races the collector's removal leaves the stuck state for good (minor; fix: lock the Plan row in `createSquareUp`); a suspended collector blocks the Plan's Square up (minor); test gaps: no test through the deletion route, self-leave or the one-time clean-up, and none of the tests has run (minor); an older settled Square up can show as the latest (low).

Tests:
- `pnpm install --frozen-lockfile`: exit 1 only for the refused esbuild and sharp build scripts.
- Database tests NOT RUN: `pnpm db:start` failed, no Docker daemon ("failed to connect to the docker API at unix:///var/run/docker.sock"). `wiring2.test.ts` and `001_coverage_test.sql` must run on the server.
- `apps/api` lint: pass. `apps/api` typecheck: pass once `@tonightly/huddle-engine` and `@tonightly/geo` are built. Before that, 36 errors from their missing `dist/`, none from this diff.

For the next fix part: findings 1 and 2 (`privacy/routes.ts` `requestAccountDeletion`; `squareup/routes.ts` `createSquareUp`), with the tests in finding 4.

## Founder said

nothing
