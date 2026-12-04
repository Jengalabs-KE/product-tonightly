Status: finished
Model and effort I ran as: sonnet, medium
What I did: Found the base (merge of fix1b) already holds the fix for findings 1, 2 and 4: stable Bearer id with no day, `v` carries the same id sealed (AES-256-GCM, key from API_HASH_KEY, random IV, expiry authenticated), with tests. I checked it and added no duplicate tests.
I corrected the stale cookie comment in index.ts (finding 6). The `mintVisitorToken` comment (finding 7) was already correct.

Files changed: apps/api/src/modules/linkouts/index.ts (comment only), .handover/plmn02-fix2.md
Wiring files touched: index.ts comment only; the `identify` call is unchanged

Tests run and result:
- `TEST_DB_REUSE=1 pnpm exec vitest run test/contract/linkouts.test.ts` (apps/api): pass. `Test Files  1 passed (1)` / `Tests  32 passed (32)`
- `npx tsc --noEmit -p tsconfig.json` (apps/api): pass, exit=0, no output
- `pnpm exec eslint` on index.ts, visitor.ts, linkouts.test.ts: pass, exit=0, no output
- `linkouts-db.test.ts`: not run (needs Docker). No full suite. No CI.

Findings, one line each:
1. Bearer across UTC midnight: fixed (visitor.ts accountId has no day); test at linkouts.test.ts:191 counts 1.
2. `v` and Bearer: fixed with the sealed id; test at :200. Limit below on test b.
3. Old `linkout_seen` rows are deleted on the next counted tap (`day - 2`), so up to three local days are kept, and old rows stay until traffic returns. Database not changed. A scheduled delete would be a database change for Nilay to decide.
4. Tests for the changed id logic: present (:191, :200, :217).
5. A shared `v` link still counts the friend as the sharer until Nilay decides. Rule not changed; test at :316 records it.
6. index.ts comment: fixed. It now says /out sets no cookie and ignores any sent, and "up to three local days".
7. `mintVisitorToken` comment: already accurate (the id is sealed, nothing shows a stable id).

Self-check against the brief:
- Bearer taps across UTC midnight on one local day count 1: test at :191 passes.
- `v` and Bearer: the brief's test b (v at 2026-12-02T20:00Z, Bearer at 2026-12-03T05:00Z) lands on two different Nairobi days (the 2nd at 23:00, the 3rd at 08:00), so two is right under per-local-day counting. The test at :200 asserts that, then checks that a `v` and a Bearer tap inside one Nairobi day (22:00Z to 05:00Z on the 3rd and 4th) count once. Needs your decision only if you meant these two to merge across local days.
- No `v` exposes a stable id: test at :217 (two mints, random IV, no shared part).
- Tampered and expired tokens refused, no cookie set or read: :217, the expiry test, and :237/:266 pass.
- Existing tests pass unweakened; no expectation was changed.

Known limits:
- Test b reading above.
- Sharing a `v` link merges the friend into the sharer (finding 5).

What is left or risky: nothing.

## Founder said
nothing
