# Hand-over: pex45, review round 2

Status: finished

Model: opus, effort: high
Branch: `claude/pex45-rev2-a1-dzfqhq` (from `oracle/pex45` at 59c90f50)
Started and finished: 2026-12-04 UTC.

## Result

Report: `.review/pex45-r2.md`

```
Round: 2
Findings: 10
Blockers: 0
Majors: 4
Tests: pass
Verdict: fix needed
```

## Round 1 majors

1. Closed sales read as over: fixed (one minor variant left).
2. Another listing's cancellation: partly fixed; a bulleted list or a card with the date above its title still drops a live event (major 3 in this round).
3. Place dropped for a cancelled party: fixed.
4. Cancellation lines missed by the hedge: fixed, but refund-policy text now drops a live event (major 2 in this round).
5. Start compare: fixed only for a +03:00 stored start; the catalog gives UTC starts, so the false "changed" stays (major 4 in this round).
6. Doc 20 wiring owner: fixed with row `pex45b` (minor doc and dependency gaps left).

## New major

The narrowed scope misses a cancellation on the event's own page when the page writes the title a little differently ("Blankets and Wine" for "Blankets & Wine"), has a generic HTML title, carries JSON-LD for one related event, or shows its badge above the title. The round 1 code caught these. This breaks the plan's "Done when" (major 1 in this round).

## Checks that ran

- `pnpm install --filter @tonightly/agents... --frozen-lockfile` (exit 1 on ignored build scripts, as in round 1)
- `pnpm exec vitest run test/fresh-pull.test.ts test/live.test.ts`: 95 passed
- `pnpm exec tsc --noEmit`: pass
- `pnpm exec eslint src/live/fresh-pull.ts test/fresh-pull.test.ts`: pass
- A temporary probe file (about 45 cases), run against the fix and against the round 1 file for comparison. The round 1 file was restored with `git checkout HEAD`, the probe file deleted. Nothing from it is committed.

## Files changed

- `.review/pex45-r2.md` (new)
- `.handover/pex45-rev2.md` (new)

Report only; nothing was fixed.

## Not checked

- Live pages (no web calls). Probe wordings are my own examples.
- The full suite, database tests and CI (not asked for).

## Founder said

Nothing. Nilay did not type in this session.
