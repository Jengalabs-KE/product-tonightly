# Hand-over: pbp64 rev1 (review round 1)

Status: finished
Model: opus (Opus 5.5), effort: high

What I did: reviewed `git diff fb84ca2a b48d2761` and `.handover/pbp64-build.md` against the plan row and spec 20. Report: `.review/pbp64-r1.md`.

Result: 8 findings, 1 blocker, 0 majors. Tests: pass. Verdict: fix needed.

- Blocker: the live route `ask/routes.ts:112` is not wired to the Explore port, so in the product Tilly's picks still come from the old search. The exact one-line fix and import are in the report; I checked locally that they typecheck (reverted, not committed). `ask/routes.ts` is outside this row's Owns, so the fix round needs that file.
- Minors: the catch-all error path, the budget cap with no engine margin, the request's source and limit versus spec 20, `leftOut` still filled by `findThings` for a Plan (unused `planSafeReply`), multi-day windows, no city-wide widening for small areas. Low: index exports.
- Privacy: no leak found; the merged limits never leave the server and the search does not log them.

Checks run: `services/agents` vitest (suggest-explore, go-live: 48 pass) and `tsc --noEmit` (pass); `apps/api` vitest `pitches-group-limits` (6 pass, with `TEST_DB_REUSE=1` after building `huddle-engine` and `geo`). Not run: `pitches-candidates.test.ts` (needs the database), lint, full suites, CI.

Files written: `.review/pbp64-r1.md`, `.handover/pbp64-rev1.md`. No code changed.

## Founder said

Nothing.
