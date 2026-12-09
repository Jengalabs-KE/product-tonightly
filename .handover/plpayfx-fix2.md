Status: finished (code done; database tests NOT run, they must pass before this fix is accepted)
Model and effort I ran as: sonnet, medium
What I did: `requestAccountDeletion` now, in the same transaction after `deleted_at` is set, cancels the person's open Square ups and clears `pay_to_number` (same statement as fix1's trigger). Header comment says so. Two tests added to the Square up block of wiring2.
Files changed: apps/api/src/modules/privacy/routes.ts; apps/api/test/contract/wiring2.test.ts; .handover/plpayfx-fix2.md
Wiring files touched: none
Tests run and result:
- database tests NOT run: `pnpm db:start` failed: "failed to connect to the docker API at unix:///var/run/docker.sock ... no such file or directory" (no Docker daemon in this cloud session).
  Run on the server: `pnpm install --frozen-lockfile`, `pnpm db:start`, `pnpm --filter ./apps/api exec vitest run test/contract/wiring2.test.ts test/contract/privacy.test.ts`. Must pass before acceptance. This includes fix1's wiring2 tests, which have never run.
- `pnpm --filter ./apps/api lint`: pass (eslint, no output).
- `pnpm --filter ./apps/api typecheck`: fails, as on the base, with errors outside my change (services/notify/src/service.ts; implicit-any errors across wiring2.test.ts, squareup/routes.ts and test/privacy/no-leak.test.ts at lines I did not touch, from packages whose types do not resolve here: esbuild build scripts were refused by install). No error in privacy/routes.ts and none at the new wiring2 lines (about 318 to 337).
Self-check against the brief:
- Collector asks for deletion: row cancelled, number null by direct read: test "collector asks to delete their account" (written, not run).
- Another member's getSquareUp then answers null: same test.
- Another member can then make a new one, status open: same test.
- Payer asks for deletion: stays open with number: test "payer asks to delete their account" (written, not run).
- privacy.test.ts: not run; the change only adds one update inside the existing transaction.
- Lint pass; typecheck not clean on the base (above).
Known limits:
- A person who then keeps their account (cancelAccountDeletion) does not get the cancelled Square up back; they make a new one. Not restored on purpose.
- Tests unverified until run with a database.
- Typecheck is red on the base here for reasons outside this change.
What is left or risky: Run the database tests on the server (above). Not fixed (out of scope): findings 2 to 5 of round 2 (create-and-leave race, suspension, extra tests for the clean-up and self-leave, the older settled Square up) and the round 1 minors. No other file needs a change.

## Founder said
nothing
