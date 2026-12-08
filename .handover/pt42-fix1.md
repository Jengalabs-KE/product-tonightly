Status: finished
Model and effort I ran as: sonnet, medium
What I did: Moved the night asks migration to its own version 20261208140500. Left guests out of the "Home safe?" ask on server, web and phone, and reworded the result so it never says friends "get a notification".
Findings:

| Finding | Change | Test |
|---|---|---|
| Major 1: migration version 20261208140000 shared with 4 other branches | `git mv` to `20261208140500_pt42_01_night_asks.sql`; no code referenced the old file name (only the old hand-over and review text do) | `apps/api/test/night-asks-migration-version.test.ts` (2 pass; no DB) |
| Major 2: guests counted and "They get a notification" | Server `askCrewHomeSafe` skips `kind = 'guest'`. `askOffer` (web, phone) takes a `guest` flag from the card and returns `ready` with `guests`, or `guests` (no button) when only guests are left. Screens say "Guests without the app aren't asked: message them yourself." | web `going-home.test.tsx` (2 new), phone `screens.test.tsx` (2 new), `share-trip.test.ts` (2 new), contract case `night-ask-home-safe.test.ts` (owed, see gate) |

Wording chosen: the server cannot know who has notifications on, so N is the app members it asked. Result: "Sent to N friend(s) with the Plansy app. It reaches them only if their Plansy notifications are on. Guests without the app aren't asked: message them yourself." Button caption: "A Plansy notification to the N friends with the app still in who haven't said they're home. It reaches them only if their notifications are on." When no one with the app is left: "Nobody with the Plansy app is left to ask. Guests without the app aren't asked: message them yourself." No WhatsApp route added.

Files changed: supabase/migrations/20261208140500_pt42_01_night_asks.sql (renamed); apps/api/src/modules/night/routes.ts; apps/api/test/night-asks-migration-version.test.ts (new); apps/api/test/contract/night-ask-home-safe.test.ts; apps/web/app/(consumer)/night/_night/{card.ts,load.ts,NightView.tsx}; web tests `_tests/{going-home,night}.test.tsx`, `_tests/world.ts`; apps/mobile/src/features/night/{logic/card.ts,logic/homeSafe.ts,screens/Night.tsx}; mobile tests `__tests__/{screens.test.tsx,share-trip.test.ts,logic.test.ts,fakeNightApi.ts}`.
Wiring files touched: supabase/migrations/20261208140500_pt42_01_night_asks.sql (rename only)
Tests run and result:
- `npx vitest run src/features/night` (apps/mobile): pass, Test Files 8 passed (8), Tests 145 passed (145)
- `npx vitest run -c "app/(consumer)/night/vitest.config.ts"` (apps/web): pass, Test Files 3 passed (3), Tests 86 passed (86)
- `TEST_DB_REUSE=1 npx vitest run test/night-asks-migration-version.test.ts` (apps/api): pass, 2 passed
- typecheck: apps/api pass, apps/mobile pass. apps/web: my files clean; the only errors left are in `src/consumer/plan/squareup-action.ts` (`@tonightly/payments` not built in this container; not my file).
- lint: apps/mobile, apps/web, apps/api pass.
For the batched server gate: `apps/api/test/contract/night-ask-home-safe.test.ts` (new case "a guest who is in is not counted and gets nothing...") and the existing night contract tests, via `pnpm --filter ./apps/api run test:db` on the server.
Self-check against the brief:
- Old name gone: `git grep 20261208140000_pt42` now finds only `.handover/pt42-build.md` and `.review/pt42-r1.md` (history files outside my paths). No code or test names it. Other branches' use of 20261208140500: not checked here (no fetch of other branches); the orchestrator should run the `git log --all` check.
- Guest not counted or notified on server, web, phone: tests above.
- Only guests left: no button, the line says to message them yourself (web and phone screen tests).
- No "gets a notification" wording: message unit tests (web `askNote`, phone `askNoteText`) assert it.
- Existing "I'm home safe" unchanged: all existing night tests pass; the only edits to old tests are the new wording and the card key list (now includes `guest`).
Known limits: the saved offline card of an older version has no `guest` flag, so guests there count as friends until the card reloads. The server still cannot know who has notifications on, so the wording hedges. Minors 3 to 8 from the review are not touched (brief).
What is left or risky: other branches' migration versions are not rechecked. Contract case is unrun.

## Founder said
nothing
