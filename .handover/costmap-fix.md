# costmap-fix

Status: finished

Model and effort: sonnet, effort medium (as set by the brief).

## What changed

Main (098a9d0b7) failed the cost map check: `services/gmaps/tonightly_gmaps/reader.py` opens
outbound connections and was not listed. Added one entry to `PYTHON_NETWORK_FILES` in
`services/agents/src/guardrails/cost-map.ts`: our own headless browser on public pages and
robots.txt, no proxy or paid API, no fee, source ships paused. No test changed. No source switched on.

## Tests run

Before the change, `node scripts/cost-map-check.mjs`:

    Test Files  1 failed (1)
         Tests  1 failed | 53 passed (54)

After, `node scripts/cost-map-check.mjs` (runs `services/agents/test/cost-map.test.ts`):

    Test Files  1 passed (1)
         Tests  54 passed (54)

After, `vitest run test/cost-map.test.ts` in `services/whatsapp` (the named failing test):

    Test Files  1 passed (1)
         Tests  1 passed (1)

`lint` and `typecheck` for `@tonightly/agents` ran with no errors. Full suite not run, per the brief.

## Done when

- Main checked first: it did not pass.
- Entry added, truthfully, test strictness unchanged: done.
- No source switched on: done.
- The named test passes: done.

## Known limits

- "No fee" means no paid service is called. Google's terms forbid this reading; the owner's
  decision and the gate are recorded in `services/gmaps/README.md`.

## What is left

- The merge session tests the merged result and lands the branch.
