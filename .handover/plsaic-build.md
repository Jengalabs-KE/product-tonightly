Status: blocked
Model and effort I ran as: sonnet, high
What I did: Copied attempt 1's server, web, contracts, migration and test work for the allowed paths, fixed one web test that read a file outside my list, and ran what runs here. The phone half is not done: it cannot work inside the allowed file list.
Files changed:
- supabase/migrations/20261206120000_plsaic_01_ai_chat_consent.sql, supabase/tests/plsaic_ai_consent_test.sql
- packages/contracts/src/people.ts
- apps/api/src/modules/ask/consent.ts, routes.ts, stream.ts, test/consent.test.ts, test/consent-unit.test.ts, test/helpers.ts
- apps/web/app/(consumer)/me/privacy/_parts/PrivacyScreen.tsx, apps/web/test/ai-consent.test.ts (now holds the drafted body itself, because docs/legal/07 is off limits)
- .handover/plsaic-build.md
Tests run and result (cloud container; turbo does not start tasks here, so each package script was run directly, after `pnpm install --frozen-lockfile` and building the workspace packages):
- `pnpm --filter @tonightly/contracts run typecheck`: pass. `exec vitest run`: Test Files 2 passed, Tests 11 passed.
- `pnpm --filter @tonightly/api run typecheck`: pass. `run lint`: pass.
- Ask unit test, no database: `vitest run --config src/modules/ask/vitest.config.ts consent-unit`: Tests 4 passed (4).
- `pnpm --filter @tonightly/web run typecheck`, `run lint`: pass. `exec vitest run`: before my test fix 1 failed | 207 passed (the test read docs/legal/07); after the fix `test/ai-consent.test.ts`: Tests 3 passed (3). Other web tests passed in the same full run (20 files).
- NOT RUN: `consent.test.ts` and the other Ask tests (need Docker and the Supabase stack; none here), and `supabase test db` for the pgTAP file. Run both on jenga-cloud.
- Mobile: not run, nothing mobile was committed.
Self-check against the brief:
- No consent, no model call (spy): written in `consent.test.ts` (asserts `env.model.calls` is 0, and `env.stt.calls` 0 for voice). The yes/no check itself is run by `consent-unit.test.ts` (4 pass). The database-backed test is NOT run here.
- Screen shown once before the first request, equal Yes and No: NOT DONE (see Blocked on).
- Withdrawing stops model calls: server side written in `consent.test.ts`, not run. Phone-side withdrawal: NOT DONE.
- A no gives a clear answer, no error screen: server side written in `consent.test.ts`, not run. Phone side NOT DONE.
Known limits:
- Signed-out visitors cannot record a yes, so the server answers them from our listings only (no model). This is a behaviour change from attempt 1's design; Nilay should confirm.
- The submissions reader (`reader.ts`) also uses the model and is not covered by this ask; the advocate must rule on it.
- The analytics plan has no `ai_chat` value, so C-AI is not tracked in analytics.
- The migration drops and recreates `consents_type_check`; it must be applied before the API is deployed, or recording an `ai_chat` answer fails.
- Wording is DRAFT for the advocate and names no provider; the blank for Nilay is in attempt 1's docs entry (not carried here).
What is left or risky: the whole phone side, the docs entry, and the two database test runs on the server. Until the phone side is wired, the server refuses model calls for everyone without a yes, and the phone has no way to record one, so phone users would get listings-only answers. Do not deploy the server change without the phone side.
Blocked on: the allowed-files list does not cover the phone wiring. The "Needs" files are listed as read-only (they must exist), and "every other path is off limits". These are needed and not on the list:
- apps/mobile/src/features/ask/AskScreen.tsx (hold the request until the card is answered, send on after a no, hold back voice on a no)
- apps/mobile/src/features/settings/consents.ts (the C-AI words and the "Tilly and AI" settings line; the new mobile files import them)
- apps/mobile/src/features/settings/Privacy.tsx (withdraw or turn on in Settings)
- docs/legal/07-consent-wording.md (the C-AI entry with the marked blank for Nilay; the mobile test compares the app words with it)
All four are already done and passing on `claude/plsaic-build-a1-7wdp4f` (mobile: 294 tests passed, typecheck and lint pass). I did not commit the four new mobile files (AiConsentCard.tsx, aiConsent.ts and the two mobile tests) because they import `consents.ts` and would break typecheck on this branch. Re-launch with those four paths added to the list; then `git checkout origin/claude/plsaic-build-a1-7wdp4f -- <paths>`, commit with the token, and run the mobile tests.

## Founder said
nothing
