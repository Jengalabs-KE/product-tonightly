# pvai: agent minors (STT minimum, retry cost, opt-out patterns, settle error)

Status: finished

Model: sonnet. Effort: medium.

## Branch name, please check
The session was given `claude/standin-host-billing-cap-f6e8h4`, and I pushed only there.
CLAUDE.md (decision 146) says a branch name must not name the AI vendor. Rename it when you land it.

## What changed
All four findings were still true on `main` (f4032ee60). One commit each.

1. **Speech-to-text minimum** (`ask/stream.ts`, `ask/runtime.ts`): the booking before the call, and the
   cost written to the run, now count at least `TILLY_STT_MIN_SECONDS`.
2. **Retries** (`model/openai-compat.ts`): the adapter now sends one request unless `retries` is given.
   Each paid step books one call, so each request is now booked. The bake-off asks for 2 retries
   (free hosts, priced at 0). The free-host chain already used 0.
3. **Opt-outs** (`isOptedOut` in `ask/runtime.ts`): plain-text comparison, no `LIKE`. This also closes a
   case worse than STATUS.md says: a backslash in an opted-out URL made the address **readable**.
4. **Settle error** (`ask/paid.ts`): the step's own error is thrown first. Both settles run even if one
   fails, and a failed settle is logged ("spend not settled").

### Shared files touched
- `services/agents/src/index.ts`: also exports `sttCost`.
- `services/agents/eval/bakeoff/compare.ts`: one line, `retries: 2`.
- `apps/api/src/modules/ask/runtime.ts`: `AskRuntime` gains `sttMinSeconds` and `log`.

## Tests run (only the changed files and those beside them)
Each new test failed before its fix.

- API, `npx vitest run --config src/modules/ask/vitest.config.ts settle-error stt-minimum retry-budget optout-signs ask.test level1 going-out tilly-picks`
  (local database):
  `Test Files  1 failed | 8 passed (9)` / `Tests  1 failed | 67 passed (68)`
- The one failure is `level1.test.ts`, "with every free host at its limit ...". It fails the same way on
  untouched `main` (f4032ee60): `Tests  1 failed | 16 passed (17)`. Likely cause, not proven: "pizza in
  Kileleshwa" is now read by the rules, so no host is called.
- Agents, `openai-compat chain-config-trim fallback-chain model index bakeoff/hosts bakeoff/bakeoff`:
  `Test Files  7 passed (7)` / `Tests  111 passed (111)`
- Agents, `live cost-map no-personal-data`: `Test Files  3 passed (3)` / `Tests  112 passed (112)`
- `tsc --noEmit` clean in `apps/api` and `services/agents`; eslint clean on what changed.
- The full suite was not run.

## Done when
- A stand-in host that fails twice then answers is charged for what it bills: yes. Three steps make
  three requests; each failure books its worst case and the answer books its real cost
  (`retry-budget.test.ts`).
- The cap holds: yes. The fourth step is refused and the host is not called (same test).
- The first error is the one shown: yes. The first step shows the first 503, and a settle error no
  longer replaces the step's error (`settle-error.test.ts`).

## Needed from others (files I was told not to touch)
- `services/agents/src/finder/router.ts`, `private async paidStep` (line 511): same settle fault as
  item 4. Its `finally` can replace the step's error, and a failed breaker settle skips the month
  settle. Copy the shape now in `ask/paid.ts`.
- `extract.ts`, `explore.ts`, booking agent: nothing needed.

## Known limits
- With one paid OpenAI-compatible host, a passing 429 or 5xx is no longer retried. The finder reads the
  Ask by rules instead. To bring retries back, the estimates must book every attempt first.
- The database functions `private.optout_violations()` (nightly check) and its takedown neighbours still
  match opt-outs with `ilike '%' || pattern || '%'`. A backslash there can miss a match in the report.
  It needs a new migration; I did not add one.
- URL opt-outs still ignore letter case. This can only block more, never less.
- A host that rounds seconds up above the minimum is not modelled.

## STATUS.md line (for the merge session)
pvai: the STT booking counts the host's minimum seconds; the model adapter no longer retries behind one
booked call; opt-out matching is plain text (a backslash could let an opted-out URL be read); `paidStep`
in `ask/paid.ts` keeps the step's own error. Left: the same settle fault in `finder/router.ts`, and
`ilike` in the nightly opt-out check.

## What is left
The two items under "Needed from others" and "Known limits" (router settle, `ilike` in the database),
and the failing `level1` test on `main`.
