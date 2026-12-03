Status: finished
Model and effort I ran as: sonnet, high
What I did: Added an AI consent (`ai_chat`, DRAFT words C-AI v1) that the server enforces: with no yes on record, POST /ask, the Take helper and Tilly's picks make no model, speech-to-text or live-web call, and the Ask still answers from our own listings.
The app asks once, before a signed-in person's first Ask (typed or spoken), with equal Yes and No; a no still gets an answer, a voice note is held back, and Settings > Privacy > Permissions withdraws it in one tap. The web Privacy screen has the same switch; the web Ask page uses no AI (test guards that).
Files changed: see the list below.
Tests run and result: see below. The database-backed tests (API Ask tests, pgTAP) are written but could NOT be run in this cloud session (no Docker daemon and no Supabase stack). They must run on the server.

## Files changed
- supabase/migrations/20261206120000_plsaic_01_ai_chat_consent.sql (allows type `ai_chat`)
- supabase/tests/plsaic_ai_consent_test.sql (pgTAP)
- packages/contracts/src/people.ts (`ai_chat` in ConsentType)
- apps/api/src/modules/ask/consent.ts (new: `hasAiConsent` and the plain-English lines)
- apps/api/src/modules/ask/stream.ts, routes.ts (the gate: POST /ask, take-drafts, tilly-picks)
- apps/api/src/modules/ask/test/consent.test.ts (DB-backed, spy), consent-unit.test.ts (no database), helpers.ts (`member()` now records a yes by default; `member(env, { aiConsent: false })` for one never asked; new `answerAi`)
- apps/mobile/src/features/ask/AskScreen.tsx (request waits for the card; a no is sent on; voice held back on a no)
- apps/mobile/src/features/ask/consent/aiConsent.ts, AiConsentCard.tsx (new)
- apps/mobile/src/features/settings/consents.ts (C_AI words, settings line), Privacy.tsx (withdraw / turn on)
- apps/mobile/src/features/ask/__tests__/aiConsent.test.tsx, aiConsentSettings.test.tsx (new)
- apps/web/app/(consumer)/me/privacy/_parts/PrivacyScreen.tsx (the switch, with the words and version c-ai-1)
- apps/web/test/ai-consent.test.ts (new)
- docs/legal/07-consent-wording.md (one DRAFT entry: C-AI v1, register row, change log, version 0.4)
- .handover/plsaic-build.md

## Tests run and result
Cloud container, workspace packages built first with `pnpm --filter <pkg> run build` (turbo cannot start tasks in this container: "Exec format error", so I ran each package script directly; this is the same lint/typecheck/test the turbo command runs, per package).
- `pnpm --filter @tonightly/mobile run typecheck`: pass. `... run lint`: pass.
- `pnpm --filter @tonightly/mobile exec vitest run src/features/ask src/features/me src/features/settings src/shell src/features/onboarding`: pass. "Test Files 20 passed (20), Tests 294 passed (294)" (includes the 10 new mobile tests and the old Ask, Me, onboarding tests).
- `pnpm --filter @tonightly/web run typecheck`, `run lint`: pass. `exec vitest run`: "Test Files 21 passed (21), Tests 208 passed (208)" (3 new).
- `pnpm --filter @tonightly/api run typecheck`, `run lint`: pass.
- `pnpm --filter @tonightly/api` Ask no-database unit test `TEST_DB_REUSE=1 vitest run --config src/modules/ask/vitest.config.ts consent-unit`: "Tests 4 passed (4)".
- `pnpm --filter @tonightly/contracts run typecheck` pass; `exec vitest run`: "Tests 11 passed (11)".
- `@tonightly/notify` and `@tonightly/agents` typecheck: pass.
- NOT RUN (needs the server's Docker and Supabase stack): `cd apps/api && npx vitest run --config src/modules/ask/vitest.config.ts` (new `consent.test.ts` plus the old Ask tests, which I changed only through the `member()` helper), and `supabase test db` (new `plsaic_ai_consent_test.sql`). Please run both on jenga-cloud before merging.

## Self-check against the brief
- With no consent, an Ask makes no model call (test with a spy): `consent.test.ts` asserts `env.model.calls` is 0 (and `env.stt.calls` 0 for voice) for a member never asked, a member who said no, a visitor, a voice Ask, take-drafts and Tilly's picks. The gate is one line in each route (`rulesOnly: !aiOk`, and early returns). Written, NOT run here (database needed). The check itself (`hasAiConsent`: only a newest yes counts) is run by `consent-unit.test.ts`.
- The screen is shown once before the first request, with equal Yes and No (test): `aiConsent.test.tsx` "shows the card with equal Yes and No, and sends nothing while it waits" (Ask route spy: 0 calls; both buttons have the same class), and "Yes is recorded ... the card is not shown again" (second visit reads the server's answer and sends straight away). Passing.
- Withdrawing stops model calls (test): server side `consent.test.ts` "records the yes ... after a withdrawal it does not" (model calls stay at 1; written, not run). Phone side: `aiConsentSettings.test.tsx` withdraws in one tap as its own row, and `aiConsent.test.tsx` "an account that withdrew is not asked again" (passing).
- With a no, the person gets a clear answer and no error screen (test): `aiConsent.test.tsx` "No is recorded and the person still gets an answer: no error screen" (cards and the AI-off line shown; no offline/slow/error state). Server side the same in `consent.test.ts` (no `error` event, answer has the AI-off note; not run here).
- Hand-over written and pushed: yes (this file).
- Wording is DRAFT for the advocate, no provider named: the body says "an AI provider, a company we pay to run it"; the document has a marked blank `[PROVIDER NAME: blank for Nilay ...]`; a test checks the app words name no provider and equal the document.

## Known limits
- Signed-out visitors have nowhere to record a yes, so the server answers them from our listings only (no model, no live web). That changes today's behaviour for visitors (they used to get the model's reading of their Ask when a model host was on). The mobile app does not show the card to signed-out people; they see the note "Sign in to let Tilly use AI ...". Nilay: confirm this is what you want for visitors.
- Not covered by this ask (flagged in the document entry for the advocate): text sent through "Submit an event or a missing place" and posters is read by the same model provider (`apps/api/src/modules/ask/reader.ts`, used by the submissions module, outside my files). WhatsApp has its own consent (C-WAC). The Take helper's text path is covered (no model without a yes).
- The analytics plan (`packages/analytics/src/plan.ts`, off limits) has no `ai_chat` in its consent list, and strict analytics would throw on it. So C-AI is not tracked in analytics, and the card is its own component (`AiConsentCard`) instead of Settings' `ConsentAsk`. To add tracking later, add `ai_chat` there.
- The web has no card before an Ask: the web Ask page reads our own listings with no AI. `apps/web/test/ai-consent.test.ts` fails if that page ever calls Tilly's routes. The web Privacy switch shows the words next to the toggle.
- `shell/ConsentCard.tsx` (in Needs) is not reused: its words type is closed to four consents and `shell/consents.ts` is off limits.
- The phone reads the account's answer when the Ask screen opens; a withdrawal made elsewhere is enforced by the server at once, and the screen reads it again before holding back a voice note.
- Voice Ask held back on a no is covered by code and the server test, not by a phone test (the recorder is mocked off in the live tests).

## What is left or risky
- Run the two database test suites on the server (see above). If the old Ask tests fail, look first at tests that sign in without `member()` and expect a model call.
- Migration `20261206120000_plsaic_01_ai_chat_consent.sql` drops and recreates the `consents_type_check` constraint (a quick, no-data-change step); it must be applied before the API is deployed, or recording an `ai_chat` answer returns "That value is not allowed".
- The advocate must read the DRAFT C-AI words, name the provider (Nilay's blank, also in the privacy notice section 4), and rule on the submissions reader.
- Not touched, on purpose: privacy notice (docs/legal/01), the other store-readiness items.

## Blocked on (only if blocked)
nothing

## Founder said
nothing
