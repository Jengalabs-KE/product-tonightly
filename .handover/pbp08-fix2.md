Status: finished
Model and effort I ran as: sonnet, medium
What I did:
- Finding 1: the `WhatsAppSend.send` line now lists all 10 real callers, is found by `sender.send(`, `transport.request({ method: 'POST'`, `new FetchTransport(` and `.whatsapp.send(`, and is priced at the marketing rate ($0.0248) with the utility/marketing split on the line.
- Finding 2: every scanned TypeScript package outside agents (`apps/api`, `services/notify`, `services/payments`, `services/trust`, `services/whatsapp`) has `test/cost-map.test.ts`, which runs the agents check through `scripts/cost-map-check.mjs`. `turbo.json` gives `@tonightly/agents#test` the scanned folders as inputs.
Files changed: services/agents/src/guardrails/cost-map.ts, services/agents/test/cost-map.test.ts, scripts/cost-map-check.mjs (new), turbo.json, apps/api/test/cost-map.test.ts (new), services/{notify,payments,trust,whatsapp}/test/cost-map.test.ts (new), .handover/pbp08-fix2.md
Wiring files touched: turbo.json, scripts/cost-map-check.mjs (no package.json or lockfile change; no new package dependency, so no cycle)
Tests run and result:
- `pnpm --filter @tonightly/agents exec vitest run test/cost-map.test.ts`: pass. `Tests  35 passed (35)` (was 25; the 25 old cases are unchanged)
- `pnpm --filter @tonightly/agents typecheck` and `lint`: pass
- `pnpm --filter @tonightly/whatsapp-gateway exec vitest run test/cost-map.test.ts`: pass, `Tests  1 passed (1)`; `@tonightly/notify`: pass, `Tests  1 passed (1)`
- typecheck of whatsapp-gateway, notify, payments, trust: pass; lint of those and `@tonightly/api`: pass
- `@tonightly/api` typecheck: fails on files I did not touch (workspace packages `@tonightly/geo` and `@tonightly/huddle-engine` are not built here); none of the errors name my file. `apps/api` test: DB tests pending (server); its new test file is the same as the ones that pass.
- Negative check, done by hand and undone: a temporary file with `fetch(` in `services/whatsapp/src` made the whatsapp wiring test fail with the unlisted-adapter line.
- Step 3 proof, `pnpm exec turbo run test --filter='...[HEAD]' --dry=json` on a temporary new file, one at a time, each undone:
  - `apps/api/src`: selects `@tonightly/api#test` (hash 93e099900f22256d)
  - `services/whatsapp/src`: selects `@tonightly/whatsapp-gateway#test` (hash d67dc21c2721e278)
  - `services/notify/src`: selects `@tonightly/notify#test` (hash 516e5648fbc53973)
  - `@tonightly/agents#test` is not selected in any of the three: the wiring test in the changed package is what runs the check.
  - Task hash of `@tonightly/agents#test` (`--filter=@tonightly/agents --dry=json`): before an `apps/api/src` edit `d05279e1a001bb85`, after `859dcb7bcb420630`. A cached pass is not replayed.
Self-check against the brief:
- New unlisted `sender.send(` file fails: test "fails on an unlisted file that sends with sender.send(".
- New unlisted `transport.request({ method: 'POST'` fails: test with that name. New unlisted `new FetchTransport(` fails: test with that name. Old `.whatsapp.send(` still fails: its own test.
- Every real caller listed, real code passes: "lists every model task, paid tool and network file, and every line is true" (passes). `new FetchTransport(` builders found by test: runtime.ts and gateway.ts.
- Prices: test "prices WhatsApp utility and marketing templates from rates.ts" reads `REST_OF_AFRICA` as text and checks utility 0.004, marketing 0.0248 and `unitUsd` >= marketing. The old `unitUsd` = `TOOL_PRICES.whatsappTemplate` check is changed on purpose: that mock price is the utility price, so it is now tied to `unitUsdByCategory.utility`; `unitUsd` must equal the highest category. No other assertion was weakened.
- Lean command runs the check for `apps/api`, `services/whatsapp` and `services/notify`: the three dry-run lists above.
- Every scanned folder covered, uncovered folder fails: tests "has the wiring test in every scanned package outside agents" and "fails for a scanned service folder that has no wiring".
- Cache: test "gives the agents task the scanned folders as inputs" plus the hash before and after above. The wired packages' own test tasks also take the map, the agents check and the script as inputs.
- Test folders are not counted: test "does not count a test folder or test file".
Known limits:
- A brand-new service package with no `test/cost-map.test.ts`, added alone, is not run by the lean command until some wired package or the agents package also runs. The coverage test catches it in any full or agents run and in every wired package's run, and a root lockfile change usually selects every package. A fully guaranteed fix needs a root rule, which means editing `CLAUDE.md` or the lean command: Nilay's call.
- The wiring tests start a nested vitest run (about 1 second each), so each wired package test run repeats the check.
- The `apps/api` wiring test could not run here (its vitest config needs the test database).
- `sender.send(` anywhere in scanned code counts as a WhatsApp send. A different `sender` object added later would fail the check until listed (fails closed).
- The WhatsApp utility vs marketing split is on the line, but the booking mock still bills the utility price; findings 3 to 9 left alone as told.
What is left or risky: nothing blocking. Nilay may want the root rule above.

## Founder said
nothing
