Round: 1
Findings: 13
Blockers: 0
Majors: 1
1. [major] scripts/cost-map-check.mjs:27 A passing run fails when `FORCE_COLOR` is set. Vitest then prints `Tests` and `54 passed` with colour codes between them, so `/Tests\s+\d+ passed/` does not match, and the new rule "exit 0 without passed tests is a failure" fires. Proof: `FORCE_COLOR=1 node scripts/cost-map-check.mjs` prints `Tests 54 passed (54)` and then `cost-map-check: the run exited 0 but did not report passed tests; treating it as a failure`, exit 1. The five wiring tests (apps/api, notify, payments, trust, whatsapp) pass their own environment to this script. Any run that sets `FORCE_COLOR` fails them on good code: CI often sets it, and turbo may set it when it runs in a terminal. I could not check turbo here, because its binary would not start in this container. If turbo does set it, the lean command fails on every change to those five packages, and this becomes a blocker. Fix: set `NO_COLOR=1` and `FORCE_COLOR=0` in the child env, or strip colour codes before the match, or use vitest's JSON reporter. Add a test with a coloured summary line.
2. [minor] scripts/cost-map-check.mjs:21-31 The script's new pass and fail rules (could not start; exit 0 with no passed tests) have no test. The fix brief's "Done when" asks for a test for each fix. Fix: move the decision into a small exported function and test it on sample outputs (plain, coloured, all skipped, failed).
3. [minor] services/agents/test/cost-map.test.ts:114 `callWindow` skips quoted text but not comments. An apostrophe in a comment inside a model call (`// don't change the tier`) starts a fake string. The check then reports `a model call has no closing brace the check can find` on harmless code, or the window runs on into the next call. Probe confirmed the false failure. Fix: skip `//` and `/* */` comments in `callWindow` as well as strings.
4. [minor] services/agents/test/cost-map.test.ts:282-284 `withoutComments` does not know about strings. A string with `/*` in it, such as a glob `'apps/*/src'`, removes all code up to the next `*/`, so a `fetch(u)` between the glob and a later doc comment is not seen. A string holding ` // ` removes the rest of its line, and any fetch on that line with it. Both were confirmed by probe: an unlisted fetch passes. Fix: skip quoted text before stripping comments, as `callWindow` does.
5. [minor] services/agents/test/cost-map.test.ts:315 `hasBareFetchCall` reads a `fetch(u)` at a line start followed by `:` as a method declaration. A ternary written with the operators at the line ends (`c ?\n  fetch(u) :\n  c`) therefore passes as no call (probe confirmed). Fix: treat the text as a declaration only inside a class or interface body, or when the line before ends in `{`, `;` or `}`.
6. [minor] services/agents/test/cost-map.test.ts:331-343 Some WhatsApp sends still pass (probe confirmed): the sender kept under a short name (`const s = ctx.sender; s.send(`), a bound or bracket send (`ctx.sender.send.bind(`, `ctx.sender['send'](`), a namespace import (`new wa.FetchTransport(`) and `.whatsapp?.send(`. The patterns also catch harmless code: any `*Sender.send(` or `*Transport.request(` (say `mailSender.send(` in notify) is reported as a paid WhatsApp call. Fix: add `\.FetchTransport\b` and optional chaining to the belt pattern, and name the file in a clearer message ("looks like a WhatsApp send").
7. [minor] services/agents/test/cost-map.test.ts:265-279 The outbound pattern misses `new WebSocket(` (built into Node 22) and the `twilio`, `@google/genai` (the current Google SDK name), `ai` and `@ai-sdk/*` packages (probe confirmed). It also fails harmless code: a `(f: typeof fetch)` parameter type, `import type { X } from 'openai'`, and a type query such as `import('./x').Y`. Fix: leave out `typeof fetch`, `import type` and `import(` in type positions, and add the missing names.
8. [minor] services/agents/test/cost-map.test.ts:200, 415-416 Some ways of reaching a model step or paid tool still pass (probe confirmed): an aliased helper import (`import { extractFromText as ex }`), a renamed destructure (`const { web: w } = tools; w.search(`), a plain assignment (`const web = this.d.tools.web; web.search(`) and optional chaining (`tools?.web?.search(`). The hand-over names the cross-file factory gap, but not these. Fix: follow `as` aliases in imports, match `= <x>.tools.web` and `?.`, or name them as left.
9. [minor] services/agents/test/cost-map.test.ts:238-249 `unattributedCosted` matches a method by its bare name. A brand-new paid class, or an interface indented by four spaces, therefore passes if its method is called `search`, `fetch`, `send` or `transcribe` (probe confirmed), and those are the most likely names for a paid tool. The network check catches it in the wired folders, but nothing catches it in `apps/web`, `apps/mobile` or `packages/*`. An exported arrow function gives the confusing message `async returns a cost`. Fix: match `Class.method` through `implements <ListedInterface>`, and take the name from `const <name> =` for arrows.
10. [minor] services/agents/src/guardrails/cost-map.ts:318 `apps/api/src/lib/providers.ts` is now listed as a free network file. It is also where `SmsProvider` lives, and the real paid SMS adapter will go there (no SMS account yet, plan/00 accounts #12). Files are allowed whole, so a paid SMS send added there would now pass. On `main`, a plain `await fetch(` there would have been caught. The reason given is also incomplete: the file lists objects as well, and it fetches the Google and Apple key sets through `jose`. Fix: move `SupabaseStorage` into its own file and list that file, or give `SmsProvider` a line in the map.
11. [minor] services/agents/test/cost-map.test.ts:802-803 The Python scan misses `from urllib import request`, `import urllib`, `from http import client`, `urllib3`, `asyncio.open_connection`, `websockets` and `boto3`. The provider check catches only classes whose names end in `Provider`. Python outside `services/*` (for example `scripts/`) is not read. Fix: widen `PY_NETWORK` to these forms, or name the limit.
12. [low] services/agents/src/guardrails/cost-map.ts:171, 182 The batch reader line and the `extract.py` reason describe a "hosted batch". No paid batch provider exists in the code: `provider_from_env` returns none ("no paid model provider is built yet"), and `extract.py` connects only to our own server. Fix: say in the line that it is a planning line for a provider not yet built.
13. [low] services/agents/test/cost-map.test.ts:923-930 The loop in "reads outbound calls in .js, .mjs and .tsx files too" adds the files directly, so it would pass without the change; only the `CODE_FILE` checks guard the change. "reads the real code with no unattributed cost method" (line 999) repeats the main check. Fix: walk a temporary folder that holds an `.mjs` file, and drop the repeated test.
Tests: pass
Verdict: fix needed

## Was round 1 earned

Yes. The fix brief's "Done when" is there: every finding fixed with its test, or named with why not. The builder pasted the test summary lines and gave a self-check and known limits. Gap: finding 10's hardening has no test (finding 2 above).

## The ten fix findings

1. Discovery lines: fixed. `ESTIMATE_MICRO_USD` S 300 and L 6,000, `SERVICE = "discovery_extraction"`, `LOCAL_MAX_PAGES` 500 and `LOCAL_MAX_PAGE_SECONDS` 300 all match `extract.py` and `budget.py`. Python is scanned, with the gaps in findings 11 and 12.
2. Numbers and rung a: fixed. 160 + 250 + 100 = 510 is right. The image is counted in `maxModelCallUsd`, and the rung a header is updated. No cap on `requestSummary`: the reason (`reply.ts` is outside the file list) holds.
3. WhatsApp patterns: fixed in part. See finding 6.
4. Lean command for a new package: not done. The reason holds: it needs `CLAUDE.md` rule 11 and is Nilay's call.
5. Scan scope: fixed for model and tool calls. Other apps and `packages/*` are not scanned for outbound calls. The reason (client apps call our own API) holds, and it is named.
6. Outbound pattern: fixed in part. See findings 4, 5, 7 and 10. The reason for keeping per-file allow lists holds, and it is named.
7. Helper scan: fixed in part. The cross-file reason holds. The alias and assignment gaps are not named (finding 8).
8. Costed methods: fixed, but by method name only (finding 9).
9. Call window: fixed. The comment gap is finding 3.
10. Check script: hardened, but with a false-failure regression (finding 1) and no test (finding 2). Moving the script was not done; the reason (the five wiring tests are outside the file list) holds.

## Tests run (reviewer, all wrapped in `timeout 900`)

- Install: `pnpm install --frozen-lockfile` added every package. It then exited 1 only because the esbuild and sharp build scripts were not approved; the tests ran without them.
- `vitest run test/cost-map.test.ts` in `services/agents`: `Tests  54 passed (54)`.
- `tsc --noEmit` in `services/agents`: clean.
- `eslint src/guardrails/cost-map.ts test/cost-map.test.ts`: clean.
- `node scripts/cost-map-check.mjs`: `Tests  54 passed (54)`, exit 0.
- The five wiring tests: `npx vitest run test/cost-map.test.ts` from the root picked up all six `cost-map.test.ts` files, `Test Files 6 passed (6)`, `Tests 59 passed (59)`. The notify wiring test also passes under a pseudo-terminal.
- Bad run: with a temporary unlisted `fetch` file in `services/notify/src`, the script exits 1 with the right message (4 failed, 50 passed). The file was deleted afterwards.
- `FORCE_COLOR=1 node scripts/cost-map-check.mjs`: exit 1 on a passing run (finding 1).
- turbo: `turbo run test --filter=@tonightly/trust` could not start a task in this container ("Exec format error"). Not run.
- No database tests apply to this diff.
- Probes: throw-away `checkCostMap` calls in a temporary test file, deleted afterwards. Each finding above that says "probe confirmed" comes from these.

## Repo rules

No personal data, secrets or hard-coded machine paths. The names `@anthropic-ai/sdk` and `anthropic` appear only as package names the scan looks for, not as credit. Only the listed files changed. The builder used Sonnet at medium effort for small fixes, as rule 4 allows.
