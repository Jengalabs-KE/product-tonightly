# plg3n1-chkk hand-over (targeted check 3: walk-in notification id fix)

Status: finished
Model: Opus 5.5 (opus), effort high
Branch: oracle/plg3n1-chkk-a1 (server part; committed, not pushed)
Report: `.review/plg3n1-c3.md`

## Founder said

Nothing was said in this session.

## Result

- Check: 3. Fixed: 1. Still open: 0. Tests: pass.
- The fixk change is right. The walk-in timer (K13) now writes `plan_walkin_offer` in both the "already sent" check
  and the insert (`apps/api/src/modules/plans/timers.ts:155,157`). The shared list, catalogue, words and tests all use
  that id. No SQL, WhatsApp, mobile or web code names either id. `plan_walk_in` is left only in two tests that check
  the old id stays unknown.
- Old rows: `plan_walk_in` never reached `main`, so no deployed database holds one. In a developer database, notify
  marks such a row `failed` once and never sends it, so nothing can be sent twice.
- Only the walk-in row changed in the catalogue (`later` removed). `night_home_safe` is still `whatsapp: "never"`.
- Without `later`, the row stays in-app only, takes no cap slot, and is live only in `locked` and `booking`. Removing
  `later` changes one other thing: the settings screen now has a "Walk-in places" switch (finding 2, low).
- Two low findings, neither caused by fixk: (1) the walk-in row links to `/plan/<id>/walk-in`, and neither app has
  that screen yet; (2) the new settings switch.

## Tests (through the heavy-test gate, own database `plg3n1_chkk`, dropped afterwards)

- API WhatsApp offline tests: 4 files passed, 29 tests passed (with `PEOPLE_TEST_PG_URL` set; without it, 20 passed
  and 9 skipped).
- `plans-timers.test.ts` and `plans-lifecycle.test.ts` (`TEST_DB_REUSE=1`): 2 files passed, 40 tests passed. The
  "Let Tilly pick" order fault did not show up.
- `pnpm --filter @tonightly/notify test`: 11 files passed, 220 tests passed (phone-link and api-written-types ran).
- `pnpm turbo run typecheck lint --filter=@tonightly/api --filter=@tonightly/notify`: 7 of 7 tasks passed.

## Progress

- Step 0: hand-over started (6922ded7).
- Step 1: the Needs were all there: `oracle/plg3n1` at 2def682c, `.handover/plg3n1-fixk.md`, and a database built
  for this session.
- Step 2: review written and committed before any test run (2db117b1).
- Step 3: tests run; report finished (ab13a01c).
- Step 4: this hand-over.
