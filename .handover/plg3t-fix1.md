Status: finished
Model and effort I ran as: Sonnet, medium
What I did: The code was right and the old test expectation was out of date. Tilly's pick is a shape D plan locked at share, so it arms K4, K13 and K22.
I updated the "Let Tilly pick" test: sorted kinds, expects all three, and checks due times (walkin_offer = table - 2h, plan_expire = table + 48h).
Rule quoted: K4 on shape D; K13 "2 hours before the table, only from locked or booking"; K22 "48 hours after the table time". Plan gives Tilly's pick no exemption (plan/12: "'Let Tilly pick' makes an RSVP plan (shape D)").
Files changed: apps/api/test/contract/plans-lifecycle.test.ts (test only; no source change)
Wiring files touched: none
Tests run and result:
- `pnpm run typecheck` (apps/api): pass (after building packages/geo and packages/huddle-engine)
- `pnpm run lint` (apps/api): pass
- vitest plans-lifecycle: pending (server). Here all 22 tests fail at sign-in in test setup (no usable Postgres/Docker daemon in this container), so my edit is not run. The plans, plan-rules and ask tests were not run.
Self-check against the brief:
- Tilly's pick arms the shape D timers with due times: test edited; typechecks; DB run pending (server)
- Test name states the rule: the comment states K4/K13/K22 on a shape D plan locked at share; the test title is unchanged (the title already says "locked shape D plan")
- No other test changed: only that one assertion block changed
- Lint and typecheck: pass
Known limits: DB tests not run here. The walk-in assertion assumes the table is more than 2 hours away (tomorrowEvening is always about a day out).
What is left or risky: Run `TEST_DB_REUSE=1 pnpm exec vitest run test/contract/plans test/contract/plan-rules.test.ts src/modules/ask/test` in apps/api on the server.

## Founder said
nothing
