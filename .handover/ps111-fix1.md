Status: finished
Model and effort I ran as: sonnet, medium
What I did: `mode()` (live/config.ts) and `providerFromEnv` (model/config.ts) now treat "" as unset, so compose's empty strings mean fixture. `describeLive` label fixed the same way. Checked the other compose names: the chain code already uses presence checks, so "" already meant unset there.
Files changed: services/agents/src/live/config.ts, services/agents/src/model/config.ts, services/agents/test/fallback-chain.test.ts (four new cases)
Wiring files touched: none
Tests run and result:
- vitest run test/live.test.ts test/model.test.ts test/openai-compat.test.ts test/fallback-chain.test.ts: pass. Test Files 4 passed (4), Tests 102 passed (102)
- pnpm --filter @tonightly/agents typecheck: pass
- pnpm --filter @tonightly/agents lint: pass
- bash infra/staging/test-staging.sh: pass (last line: ok dry run deploy exits 0)
Self-check against the brief:
- All compose names "" gives mode fixture, no throw: new test "every compose name set to "" ...".
- Same for providerFromEnv: same test.
- Empty provider with chain and keys filled still off: new test "an empty TILLY_MODEL_PROVIDER switches off ...".
- openai-compat with optional names "" skips the host, booking hosts none: new test "openai-compat with the optional names empty ...".
- Wrong non-empty name still throws: new test "a wrong non-empty provider name still throws".
- STAGING.md "empty TILLY_MODEL_PROVIDER" switch-off is now true; text unchanged.
Known limits: I did not run the new tests against the old code to watch them fail first. Whitespace-only values now also count as unset for the provider name.
What is left or risky: nothing

## Founder said
nothing
