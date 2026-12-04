Status: finished
Model and effort I ran as: sonnet, medium
What I did: Resolved both conflict blocks in OptionCard.tsx: kept both imports, took main's kit button row and added the Book button (kind="plain", icon check-circle, same wrapper, testID book-this) between "Plan this" and "Get tickets".
Pinned the clock in one sheet.test.tsx case: it assumed "Tonight" is the day shown, but the sheet starts on tomorrow after 6pm Nairobi, so it failed at 18:04 EAT. The check is not weakened.
Files changed: apps/mobile/src/features/ask/components/OptionCard.tsx, apps/mobile/src/features/plan/__tests__/sheet.test.tsx, .handover/pui19-resolvm.md
Wiring files touched: none
Tests run and result:
- `git grep -n -E "^(<<<<<<<|=======|>>>>>>>)( |$)"`: pass, prints nothing
- `pnpm --filter @tonightly/mobile typecheck`: pass (after `pnpm --filter "@tonightly/mobile^..." build` for the workspace packages)
- `pnpm --filter @tonightly/mobile lint`: pass
- `vitest run src/features/plan/__tests__/sheet.test.tsx src/features/ask/__tests__`: pass. Test Files 5 passed (5); Tests 110 passed | 2 skipped (112)
Self-check against the brief:
- No marker left: grep prints nothing.
- Both imports present, none twice: typecheck and lint pass.
- Book only for a place with a booking action and onBook, not for an event: sheet.test.tsx PickCard cases and ask screen.test.tsx pass.
- Book opens the sheet filled from the answer, nothing sent: sheet.test.tsx passes.
- Main's kit props and tokens: `git diff 69504b0e -- OptionCard.tsx` shows only the import, onBook, hasBookingAction, bookingItemFromOption, openBookFromOption, canBook and the Book button.
Known limits: `pnpm install --frozen-lockfile` installed everything but exited with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp build scripts skipped). It did not affect the tests. `pnpm turbo run build` fails here with "Exec format error"; I built the packages with pnpm --filter instead.
What is left or risky: nothing

## Founder said
nothing
