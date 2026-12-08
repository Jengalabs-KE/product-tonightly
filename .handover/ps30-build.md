Status: finished
Model and effort I ran as: opus, medium

What I did: Staff (ops and founder) can raise or lift a "warn" or "hide" advisory per area for 1 to 14 Nairobi days on a new admin screen, with an audit row each time. Every suggestion path in the API (search, feeds, events list, Tilly's Ask, Tilly's picks, Let Tilly pick) now leaves hidden areas out or adds the staff message, at the outing's time, read fresh on every request; `GET /advisories` lists them. Method doc, protest-day eval Ask, unit tests and database tests are written.

Files changed:
- docs/product/25-area-advisory.md (new: the method)
- apps/api/src/modules/advisory/rules.ts, store.ts, apply.ts, routes.ts, vitest.config.ts (new)
- apps/api/src/modules/advisory/test/fake.ts, rules.test.ts, paths.test.ts, tilly.test.ts (new)
- apps/api/src/modules/places/discovery.ts (search and feeds: about 8 lines)
- apps/api/src/modules/places/routes.ts (events list: 5 lines)
- apps/api/src/modules/ask/catalog.ts (Ask: about 20 lines; logic stays in modules/advisory)
- apps/api/src/modules/ask/suggest.ts (Tilly's picks: about 12 lines)
- apps/api/src/modules/plans/tilly-pick.ts (Let Tilly pick and its confirm: about 10 lines)
- apps/api/test/contract/advisories.test.ts (new, database)
- packages/contracts/src/advisory.ts (new), discovery.ts, places.ts (optional `advisories` and per-event `advisory`)
- packages/contracts/test/advisory.test.ts (new)
- apps/admin/src/advisory/contract.ts, data.ts, rules.ts (new); apps/admin/app/(console)/advisories/page.tsx (new)
- apps/admin/test/unit/advisory.test.ts (new); apps/admin/test/db/advisory.test.ts (new); apps/admin/test/db/rights.test.ts (two inputs added)
- supabase/migrations/20261209093000_ps30_advisory.sql (new)
- supabase/tests/ps30_advisory_test.sql (new)
- services/agents/eval/suites/advisory-set.ts, advisory-run.ts (new); services/agents/eval/suites.test.ts (one describe added)

Wiring files touched:
- apps/api/src/app.ts (`...advisoryHandlers`)
- packages/contracts/src/routes.ts (`listAdvisories` route)
- packages/contracts/src/index.ts (`export * from "./advisory"`)
- apps/admin/src/contract/admin.ts (`...advisoryActions`)
- apps/admin/src/lib/roles.ts (screen `advisories`, ops and founder; Nav.tsx needed no change, it lists SCREENS)
- supabase/migrations/ (one new file)
- Not touched: apps/admin/src/server/api/local.ts (it runs any contract action as it is), apps/admin/src/components/Nav.tsx.

Tests run and result (all pass; workspace packages built first with each package's own `pnpm run build`, as turbo could not spawn here):
- `pnpm --filter @tonightly/api exec vitest run --config src/modules/advisory/vitest.config.ts`: pass
  ` Test Files  3 passed (3)` / ` Tests  26 passed (26)`
- `pnpm --filter @tonightly/admin test`: pass
  ` Test Files  4 passed (4)` / ` Tests  43 passed (43)`
- `pnpm --filter @tonightly/contracts test`: pass
  ` Test Files  4 passed (4)` / ` Tests  28 passed (28)`
- `pnpm --filter @tonightly/agents eval:suites`: pass
  ` Test Files  1 passed (1)` / ` Tests  4 passed (4)`
- `typecheck` and `lint` of @tonightly/api, @tonightly/admin, @tonightly/contracts, @tonightly/agents: pass (no errors, no warnings)
- Also, without the database: apps/api `test/route-table.test.ts` and `test/coverage.test.ts` (every route has a handler and is called by a test): ` Test Files  2 passed (2)` / ` Tests  13 passed (13)`

Database tests for the batched gate (written, not run; need the local stack with this branch's migration applied):
- supabase/tests/ps30_advisory_test.sql: `pnpm exec supabase test db` (from the repo root)
- supabase/tests/001_coverage_test.sql (unchanged; must still pass with the new table): `pnpm exec supabase test db`. The new table needs no edit there: row-level security on, no anon read, no app-role writes, a stranger sees 0 rows (staff-only read policy), and its two user columns are foreign keys with `on delete set null`, so `private.user_columns()` picks them up.
- apps/admin/test/db/advisory.test.ts: `pnpm --filter @tonightly/admin test:db -- test/db/advisory.test.ts`
- apps/admin/test/db/rights.test.ts (two inputs added; every action's role gate): `pnpm --filter @tonightly/admin test:db -- test/db/rights.test.ts`
- apps/api/test/contract/advisories.test.ts: `pnpm --filter @tonightly/api exec vitest run test/contract/advisories.test.ts`
- Existing tests that run the changed Ask files: `pnpm --filter @tonightly/api exec vitest run --config src/modules/ask/vitest.config.ts`; and `pnpm --filter @tonightly/api exec vitest run test/contract/wiring.test.ts test/contract/places-approvals-system.test.ts test/parties/privacy.test.ts` (search, feeds, events list responses gained optional fields only)

Self-check against the brief:
- Active from 00:00 on the first day to the end of the last day, Nairobi, not outside: rules.test.ts "is on from 00:00 on the first day ..." checks 23:59:59 before, 00:00 on, 23:59:59 on the last day, 00:00 after (UTC+3 boundaries); a lifted one is off at once.
- "hide" drops, "warn" keeps with the message, "hide" winning: rules.test.ts "hide beats warn ..." and "hide drops the area's items; warn keeps them with the message".
- Each path applies it, with a fake database: paths.test.ts (search, feeds, events list, GET /advisories, failed read logged and answers unchanged), tilly.test.ts (Ask search, Ask events, named record, find_things, Tilly's picks via `suggestPorts.rankCandidates`, Let Tilly pick, confirm re-check). Database tests listed above.
- Asking by name for a hidden area gets the reason and other areas: tilly.test.ts "asking by name for a hidden area ..." (find_things: no cards, sentence "I'm leaving CBD out that day. <message> Try Westlands or Kilimani instead.", closest cards carry "CBD: <message>") and Let Tilly pick "the chosen area hidden that day"; rules.test.ts for the wording.
- Existing plans, pitches, bookings and the place page unchanged: paths.test.ts "a place's own page still opens ... (no advisory read at all)" and "only reads: no statement writes anything"; supabase/tests/ps30_advisory_test.sql section 5 and apps/admin/test/db/advisory.test.ts "changes no plan, pitch, vote, booking or place".
- Only ops and founder can raise or lift, with an audit row: apps/admin/test/unit/advisory.test.ts "only ops and the founder can raise or lift" (contract); database: ps30_advisory_test.sql sections 2 and 6, apps/admin/test/db/advisory.test.ts, rights.test.ts.
- The protest-day ask is in the eval asks: services/agents/eval/suites/advisory-set.ts (ADV-01, made-up Tuesday 8 Dec 2026, CBD hidden), run by `eval:suites` ("the protest-day Ask (ps30 ...)": rules parse, no CBD option, reason on each closest option, 0 model calls).
- Hand-over lists the database tests, says Status: finished, and is pushed: this file.

Known limits:
- The Today screen and its banner wait for prototype v3 (P4.3); no app or web screen was built. The API carries `advisories` (search, feeds, events list), the per-card `advisory`, and `GET /advisories` for it.
- A page of search or feeds can come back shorter than asked after "hide"; `hasMore` and offsets stay as the ranking gave them, so nothing is skipped or repeated (doc 25, "Paging after hide").
- A record the person named (a venue, a card read again) is never dropped; it gets the message as a notice when its area has an advisory from today to 7 days ahead. This can warn about a later day.
- Plain name lookup (`GET /places`) and Trending now are not filtered (not suggestion paths; Trending items are published by staff by hand).
- One advisory names one area.

What is left or risky (each needs a file outside this part's list):
1. Major for the Ask path: the finder's in-memory answer cache (services/agents/src/finder/router.ts, up to 12 h for places) can return an answer made before a new "hide". Exact change: in router.ts, give `FinderDeps` an optional `optionAllowed?: (o: FinderOption) => Promise<boolean>` and, in the cache-hit block (the `if (this.d.sourceAllowed && cachedAnswer.kind === 'options')` loop), drop any option for which it returns false, for every origin, not only `live`. In apps/api/src/modules/ask/runtime.ts pass `optionAllowed: async (o) => o.origin !== 'database' || !(await placeHiddenAt(deps, "ask:cache", o.refId, new Date()))` (events: the same with kind "event"; `placeHiddenAt` is in modules/advisory/apply.ts, an event variant is a 3-line copy). ps114 edits both files, so this belongs with them or the integrator.
2. Warned events in Tilly's answers stay but show no caution: TonightEvent has no notice field. Exact change: in router.ts `eventCandidate`, after `const check = checkEvent(e, limits, venue);` add `for (const n of venue?.notices ?? []) check.cautions.push(n);` (the venue comes from `places.get`, which already carries the advisory notice).
3. Live web finds (Tilly levels 2 and 3) are not filtered by advisory: router.ts `liveCandidate` needs the same `optionAllowed` hook (by area name).
4. The older Ask search path (not find_things) answers a named hidden area with "Nothing on our list ..." without the reason; it needs router.ts to use `reply.empty.sentence` or a hook. The find_things path (the main one) gives the reason.
5. STATUS.md not updated: it is outside this part's file list.
6. Database tests were not run here (no Docker in this session).

## Founder said
nothing
