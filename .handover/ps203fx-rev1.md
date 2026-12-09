# Hand-over: ps203fx, review round 1

Status: finished
Model and effort: opus (claude-opus-5-5), high

Reviewed `oracle/ps203fx` at `0711a0c3` against its base `ed80b95e`.
Report: `.review/ps203fx-r1.md`. It has 3 findings: 0 blockers, 1 major, 1 minor and 1 low. Tests pass. Verdict: fix needed.

Fetched_at tie: in practice only a test artefact. Neither loader writes two values for one place and field in one transaction.

The major is a real product risk next to the tie, and it is older than this part. `recompute_place_fields` ranks confidence ahead of `fetched_at`, and it keeps a source's older values. The Overture loader rewrites confidence on every release. So a reload with lower confidence loses to the older value. A ps203 sort can also bring back an older name and subcategory. A small Postgres repro confirmed this (cases A and C in the report). The build hand-over's claim that "no source change is lost in real use" is wrong. The fix needs a new migration, which this part may not touch, so it needs its own task. This part can only correct the test comment and the hand-over.

Cost-map line for `categorise.py`: true, except for one point. "At most 500 calls a day" is counted per answer-cache file, not per day (minor).

What ran (cloud checkout, after `pnpm install --frozen-lockfile`):
- `timeout 900 pnpm --filter @tonightly/agents exec vitest run test/cost-map.test.ts`: 54 of 54 passed.
- `timeout 900 pnpm --filter @tonightly/agents typecheck`: pass.
- Not run: the pgTAP file. There is no Docker daemon or Supabase stack here, so I judged it by reading it.

No code was changed. This part wrote only the report and this hand-over.

## Founder said

Nothing.
