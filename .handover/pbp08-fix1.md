Status: finished
Model and effort I ran as: sonnet, medium
What I did: The cost-map test now scans the agents package, `apps/api/src` and every `services/*/src` TypeScript folder, with paths relative to the repo root. It also finds model steps reached through a helper (for example `extractFromText`), not only `.complete(`.
The map now lists `reader.ts` (`PageExtract.fetch` and `finder.extract`), `stream.ts` (`SpeechToText.transcribe`), `services/notify/src/service.ts` (hands a message to the WhatsApp channel, `WhatsAppSend.send`) and the `services/whatsapp/src/send/transport.ts` adapter of `WhatsAppSend.send`.
Other outbound files get a plain reason in `FREE_NETWORK_FILES`: Expo push (free), the WhatsApp webhook server (inbound only), and two `isIPv6` imports (no connection). The transport's second fetch (media download) is free. The billed WhatsApp send keeps the $0.004 line, which the repo already states in `services/whatsapp/src/cost/rates.ts` (utility template). No other billed call needed a new price.
Files changed: services/agents/src/guardrails/cost-map.ts, services/agents/test/cost-map.test.ts, .handover/pbp08-fix1.md
Wiring files touched: none
Tests run and result:
- `pnpm --filter @tonightly/agents exec vitest run test/cost-map.test.ts`: pass. `Test Files  1 passed (1)`, `Tests  25 passed (25)`. Before the map change, 4 of the new or changed cases failed (confirmed).
- `pnpm --filter @tonightly/agents typecheck`: pass, no errors.
- `pnpm --filter @tonightly/agents lint`: pass, no errors.
Self-check against the brief:
- The scan reads `apps/api/src` and every `services/*/src` TypeScript folder; a made-up unlisted paid call in `apps/api/src` fails (test: "fails on an unlisted paid tool call in apps/api").
- A made-up unlisted outbound fetch in another service fails (test: "fails on an unlisted outbound fetch in another service", for notify, payments, whatsapp and apps/api).
- `reader.ts` and `stream.ts` are listed; removing either fails (tests: "fails when the submission reader is removed from the map", "fails when the voice-note stream is removed from the map").
- `WhatsAppSend.send` names `services/whatsapp/src/send/transport.ts` as adapter (tests: "lists every model task, paid tool and network file", "names the real code that calls the paid tools outside the agents package", and "fails when the WhatsApp transport is not a listed adapter").
- All earlier cases still pass, none weakened. Only their paths moved to repo-root form.
- The hand-over says `Status: finished` and is pushed.
Known limits: Findings 2 to 6 are left alone as asked. The network pattern got a few more shapes (`=> fetch(`, `return fetch(`, `opts.fetch(`, double-quoted imports) because the wider scan needed them, but it is not the full finding 3 fix. The helper scan matches function names (and `new Class(`) from code outside the agents package, so a same-named local function there would be a false hit. Test-only folders (`test`, `tests`, `__tests__`) are skipped.
What is left or risky: The test now reads files outside its package, so a turbo cache may not rerun it when those change. `turbo.json` is not edited, as told. Later row `pbp82` touches the model call sites and updates `calledFrom`. `services/notify/src/service.ts` is listed as a `WhatsAppSend.send` caller because its `.whatsapp.send(` hands off to the same transport. It is a different interface type, so the reviewer may want to judge that.
Blocked on (only if blocked): n/a

## Founder said
nothing
