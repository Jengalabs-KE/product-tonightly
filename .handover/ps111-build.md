Status: finished
Model and effort I ran as: opus, medium
What I did: `openai-compat` now counts as a live model mode. A new free-host chain (Groq, then Cerebras, then Gemini) moves to the next host on 429, a quota refusal, 5xx, time-out, network error, 401 or 403. It never retries or sleeps, rests a limited host until its Retry-After passes, and leaves the answer to the rules when every host fails.
Booking replies reach only hosts in `TILLY_BOOKING_HOSTS` (empty by default). Free hosts are priced at $0. Keys are scrubbed from every error and event.
Staging `compose.yaml` and the env example carry the names with empty defaults. The docs say how Nilay types the keys on the server and redeploys.

Files changed:
- services/agents/src/model/fallback-provider.ts (new)
- services/agents/src/model/config.ts (`chainFromEnv`, `CHAIN_HOSTS`, `FREE_PRICE`; the chain path in `providerFromEnv`)
- services/agents/src/model/openai-compat.ts (errors carry status, Retry-After, unreachable and limited; `retryAfterMs`)
- services/agents/src/model/provider.ts (optional fields on `ModelError`)
- services/agents/src/live/config.ts (`openai-compat` is live; a chain with no usable host is `off`; `describeLive` shows the chain)
- services/agents/src/index.ts, services/agents/src/guardrails/cost-map.ts
- services/agents/test/fallback-chain.test.ts (new), services/agents/test/live.test.ts
- apps/api/src/modules/ask/level1.ts (comment only), apps/api/src/modules/ask/test/level1.test.ts
- infra/staging/compose.yaml, infra/staging/staging.env.example, infra/staging/test-staging.sh
- docs/ops/STAGING.md, docs/runbooks/rotate-a-key.md, services/agents/README.md

Wiring files touched:
- services/agents/src/index.ts (exports)
- services/agents/src/guardrails/cost-map.ts (`fallback-provider.ts` as a pass-through file, `model/config.ts` as a free network file)
- infra/staging/compose.yaml
- infra/staging/staging.env.example
- Not touched: apps/api/src/modules/ask/runtime.ts. It already uses `liveFromEnv`.

Tests run and result:
- `pnpm --filter @tonightly/agents typecheck`: pass (tsc --noEmit, no errors)
- `pnpm --filter @tonightly/agents lint`: pass (eslint ., no findings)
- `pnpm --filter @tonightly/api typecheck`: pass, after `pnpm --filter "@tonightly/api^..." build`. In a fresh checkout it fails first on unbuilt `@tonightly/huddle-engine` and `@tonightly/geo`; that is not from this change.
- `pnpm --filter @tonightly/api lint`: pass
- `pnpm --filter @tonightly/agents exec vitest run test/openai-compat.test.ts test/model.test.ts test/live.test.ts test/cost-map.test.ts test/cost-map-check-script.test.ts test/fallback-chain.test.ts test/booking.test.ts test/finder.test.ts test/index.test.ts`: pass
    Test Files  9 passed (9)
         Tests  211 passed (211)
- `apps/api/src/modules/ask/test/level1.test.ts`: pass. It needs no database, so I ran it with a scratch config without the database global setup.
    Test Files  1 passed (1)
         Tests  14 passed (14)
- `bash infra/staging/test-staging.sh` (static, no Docker): pass, exit 0, every line "ok", including 19 new [1.11] checks.

Database tests owed:
- `cd apps/api && npx vitest run --config src/modules/ask/vitest.config.ts` (the whole Ask suite on its test database; it includes level1.test.ts and level1-route.test.ts)
- `bash infra/staging/test-staging.sh --build` (needs Docker; it builds the images, and only compose settings changed)

Settings Nilay must type on the server:
- TILLY_MODEL_PROVIDER (=openai-compat)
- TILLY_MODEL_CHAIN (=groq,cerebras,gemini)
- GROQ_API_KEY, CEREBRAS_API_KEY, GEMINI_API_KEY
- TILLY_GROQ_MODEL, TILLY_CEREBRAS_MODEL, TILLY_GEMINI_MODEL
- TILLY_BOOKING_HOSTS (leave empty)

Self-check against the brief:
- `TILLY_MODEL_PROVIDER=openai-compat` starts and counts as live: done. live.test.ts "TILLY_MODEL_PROVIDER=openai-compat starts and counts as live"; level1.test.ts shows it takes the model route.
- Groq 429 goes to Cerebras, and Cerebras 429 to Gemini, with no sleep: done. fallback-chain.test.ts asserts the order, one call per host, each host's model, and under 1 s. The per-host sleep throws if ever called.
- 5xx, time-out, network error, 401, 403 and a quota refusal sent as 400 all move on: done, one case each. When all fail, the finder gives a rules answer, not an error: done in fallback-chain.test.ts and level1.test.ts (parsedBy "rules", kind "options").
- A resting host is skipped, then used again after its time: done with a fake clock, for Retry-After 120 s and for the 60 s default. A plain 400 does not rest the host.
- A host without a key or a model is skipped: done. With no usable host the mode is `off` and the rules answer. No settings at all gives fixtures, as today.
- No host receives another host's key: done (authorization header per host asserted). No key shows in errors, events or `describeLive`, even when hosts echo keys: done.
- With `TILLY_BOOKING_HOSTS` empty, no booking reply reaches a free host and nothing is confirmed: done. The rules still read "We are fully booked"; "Should be fine I think" makes no host call and the booking is not confirmed. A listed host is used alone.
- compose and the env example carry names only, empty by default: done in fallback-chain.test.ts and test-staging.sh.
- Free hosts cost 0, and the per-person daily limit still holds: done.
- Base URLs: checked against each host's docs on 8 Dec 2026 (Groq `https://api.groq.com/openai/v1`, Cerebras `https://api.cerebras.ai/v1`, Gemini `https://generativelanguage.googleapis.com/v1beta/openai/`). No model id is in code. STAGING.md gives the ids seen on those pages that day, marked "check first".
- The hand-over says `Status: finished` and is pushed.

Known limits:
- Resting state lives in memory, per process: the api and the worker each keep their own, and a restart forgets it. The first Ask after a restart may hit a host that is still limited once, then moves on.
- Each chain host uses one model for every tier, and there is no vision model in the chain. An image request fails over to the rules.
- Gemini's support for `response_format: json_object` is not confirmed in its docs. The adapter retries once without it when a host refuses it with a 400, and `TILLY_GEMINI_JSON_MODE=prompt` forces that.
- A 400 or 403 whose text says quota or rate limit is treated as a limit. Other 400s move on without resting the host.
- The runtime's step estimates still use the `TILLY_MODEL_PRICES` defaults, not $0. That is conservative: breakers reserve a little more than is spent.
- `describeLive` is not printed at API start, so the chain status is not in the log.
- Free tiers may keep or train on prompts. Prompts already go through `redactPII` and the untrusted-text guards, which I did not change. Rules-first and caching belong to FA5 (row 1.14).

What is left or risky:
- Booking replies with the list empty: the rules read a clear reply. An unclear one throws a `ModelError` from `BookingAgent.onReply`, so it is never confirmed, but it also does not reach a person by itself (the gateway retries). To hand it to a person, change `services/agents/src/booking/agent.ts` (not on my list): in the `catch` in `onReply`, when the error is a `ModelError`, call `this.toHuman(b, 'reply could not be read by rules and no model host is allowed for bookings')` and return `b` instead of rethrowing. The existing review-fix test "a reply whose model read failed is not dropped as a duplicate" would need updating with it.
- To print the chain status at start, add a `describeLive(env)` line to the API start-up log (apps/api/src/server.ts, not on my list).

## Founder said
nothing
