Round: 1
Findings: 9
Blockers: 0
Majors: 2

Reviewed: `git diff origin/main...origin/oracle/pbp08` (oracle/pbp08 at a83326d4, main at 5f50a40d, base f3e7a3e4), the fix
alone (`git diff 11a61b89 a83326d4`), both hand-overs, and the code added on main since the base
(`git diff f3e7a3e4 origin/main -- apps services packages`). This report replaces the earlier round 1 report (rev1, by a
session that started before the build was collected); its findings were read first and are carried over below where
they still hold.

Earned check (decision 144 (6)): passed. `.handover/pbp08-build.md` has a definition of done with a named test per edge
case (made-up task, task from a new file, changed tier or output limit, hidden task, pass-through, dropped task, ghost
task, new paid method, new caller, new network file, no breaker and no reason), the full package lint, typecheck and
test results with count lines (`Tests  418 passed (418)`), and a self-check with known limits. `.handover/pbp08-fix1.md`
has the targeted test, typecheck and lint, a self-check per point and known limits.

## Old majors

1. The check read only `services/agents/src` and `eval`, so unlisted calls in `apps/api` and other services passed.
   **Fixed** for what it asked. Evidence: `codeFolders()` (`services/agents/test/cost-map.test.ts:51`) now reads
   `apps/api/src` and every `services/*/src`; `reader.ts` is listed for `PageExtract.fetch` and `finder.extract`,
   `stream.ts` for `SpeechToText.transcribe`, and `services/whatsapp/src/send/transport.ts` is the adapter of
   `WhatsAppSend.send` (`cost-map.ts:153`, `:85`, `:175`, `:190`). Taking any of them out of the map turns the test red
   (tests at lines 441 to 457, all pass). On a scratch copy, an unlisted `await fetch(...)` in `services/agents/src`
   failed the check as it should. What the fix left open is new findings 1 to 3: the real WhatsApp senders are still
   not callers on the map, the widened check does not run when only the newly scanned folders change, and other
   folders and file types are still not read.

## Attack on the fix

On a scratch checkout of oracle/pbp08 (nothing committed) I added 15 made-up unlisted calls and ran
`vitest run test/cost-map.test.ts -t 'every line is true'`. Only the control was caught
(`services/agents/src/x/b1.ts: makes outbound calls ...`). These 14 all passed:
`packages/core/src/x/llm.ts`, `apps/web/app/api/x/route.ts` and `apps/admin/src/x/call.ts` (each `await fetch(...)`);
in `apps/api/src/modules/x/`: `a1.mjs` (fetch), `a2.js` (`model.complete({ task: 'attack.js_task', ... })`), `a3.tsx`
(fetch), `a4.ts` (`const send = fetch; send(url)`), `a5.ts` (`void fetch(url)` and `fetch(url).then(...)`), `a6.ts`
(`require('node:https')`, `import * as h2 from 'node:http2'`), `a7.ts` (`import OpenAI from 'openai'` and
`client.chat.completions.create(...)`), `a8.ts` (`readReply(model, text, s)`, which runs `booking.read_reply`),
`a9.ts` (`const { web } = rt.tilly.tools; web.search(...)`); `apps/api/src/modules/sets/c1.ts` (fetch, in a folder
named `sets`); and `services/notify/src/x/c2.ts` (`sender.send(hash, { kind: 'template', ... })`, the way the
WhatsApp service sends billed templates).

## Main since the base

The two files copied onto a scratch checkout of `origin/main` (5f50a40d): `Tests  25 passed (25)`, so the merge does not
turn the test red. Main added no TypeScript model, paid or outbound call in the scanned folders (checked
`apps/api/src/modules/plans/tilly-pick.ts`, `booking/state-machine.ts`, `booking/rules.ts`, `eval/suites/*`). Main did
add one model call the map cannot see: the rung c reader on our own server in Python (finding 6).

## Findings

1. [major] services/agents/src/guardrails/cost-map.ts:178 The `WhatsAppSend.send` line is not exact and under-prices what it now covers. Its adapter is the WhatsApp service's transport, but the code that sends through it is not on the map: `services/whatsapp/src/send/sender.ts:268` posts every message, and `flows/notify.ts`, `flows/venue.ts`, `flows/poster.ts`, `flows/user.ts`, `people/service.ts` and `gateway.ts` call `sender.send(`; `apps/api/src/modules/whatsapp/runtime.ts:73` and `services/whatsapp/src/gateway.ts:79` build the live `FetchTransport`. The caller check matches `.whatsapp.send(` only, so it finds `services/notify/src/service.ts` by its name and never sees a real sender: a new file that sends a billed template with `sender.send(...)` passes (attack c2). The price is $0.004 a "template message" (utility), but `flows/notify.ts:143` sends a marketing template, which `services/whatsapp/src/cost/rates.ts:31` prices at $0.0248, six times more. Fix: make the caller pattern for this line match the WhatsApp service's send path (`sender.send(` and `transport.request(` with `POST`), list the real callers and the two files that build the live transport, and split the line into utility and marketing template prices (or price it at the marketing rate and say why), read from `rates.ts` by a test.
2. [major] services/agents/test/cost-map.test.ts:51 The widened check does not run when only the newly scanned code changes. It lives in `@tonightly/agents`, but `apps/api` and the other services do not depend on that package, so the repo's lean check (`CLAUDE.md` rule 11: `pnpm turbo run lint typecheck test --filter='...[origin/main]'`) leaves `@tonightly/agents#test` out. Checked with `turbo run test --filter='...[HEAD]' --dry=json` on the scratch copy with changes in `apps/api`, `services/notify` and `packages/core`: the tasks are `api`, `admin`, `core`, `notify` and `web` tests, not `agents`. With CI switched off, a paid call added in `apps/api` or `services/whatsapp` in normal use is never checked. A full `turbo run test` can also replay a cached pass, because the task hash covers only the agents package. The fix hand-over names this as a known limit. Fix: run the check from a place the lean command always reaches (a root script, or one line added to the lean check in `CLAUDE.md` rule 11 and the build brief template, which is Nilay's call), and give the agents `test` task the scanned folders as inputs so a cached pass is not replayed.
3. [minor] services/agents/test/cost-map.test.ts:37 Code the scan does not read: `packages/*`, `apps/web`, `apps/admin`, `apps/mobile` and `apps/site`; any `.js`, `.mjs` or `.tsx` file (line 44), even inside `apps/api/src` (attacks a1, a2, a3); and any folder named `sets`, `fixtures`, `reports` or `recordings` at any depth (attack c1). No paid caller sits there today (apps/web and apps/admin call only our own API), so this is an edge case now. The map header (`cost-map.ts:2`) still says "in the agents code". Fix: read `apps/*/src`, `apps/web/app` and `packages/*/src` too, read `.js`, `.mjs`, `.cjs` and `.tsx`, skip the data folder names only under `services/agents/eval`, and fix the header line.
4. [minor] services/agents/test/cost-map.test.ts:174 Old finding 3, still holds in part. The outbound pattern misses `void fetch(url)`, `fetch(url).then(...)` at the start of a line, `const send = fetch`, `require('node:https')`, `node:http2`, and a provider SDK (`import OpenAI from 'openai'`, `client.chat.completions.create(...)`): attacks a4 to a7 passed. The allow lists are per file, so a second outbound call added to a listed file (`transport.ts`, `server/http.ts`, the two `isIPv6` files) is never seen. Fix: match a bare `fetch` not preceded by `.` or a word character, `require(` and dynamic `import(` of `http`, `http2`, `https`, `net`, `tls`, `dgram`, `undici`, and fail on imports of model SDKs and HTTP client packages (`openai`, `@anthropic-ai/sdk`, `@google/generative-ai`, `axios`, `got`, `ky`, `node-fetch`) outside listed adapters; for the files listed as free because of `isIPv6`, fail if they ever gain a `fetch`.
5. [minor] services/agents/test/cost-map.test.ts:110 The helper scan goes one level deep and matches by name. `readReply` (`services/agents/src/booking/reply.ts:71`) runs the `booking.read_reply` model step through `readReplyByModel`, but its own body has no `.complete(`, so a caller outside the package is not found (attack a8). A paid belt tool reached after destructuring (`const { web } = tools; web.search(...)`) is not found either (attack a9). A same-named local function outside the package is a false hit (named in the fix hand-over). Fix: follow exported helpers that call a model helper until no new name is found; match belt tools by `web.search(` with or without a leading `.tools.`; match helpers only where the file imports them from the agents code.
6. [minor] services/agents/src/guardrails/cost-map.ts:62 Old finding 2, still holds and now matters more: main added the rung c reader, a small open model on our own server (`services/discovery/src/discovery/extract.py`, `LocalModelProvider`, page-capped, zero cost), next to the tier S and L batch reader (`ESTIMATE_MICRO_USD` at line 67, breaker service `discovery_extraction`) and the poster reader. None has a line, and the Python code is not scanned. Fix: add discovery lines (local reader on rung c with its page cap; batch S and L with their estimates and `discovery_extraction`), and a text check that `extract.py` still has those tiers, estimates and service name.
7. [minor] services/agents/test/cost-map.test.ts:150 Old finding 4, still holds: the paid-tool scan finds methods only in an `interface` with members indented two spaces and a closing `}` at the start of a line; a method in a `type X = { ... }`, a class with no interface, a plain function returning `Promise<Costed<...>>` or an indented interface needs no map line. Fix: find every `Promise<Costed<` and fail when it is not inside a method the scan has attributed to a listed paid or free tool.
8. [minor] services/agents/test/cost-map.test.ts:77 Old finding 5, still holds: `callWindow` ends at the first line that is only `})`, so a one-line call runs into the next call and can borrow its `tier` and `maxOutputTokens`. Fix: end the window at the matching closing brace and fail when none is found.
9. [minor] services/agents/src/guardrails/cost-map.ts:92 Old finding 6, still holds: `booking.read_reply` says 500 input tokens but its own comment adds to 510, and `requestSummary` has no length limit in `readReplyByModel` (`reply.ts:84`); `discovery.read_poster` (line 122) does not count the image, so `maxModelCallUsd` under-states a vision call; `MapsTravel.travelMinutes` ($0.005) and `WhatsAppSend.send` ($0.004 and more, see finding 1) sit on rung a, which the header (line 10) defines as "$0". Fix: correct the number and cap or note the summary length, add an image allowance, and either let rung a carry a per-unit tool price in the header or move the two lines.

Things checked and found right: the six model tasks match the `ModelTask` union and the code (tier `small`, output limits 300, 600, 120, 60, 700 and 300); `finder.classify`, `finder.extract` and `review.draft` cost the same as the `limits.ts` step estimates (tested); tool prices equal `TOOL_PRICES`; `pagesPerRequest` equals `MVP_LIMITS`; breakers `tier_s`, `search`, `pages`, `social` and `stt` are real services; no earlier test was weakened (the fix only moved paths to repo-root form and added cases); no secrets, client data, personal data, hard-coded machine paths, workflow or `main` changes in the diff.

## Test runs

On a scratch checkout of oracle/pbp08 (a83326d4), in this cloud session, each in `timeout 900`:
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done (`Done in 7.6s`).
- `pnpm --filter @tonightly/agents exec vitest run test/cost-map.test.ts`: `Test Files  1 passed (1)`, `Tests  25 passed (25)`.
- `pnpm --filter @tonightly/agents typecheck` (`tsc --noEmit`): pass, no errors.
- `pnpm --filter @tonightly/agents lint` (`eslint .`): pass, no errors.
- The same test on a scratch checkout of `origin/main` with the two files copied in: `Tests  25 passed (25)`.
- Not run: the package's full suite (outside this brief's list).

Tests: pass
Verdict: fix needed
