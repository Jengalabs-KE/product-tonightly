Status: finished
Model and effort I ran as: sonnet, medium
What I did: Copied the build's 140 added/changed files and removed its 3 old `tonightly-*.svg` files (copied, not merged; its hand-over not copied).
Fixed the payments test string, pinned the clock in two `sheet.test.tsx` tests, and changed the two scorecard titles.
Wrote a new migration for the stored names people see, plus a unit test that reads the SQL.

Files changed: the build's files (see `git diff --name-status cee1bae..HEAD`), plus
- services/payments/test/rules-d1-d12.test.ts
- apps/mobile/src/features/plan/__tests__/sheet.test.tsx
- services/warehouse/tonightly_warehouse/scorecard.py
- supabase/migrations/20261208180000_ps12_plansy_names.sql (new)
- tests/unit/plansy-names-migration.test.ts (new)
- .handover/ps12-fix1.md
Wiring files touched: none

Tests run and result:
- `pnpm install --frozen-lockfile`: ok
- `pnpm --filter ./services/payments test`: pass. Test Files 7 passed (7); Tests 191 passed (191)
- `tests/unit/visible-name.test.ts` + `tests/unit/plansy-names-migration.test.ts` (from repo root): pass. 3 passed files incl. the first two; 9 tests passed
- `apps/web` `src/consumer/test/brand-assets.test.ts` (run from apps/web, it needs that package's alias): pass. Tests 33 passed (33)
- `apps/mobile` `sheet.test.tsx`: pass. Tests 35 passed | 2 skipped (37)
- `git grep -in tonightly -- services/warehouse/tonightly_warehouse/scorecard.py`: no output (none left)
- To run the mobile and web tests here I first built the workspace packages analytics, fixtures, huddle-engine and geo (`pnpm --filter <pkg> build`; their `dist` is not committed). `pnpm turbo` could not spawn here.

Self-check against the brief:
- Build's changes on this branch: copied by `git checkout FETCH_HEAD -- <paths>`; `git diff --cached --stat FETCH_HEAD` showed only the build's hand-over and mine.
- Payments test green: 191/191 above.
- No visible "tonightly" left: the name test passes; the scorecard grep prints nothing.
- Stored names say Plansy after the migration: the SQL unit test passes (sources `user`, `staff`, `submissions`; map area credit; two staff notes). The database run is not done here.
- No storage key, cookie, session setting, variable or package name changed: I read the diff's removed lines for those patterns. Only visible text, placeholder example links (`tonightly.example`), download file names (`tonightly-*.ics`) and the three old svg files went. The `@tonightly/ui-web` import stayed (it only gained `Mark`).
- Hand-over pushed: yes.

Known limits:
- The migration changes the three source names, one area credit and two config notes. Old migrations are untouched, so a fresh database still seeds the old words first and this migration fixes them at the end.
- `places` column `tonightly_rating` and the `tonightly.recompute` setting are internal and stay.

What is left or risky:
- For the server gate (needs a database): apply `supabase/migrations/20261208180000_ps12_plansy_names.sql`, then run `supabase/tests/**` and the two `apps/api/test/contract/plans-cancel.test.ts` tests (known red on base, unchanged).
- Left as they are, for the orchestrator: booking codes `TNL-` (stored format with a database check); the line "Tonight, sorted"; Tilly's avatar; `.env.example` sender names (not opened); `apps/mobile/app.json` still has `app.tonightly.dev` (another part owns it).
- Still red on the base, not touched: root `tests` typecheck `apps/mobile/src/shell/optimistic.ts(4,59) TS6142`.
- Comments in old migrations (`b08_10` line 15, `b31_02` lines 2 and 32) still say Tonightly; they are code comments, not stored or visible.

## Founder said
nothing
