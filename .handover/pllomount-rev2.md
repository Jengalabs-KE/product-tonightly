# Hand-over: pllomount, review round 2

Status: finished
Model: opus, effort: high
Branch: claude/pllomount-rev2-a1-fjqrxe (from oracle/pllomount at ae36c917)
Report: `.review/pllomount-r2.md`

## Result

- Round 2: 4 findings, 0 blockers, 0 majors, 4 minors. Tests: pass. Verdict: minors only.
- Round 1 major 1 (`lo_v` cookie on `/out`): **fixed**. No cookie is set or read on any path; a sent `lo_v` changes nothing.
- Round 1 major 2 (`?to=` on a shared host): **fixed**. The destination is never read from the request. `to` in any spelling Hono reads as `to` answers 400 and counts nothing. Other spellings (`TO`, `to[]`) are ignored and land on the record's own link.
- The four minors are all comments, the contract table or privacy paperwork the fix left behind (stale module comment, `to` not refused in the contract schema, the record of processing now missing IP and user agent as inputs, a shared `v` link always counts as the sharer). None is live harm today. Per decision 144, they go to OPEN-ITEMS.md.

## What I ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, then built huddle-engine and geo: pass.
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/route-table.test.ts test/contract/linkouts.test.ts`: 2 files, 38 tests passed.
- `pnpm --filter @tonightly/api typecheck`: clean.
- A throw-away probe outside the repo (output in the report).
- Not run: `test/contract/linkouts-db.test.ts`, because this session has no Docker. I read it against the new code and found no expectation that would fail on a real database. It should still get one run on jenga-cloud before merge.

## Founder said

(nothing in this session)
