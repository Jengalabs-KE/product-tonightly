Status: finished
Model and effort I ran as: sonnet, medium
What I did: The signed-in id no longer carries the UTC day (stored key `linkout|day|id` already has the listing's local day), so Bearer taps in one local day count once.
The `v` token is now `sealed.exp`: the same stable id, sealed with AES-256-GCM (key derived from API_HASH_KEY, random IV, expiry as authenticated data), so a `v` and a Bearer tap match, and the URL shows no stable id.
Three new tests cover the Done-when lines.

Files changed: apps/api/src/modules/linkouts/visitor.ts, apps/api/test/contract/linkouts.test.ts, .handover/plmn02-fix1b.md
Wiring files touched: none (`identify` signature unchanged)

Tests run and result:
- `TEST_DB_REUSE=1 pnpm exec vitest run test/contract/linkouts.test.ts` (in apps/api): pass. `Test Files  1 passed (1)` / `Tests  32 passed (32)`
- `pnpm exec tsc --noEmit -p apps/api/tsconfig.json`: pass (exit 0, after building geo and huddle-engine)
- `pnpm exec eslint` on visitor.ts and linkouts.test.ts: pass (no output)
- `linkouts-db.test.ts`: not run (needs a database). No full suite. No GitHub Actions.

Self-check against the brief:
- Bearer taps at 2026-12-02T22:00Z and 2026-12-03T07:00Z count 1: done (test "a Bearer user tapping either side of UTC midnight...").
- `v` minted 2026-12-02T20:00Z and a Bearer tap at 2026-12-03T05:00Z for one user: those two taps are on different Nairobi days (the 2nd and the 3rd), so they count 2, which is right for per-local-day counting. The test checks that case, and also checks `v` at 2026-12-03T22:00Z plus Bearer at 2026-12-04T05:00Z (both Nairobi 4 Dec) count once (3 in total across 3 days). If the brief meant these two to count 1, that reading needs a decision; the key is the local day, as in finding 1.
- `v` link shows no stable id: done (two tokens for one user, and two minted at the same minute, share no part).
- Altered token refused: done (flipped bit, changed expiry, extra part). Existing expiry, two-day and no-cookie tests still pass.

Known limits:
- Sharing a `v` link still counts the friend as the sharer until the founder decides that rule.
- Old `v` tokens (`id.exp.sig`) minted before this change no longer parse and count as signed out. They live one day at most.
- The stable id is the same on every day inside the stored key's HMAC only; it is not logged or stored in plain form.

What is left or risky: nothing else in scope. The `v` reading of the second Done-when line is worth a glance (see above).

## Founder said
nothing
