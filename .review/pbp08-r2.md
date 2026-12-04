Round: 2
Findings: 3
Blockers: 0
Majors: 0

Reviewed: `.review/pbp08-r1.md`, `.handover/pbp08-fix2.md`, `.handover/pbp08-rev2.md`, and only the fix diff
`git diff 1d559eab..origin/oracle/pbp08` (tip 753a1ff2; 10 files). Main was 7cc048bb.

## The two majors from round 1

1. Major 1 (`WhatsAppSend.send`): **fixed.** All ten files that send through the WhatsApp service are on the line
   (`cost-map.ts:180`), and a grep of `apps/api/src` and `services/*/src` finds no other file with `sender.send(`,
   `transport.request(`, `new FetchTransport(` or `.whatsapp.send(`. The line is found by all four patterns
   (`cost-map.test.ts:182`). It is priced at the marketing rate, 0.0248, with utility 0.004 beside it, and a test reads
   both numbers from `services/whatsapp/src/cost/rates.ts` as text. The changed price assertion is not a weakening: the
   old `unitUsd = TOOL_PRICES.whatsappTemplate` now holds for `unitUsdByCategory.utility`, `unitUsd` must equal the
   dearest category, and the rates.ts test is new on top. Round 1's attack c2 (a new file sending a template with
   `sender.send(...)`) now fails the check. Some renamed or reshaped calls still pass: finding 1.
2. Major 2 (the check did not run in the lean path): **fixed** for every package that has code today. A change only in
   `services/payments/src` selects `@tonightly/payments#test` under
   `turbo run lint typecheck test --filter='...[HEAD]' --dry=json` (fix2 showed the same for `apps/api`,
   `services/whatsapp` and `services/notify`). Each wiring test runs the agents check in a child process and fails when
   it fails: with unlisted senders in the tree, `@tonightly/whatsapp-gateway`'s wiring test went red (`1 failed`).
   The script passes on vitest's exit code; vitest exits 1 when no test file is found (no `passWithNoTests` in the
   agents config); a missing vitest makes `require.resolve` throw (exit 1); the agents test does not call the script,
   so there is no recursion. Cache: the `@tonightly/agents#test` hash is `d05279e1a001bb85` on a clean tree and
   `a8a50696b99dfb88` with a new `services/*/src` file, so a cached pass is not replayed. The named limit and one more
   gap of the same kind are findings 2 and 3.

## Attack on the fix

On this checkout, untracked files only, all removed afterwards; `vitest run test/cost-map.test.ts -t 'every line is true'`:
- Caught: the control (`ctx.sender.send(h, { type: 'template', ... })` in `services/notify/src`) and
  `d.transport.request(` over several lines with `method: "POST"` in double quotes.
- Not caught: `d.transport.request({ path: 'x/messages', method: 'POST', body })` (options in another order);
  `const out = ctx.sender; await out.send(...)`; `ctx.waSender.send(...)`; `ctx.sender` then `.send(` on the next line;
  `ctx.sender?.send(...)`; `import { FetchTransport as Live } ...; new Live(url, token)`; `new FetchTransport (url, token)`
  (space before the bracket); `t.request({ method, path, body })` with `const method = 'POST'`.

Lean command, dry run, one change at a time, each undone:
- A new package `services/zzprobe` (package.json and `src/index.ts` with `await fetch(url)`, plus the importer line
  pnpm added to the lockfile) selects only `@tonightly/zzprobe#test`. The check does not run.
- A change only to `scripts/cost-map-check.mjs` selects no test task at all.

On a scratch worktree of `origin/main` (7cc048bb) with the fix files copied in: `Tests  35 passed (35)`, so main's new
code (booking state machine, rules, notify templates) adds no unlisted call.

## Findings

1. [minor] services/agents/test/cost-map.test.ts:182 The WhatsApp patterns match text shapes, so a billed send written a little differently passes: `transport.request({ path, method: 'POST' })` with `method` not first, a renamed or optional sender (`out.send(`, `waSender.send(`, `sender?.send(`, `sender` and `.send(` on two lines), an aliased or spaced `FetchTransport`, and a `method` held in a variable. All ten real senders use `ctx.sender.send(`, and new flows would copy that, so this is an edge case like round 1's finding 4. Fix: match `\.send\(` on anything typed or named as the WhatsApp `Sender` and `\?\.` forms, allow whitespace and newlines before `.send(` and `(`, match `transport.request(` with `POST` anywhere inside the call's braces, and find `FetchTransport` by its import (including `as` aliases) rather than by `new FetchTransport(`.
2. [minor] services/agents/test/cost-map.test.ts:371 The limit fix2 names, confirmed: a brand-new service package, added on its own, is not checked by the lean command, even with its lockfile line (dry run selects only its own test). The paid call is not lost: the next run of the agents package or any wired package fails, but on someone else's branch, and only after merge. Wiring cannot reach it, because `...[ref]` selects changed packages and their dependents, never an unrelated checker. Fix (Nilay's call): add the check to the lean command in `CLAUDE.md` rule 11 and the build brief template (`pnpm --filter @tonightly/agents exec vitest run test/cost-map.test.ts`), or require a `test/cost-map.test.ts` in any new service's template.
3. [minor] scripts/cost-map-check.mjs:1 A change only to this script runs no test under the lean command (dry run selects nothing), because the script sits outside every package. An edit that breaks it (for example one that always exits 0) lands unchecked, and from then on every wiring test passes without checking; only the agents package's own run still checks. The `turbo.json` inputs make the wired tasks re-run under a full run, but the lean command never picks them. Fix: move the script into the agents package (for example `services/agents/scripts/cost-map-check.mjs`, and point the five wiring tests there), and add a separate agents test file that runs the script once on the real tree (exit 0) and once with a made-up failing case (exit not 0), so a change to it runs the agents test and its dependents.

Things checked and found right: the fix changes only the map line, the check, the wiring and `turbo.json`, which is what
the two majors asked; the 25 earlier test cases are unchanged (the only changed assertion is the WhatsApp price, above);
`unitUsd` and `unitUsdByCategory` are read only by the test, so raising the price changes no runtime behaviour; the
`turbo.json` per-package `test` entries keep `dependsOn: ["^build"]` like the generic `test` task, which has no other
keys, so nothing is lost; no secrets, client data, personal data or hard-coded machine paths (the scripts resolve paths
from `import.meta.url`); no workflow, `CLAUDE.md` or `main` change. Round 1's minors 3 to 9 are not made worse.

## Test runs

In this cloud session, each in `timeout 900`:
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done (`Done in 7.2s`).
- `pnpm --filter @tonightly/agents exec vitest run test/cost-map.test.ts`: `Test Files  1 passed (1)`, `Tests  35 passed (35)`.
- `pnpm --filter @tonightly/whatsapp-gateway exec vitest run test/cost-map.test.ts`: `Tests  1 passed (1)`.
- `pnpm --filter @tonightly/notify exec vitest run test/cost-map.test.ts`: `Tests  1 passed (1)`.
- `pnpm --filter @tonightly/payments exec vitest run test/cost-map.test.ts`: `Tests  1 passed (1)`.
- `pnpm --filter @tonightly/trust exec vitest run test/cost-map.test.ts`: `Tests  1 passed (1)`.
- `apps/api/test/cost-map.test.ts`: **ran**, with `TEST_DB_REUSE=1` so the global setup skips building the test database
  (the test itself needs no database): `Tests  1 passed (1)`. It did not run under the normal api config, which needs
  Docker and the test database.
- `pnpm --filter @tonightly/agents typecheck` (`tsc --noEmit`) and `lint` (`eslint .`): pass, no errors.
- The agents check on a scratch worktree of `origin/main` with the fix files: `Tests  35 passed (35)`.
- Not run: any full package suite, the api suite with the database, any CI.

Tests: pass
Verdict: minors only
