# Review: plcmap, round 1

Round: 1
Findings: 0
Blockers: 0
Majors: 0
Tests: pass
Verdict: clean

Reviewer: a fresh session that did not write this code. Model: opus. Effort: high.
Reviewed: `git diff 2892e54c 73cecfea` (tip of `origin/oracle/plcmap`), 4 December 2026.

## Was round 1 earned?

Yes.

- The builder's brief is not in the repo, so I could not read its definition of done. The hand-over
  `.handover/plcmap-fix1.md` has a self-check that names one test per brief line, and each named test
  exists in the diff.
- The builder reproduced the failure first ("1 failed, 34 passed", the `apps/api/src/lib/http.ts` line).
- The builder ran and reported: both cost-map tests, the full agents and notify suites, the api
  `guest-site-ip` and cost-map tests, agents typecheck and lint. It gave pass counts, not full logs.
- That covers what this change can affect. The new regex lives only in the test file. The changed
  `FREE_NETWORK_FILES` is read only by `networkFiles()`, and only the cost-map test calls that.
- Known limits are written down: `require()` and `import()` are not seen; `import type`,
  `import net, { isIP }` and `export { isIP } from` still count.

## Done-when lines

1. **Narrow change.** Pass. Three files differ from 2892e54c: the hand-over, the cost-map test
   (one regex, one helper, two call sites switched to the helper, three tests) and `cost-map.ts`
   (two entries removed, one comment sentence added). Nothing else.
2. **Real net use still counts.** Pass. The new tests pass. My own 41 cases are listed below. Every
   real connection form still counts. The one surprise comes from an older gap in `NETWORK`, not
   from this change.
3. **An isIP import does not hide a fetch.** Pass. The new test passes. My own cases also pass:
   isIP plus `await fetch` on the same line, `=> fetch`, `fetchImpl`, `node:https`, `undici`,
   `node:tls`.
4. **http.ts.** Pass. `git diff --stat 2892e54c origin/oracle/plcmap -- apps` prints nothing.
   `cost-map.ts` has no `lib/http.ts`. Matches for `limits.ts` are only comments about
   `finder/limits.ts` and `stepEstimates`.
5. **Removing the two free entries is right.** Pass. `apps/api/src/lib/limits.ts` and
   `apps/api/src/modules/takes/shared.ts` import only `isIPv6` from `node:net`. They have no
   `fetch` and no other network import. If the entries had stayed, the second check would have
   failed with "lists adapter ... but it makes no outbound call", so removing them was required.
   `git grep FREE_NETWORK_FILES` finds only `cost-map.ts` (the definition, `networkFiles()` and one
   comment). `scripts/cost-map-check.mjs` only runs the agents cost-map test. It has no list of
   its own. The cost-map tests in api, notify, payments, trust and whatsapp all call that script.
   `turbo.json` lists both `cost-map.ts` and `test/cost-map.test.ts` as inputs to those tests, so
   the change also re-runs them.
6. **Both cost-map tests pass.** Pass (output below).
7. **No secrets, no machine paths, no change to main.** Pass. The test cases use `example.invalid`
   and made-up paths. No `/Users/` or `/home/` paths. The branch is `oracle/plcmap`.

Other importers of `node:net`, checked against the code:
- `apps/api/src/lib/http.ts`, `limits.ts`, `takes/shared.ts`: each has one `isIP` or `isIPv6`
  import, stripped as intended.
- `services/agents/src/live/page-reader.ts`: still matches through `fetchImpl` (lines 41, 326,
  339), so it stays a listed adapter that makes calls.
- `services/agents/test/rules-share.test.ts` (`import net`) and
  `services/whatsapp/test/http.test.ts` (`import type`) are test files. The cost-map test passes
  with them in the repo.

## My attacks on the regex

Scratch script, not committed. It pulls `NETWORK` and `ADDRESS_ONLY_NET_IMPORT` straight from the
test file and runs `NETWORK.test(text.replace(ADDRESS_ONLY_NET_IMPORT, ''))`, which is
`makesOutboundCalls`. 41 cases; 40 matched my expectation.

Still counted as outbound (correct):
- `import { connect as isIP }`
- `import { type isIP }`, `import type { isIP }`
- a block comment or line comment inside the braces
- `import net, { isIP }`, `import * as net`, `export { isIP } from`
- `isIPx`, `isIPv4Foo`, `SocketAddress`, `BlockList`, a string-name import, a non-ASCII alias
- two imports on one line where the second is `connect`
- a commented-out isIP import followed by a real `connect` import
- a dangling `from 'node:net' + x;` across two statements
- the removal joining `x(` with `fetch(` (this adds a match; it never hides one)
- an isIP import followed by `fetch`, `fetchImpl`, `https`, `undici`, `tls` or `dgram`

Not counted (correct, address checkers only):
- `import { isIP as connect }`
- `import { isIP as fetchImpl }` when the name is not used afterwards
- no spaces at all (`import{isIP}from'node:net'`)
- a trailing comma
- several aliases
- a `$` alias
- two isIP-only imports in one file (the `g` flag strips both)
- the import text inside a string

Why removal cannot hide real code: the stripped text holds only `import`, braces, the three
names, `as` aliases, commas, whitespace, `from`, the quoted `net`/`node:net` and an optional `;`.
No other `NETWORK` pattern can need any of those characters. The `\b` before `import` means the
character before the import is never a word character, so joining the text on either side cannot
break a `\b` in a later match.

The one differing case comes from an older gap, not from this change. `import{isIP,connect}from'node:net'`
(no space after `from`) is not counted. The cause is the old `NETWORK` pattern: it needs a space
after `from`, so `import{connect}from'node:net'` was missed at 2892e54c too (checked against the
base file). Formatted code always has the space. I do not count it as a finding of this round.

Older gaps, outside this change and not counted: `require('node:net')`, `import('node:net')`,
side-effect `import 'node:net'`, and `from'x'` with no space. If Nilay wants them closed, that is
a separate task.

## Tests run

`pnpm install --frozen-lockfile` printed "Ignored build scripts: esbuild@0.25.12, esbuild@0.27.7,
esbuild@0.28.2, sharp@0.34.5" and exited 1. `node_modules` was in place and every run below worked.
Nothing needed building.

- `timeout 900 pnpm --filter ./services/agents exec vitest run test/cost-map.test.ts`: Test Files 1 passed (1), Tests 38 passed (38).
- `timeout 900 pnpm --filter ./services/notify exec vitest run test/cost-map.test.ts`: Test Files 1 passed (1), Tests 1 passed (1).
- `timeout 900 pnpm --filter ./services/agents typecheck`: `tsc --noEmit`, exit 0, no errors.
- `timeout 900 pnpm --filter ./services/agents lint`: `eslint .`, exit 0, no problems.

I did not run the whole repository's suite or any GitHub Actions.
