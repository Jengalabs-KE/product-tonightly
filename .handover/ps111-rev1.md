# Hand-over: ps111 rev1 (review round 1)

Status: finished
Model and effort: opus, high
Branch: claude/ps111-rev1-a1-55xf0w (from origin/oracle/ps111 at 8a1dda31)
Report: `.review/ps111-r1.md`. 10 findings: 1 blocker, 0 majors, 6 minors, 3 lows. Tests: pass. Verdict: fix needed.

## The blocker

Compose now passes `TILLY_MODEL_PROVIDER` as an empty string when `.env.staging` does not set it. The code reads "" as an unknown provider and throws. The API still starts and reports healthy, because the Ask runtime is built on the first Ask. After that, every Ask on staging fails. A throwaway probe test (not committed, deleted after the run) showed the two errors:
- `liveFromEnv` with the compose defaults: "TILLY_MODEL_PROVIDER must be one of fixture, off, http, openai-compat"
- `providerFromEnv` with the compose defaults: `Unknown TILLY_MODEL_PROVIDER ""`

The fix is to treat "" as unset, and to add a test that sets every name to "", as compose does.

## Round 1 earned (decision 144 (6))

- The build brief had a "Done when" with a test for each case. It is copied in the review brief, and the builder's self-check answers it line by line. Yes.
- `.handover/ps111-build.md` has the pasted output of the touched tests ("Test Files 9 passed (9) / Tests 211 passed (211)", "Test Files 1 passed (1) / Tests 14 passed (14)", test-staging.sh pass). Yes.
- It has a self-check and known limits (sections "Self-check against the brief" and "Known limits"). Yes.

## Each build "Done when" line

- `TILLY_MODEL_PROVIDER=openai-compat` starts and counts as live: holds once it is set (live.test.ts, fallback-chain.test.ts, level1.test.ts).
- Groq 429 goes to Cerebras, Cerebras 429 to Gemini, with no sleep and no retry on the same host: holds (`retries: 0`, and the sleep guard throws).
- 5xx, time-out, network error, 401, 403 and a quota refusal also move on, and all failing gives a rules answer: holds. See finding 2 (phantom spend booked when all fail), finding 3 (no time budget for the whole chain: 24 s worst case) and finding 10 (the quota-rest test would still pass with the rest removed).
- A cooled-down host is skipped, then used again after its time: holds. See finding 9 (a concurrent success clears the rest).
- A host without a key or model is skipped, and no settings at all behaves as today: the skip holds, and so does a truly unset environment. With compose's empty defaults it FAILS: finding 1 (blocker).
- No host receives another host's key, and no key shows in errors, logs, events, `describeLive`, recordings or audit: holds. See finding 4 (a base-URL override sends the key to any address, `http://` included).
- With `TILLY_BOOKING_HOSTS` empty, no booking reply reaches a free host and nothing is confirmed: holds inside the chain. See finding 5 (the single-host `openai-compat` and `http` paths have no gate) and finding 6 (an unclear reply throws and never reaches a person).
- Compose and the env example carry names only, empty by default: the names-only part holds, but "staging starts as today with none set" FAILS: finding 1.
- Free hosts cost 0, and the spend breakers and per-person limits still hold: a successful call costs 0, and the daily limit holds. See finding 2 (failures are still billed at default prices) and finding 4 (an override keeps the $0 price on any host).

## Other checks

- The ps113 clash is real: `git merge-tree` reports a content conflict in `services/agents/src/guardrails/cost-map.ts` (finding 8, low; caused partly by a needless whitespace edit).
- `redactPII` and the untrusted-text guards are untouched.
- CLAUDE.md: no secrets (fake keys only), no real personal data, no hard-coded paths, no `main` change, no workflow change.
- The Ask database suite and `test-staging.sh --build` are owed to the server gate, as the brief says. They are not part of this review.

## Tests run (all targeted, each in `timeout 900`)

- `pnpm install --frozen-lockfile`: every package downloaded and installed, but the command exits 1 with ERR_PNPM_IGNORED_BUILDS (pnpm skipped the build scripts of esbuild and sharp). The tests and the builds below ran fine anyway.
- `pnpm --filter "@tonightly/api^..." build`: exit 0
- `pnpm --filter @tonightly/agents typecheck`: pass (tsc --noEmit)
- `pnpm --filter @tonightly/agents lint`: pass (eslint .)
- `pnpm --filter @tonightly/api typecheck`: pass
- `pnpm --filter @tonightly/api lint`: pass
- `pnpm --filter @tonightly/agents exec vitest run test/openai-compat.test.ts test/model.test.ts test/live.test.ts test/cost-map.test.ts test/fallback-chain.test.ts test/booking.test.ts test/finder.test.ts`:
  ```
   Test Files  7 passed (7)
        Tests  203 passed (203)
  ```
- `apps/api/src/modules/ask/test/level1.test.ts`, run with a scratch config outside the repo and without the database setup:
  ```
   Test Files  1 passed (1)
        Tests  14 passed (14)
  ```
- `bash infra/staging/test-staging.sh` (static): every line "ok", including the 19 [1.11] checks, and "dry run deploy exits 0".

No real host was called.

## Founder said

Nothing.
