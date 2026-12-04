Status: finished
Model and effort I ran as: sonnet, medium
What I did: Added a scanner step in the agents cost-map test that removes an address-checker-only import (isIP/isIPv4/isIPv6 from net or node:net) before the network match; real node:net use still counts.
Added 3 test cases (isIP-only is clean; connect/createConnection/Socket/default/namespace/mixed/export-from still reported; isIP import plus fetch still reported). Removed the two stale FREE_NETWORK_FILES entries and added a one-line comment.
Reproduced first: agents test failed with "apps/api/src/lib/http.ts: makes outbound calls and is not a listed adapter in the cost map" (1 failed, 34 passed).
Files changed: services/agents/test/cost-map.test.ts, services/agents/src/guardrails/cost-map.ts, .handover/plcmap-fix1.md
Wiring files touched: services/agents/src/guardrails/cost-map.ts (FREE_NETWORK_FILES, comment)
Tests run and result:
- agents exec vitest run test/cost-map.test.ts: pass, Tests 38 passed (38)
- notify exec vitest run test/cost-map.test.ts: pass, Tests 1 passed (1)
- agents test: pass, Test Files 23 passed, Tests 1708 passed (1708)
- notify test: pass, Test Files 11 passed, Tests 220 passed (220)
- TEST_DB_REUSE=1 api vitest run test/guest-site-ip.test.ts test/cost-map.test.ts: pass, Test Files 2 passed, Tests 6 passed (6)
- agents typecheck: pass (tsc --noEmit, no output); agents lint: pass (eslint ., no output)
Note: `pnpm install --frozen-lockfile` printed "Ignored build scripts" (esbuild, sharp) and exited non-zero, but node_modules was in place and all tests ran.
Self-check against the brief:
- Both cost-map tests pass: output above.
- isIP-only import not outbound: new test "does not read an address-checker-only import..." (isIP, isIPv4, isIPv6, alias, multi-line, quotes, no semicolon).
- connect/createConnection/default/namespace/mixed still outbound: new test "still reads real node:net use..." (also Socket, export-from, separate isIP + connect imports).
- isIP-only import does not hide a fetch: new test, same file with fetch is reported.
- Two stale entries gone; http.ts unchanged and listed nowhere: real-code test passes (it would fail on the second check if they remained); only the files above differ from the base.
- api cost-map and guest-site-ip pass: output above.
- Agents and notify unit tests pass: output above.
Known limits: The pattern does not see require() or import() of node:net, as before. Only static `import { ... } from` is stripped; `import type`, `import net, { isIP }` and `export { isIP } from` still count (safe side). page-reader.ts still matches through fetchImpl (the real-code test passes with it listed).
What is left or risky: nothing

## Founder said
nothing
