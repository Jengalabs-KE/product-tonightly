# Plansy: store readiness, app side

Checked 8 Dec 2026 against the store rules in agency-plan `research/notes/agency-ops/2026-12-04-app-store-accounts-fast-approval.md` (sections 3 and 5). Branch `mac/tonightly-store-readiness`. Publisher: Nucleus Cloud Limited (PVT-AJUX26XK, Kenya), trading as Jenga Labs.

**Status words.** *Done*: in the code or docs now. *Row*: a Plan 19 row (`plan/19-sprint-plan-2026-12-08.md`) is building it; this branch did not touch that code. *Nilay*: only Nilay can do it (accounts, keys, legal facts, money).

**In short.** The app-side store work that no sprint row owned is done: reviewer sign-in, AI consent, the public deletion, child-safety, terms and support pages, the company details in the legal texts, and the listing and privacy-form drafts. Blocking comes with **plsblock**, which must land on `main` before this branch. Four rows must land before the first submission: **T10** (in-app deletion), **P4.2** (sign-in screen without dead Apple and Google buttons, terms accepted at sign-up), **P4.6** (a text filter before posting) and **N13** (no demo reviews in the store build). The rest is Nilay's.

## Rule by rule

| # | Rule (store) | Status | Where it lives | Note |
| --- | --- | --- | --- | --- |
| 1 | Report content and people (Apple 1.2; Google user content) | Done | `apps/api/src/modules/takes/contract.ts` (`POST /reports`), `apps/mobile/src/features/takes/Report.tsx` | Takes, comments, replies and profiles. Plans are private groups and are reported by email (child-safety page). |
| 2 | Block a person (Apple 1.2; Google) | **Row: comes with plsblock, not this branch** | `apps/api/src/modules/blocks/routes.ts`, `apps/api/src/modules/takes/contract.ts` (both from plsblock) | This branch carries no block code. plsblock adds the block routes, hides the blocked person's comments and plan chat, removes them from shared plans and Crews, and answers 404 for an unknown ID (safe: account IDs are random UUIDs, and `GET /users/:id` answers alike for hidden and missing people). **This branch must not land, and the app must not be submitted to a store, before plsblock is on `main`.** plsblock's database tests are still owed. |
| 3 | Filter objectionable text before it is posted (Apple 1.2) | **Row P4.6 (F22, Takes)**: orchestrator to add it to that row | `apps/api/src/modules/takes/shared.ts` (`autoHide`) | Today only phone numbers and contact details are caught (hidden until a moderator checks). Needed: the same hold for a list of abusive and sexual terms in Takes and comments. Not built here because P4.6 rebuilds the Takes code. |
| 4 | Terms accepted before posting; banned content defined (Google) | Banned content: Done. Acceptance: **Row P4.2 (F4 sign-up)** | `docs/legal/04-community-rules.md`, site `/terms`; sign-up in `apps/mobile/src/features/onboarding/` | The phone screen says "18 and over" and links the privacy notice, but no terms are accepted and stored (`TOU-x`). Add it to the new sign-up. |
| 5 | Published contact for users (Apple 1.2) | Done (this branch) | site `/support`, footer; `support@nucleus.business` | |
| 6 | Name the outside AI service and ask before the first send (Apple 5.1.2(i)) | Done (this branch) | `apps/mobile/src/features/ask/aiConsent.ts`, `useAiGate.tsx` (shared by `AskScreen.tsx` and the Tilly sheet `anywhere/TillyAnywhere.tsx`, the only two callers of the live Tilly); wording C-AI v1 in `docs/legal/07-consent-wording.md`; migration `20261208230000_store_01_ai_assistant_consent.sql` | Names Groq, Cerebras and Google Gemini (plan/19 rows 1.10–1.11), and Brave Search for live web results. Signed in, a failed read of the answer asks again. Stored with the account (`consents`, type `ai_assistant`) or on the phone when signed out. Can be turned off in Settings › Privacy. The web app and WhatsApp channel are not gated (not in the store builds), and the API does not check the consent itself: the gate is in the app. Known minor: an Ask screen left open under Settings keeps the yes it read until it is opened again. Whoever sets the model keys (rows 1.10–1.11) also rewrites the privacy page line "Today no AI provider receives any of your data" (`apps/site/src/pages/privacy/app.astro`). Not covered: event text sent to Tilly (`apps/api/src/modules/ask/reader.ts`) once its model reader is switched on; gate or name it before then (owner: whoever switches the reader on, rows 1.11 and 2.6). |
| 7 | AI output not offensive or deceptive (Google, chatbot central) | **Rows 1.13, 1.14 (FA4, FA5) and P4.5 (F9 Tilly)** | `services/agents` | The bake-off's booking-reply rules and "no personal data in any prompt" sit in those rows. |
| 8 | Delete the account inside the app (Apple 5.1.1(v); Google) | **Row T10 (P4.7, privacy rights)** | `apps/mobile/src/features/settings/Data.tsx`, `apps/mobile/src/features/me/data/routes.ts` | Blocker. The app calls `POST /me/delete`, which no server route answers, so the button says "opens soon". The API serves `GET/POST/DELETE /me/account-deletion` (`apps/api/src/modules/privacy/contract.ts`). The fix is to call that route; "Download my data" has the same gap (`/me/data-export`). |
| 9 | Delete the account on the web, without the app (Google) | Done (this branch) | site `/delete-account` | Steps in the app, the email route, what is deleted and kept. The in-app steps work only once T10 lands (rule 8); submit after that. |
| 10 | Sign in with Apple when other social sign-in is offered (Apple 4.8) | **Row P4.2 (F4, T7)** | `apps/mobile/src/features/onboarding/screens/Welcome.tsx` | Phone code alone does not need it. But the screen shows Apple and Google buttons that only say "isn't switched on yet": a reviewer reads that as unfinished (Apple 2.1). Ship the first version with phone only, or switch both on. |
| 11 | Permission purpose texts (Apple; Google) | Done | `apps/mobile/app.json` | Contacts, location while in use, microphone, photos. Camera, write contacts and draw-over blocked. Motion and precise-location prompts off. |
| 12 | Privacy labels (Apple) and Data safety (Google) | Done as drafts | `docs/store/data-safety-and-privacy-labels.md` | AI data declared as shared until a no-training contract exists. Nilay submits. |
| 13 | Public privacy policy with the company named | Done, with open items | site `/privacy/app`, `docs/legal/01-privacy-notice.md`, `docs/legal/README.md` ("Filled on 8 Dec 2026") | Open: registered address, DPO, ODPC certificate, hosting and region, SMS provider, backup period, Plansy domain. Advocate review owed. Until row T10 connects "Download my data" and "Delete my account" in the app, the privacy notice, terms and `/delete-account` say plainly that those two screens are not connected yet and give the email route first (a test holds this). When T10 lands, change those lines back. |
| 14 | Age rating: 18+ on both stores | Done as drafts | `docs/store/listing.md`, `docs/legal/02-terms-of-use.md` | The app tells people at sign-up. Nilay answers both questionnaires. |
| 15 | Google "Social": child-safety standards page, in-app feedback, named contact | Done (this branch) | site `/child-safety`; in-app report (rule 1); contact `support@nucleus.business` | |
| 16 | Reviewer login that works from anywhere, no Kenyan SMS (Apple 2.1; Google) | Done (this branch) | `apps/api/src/config.ts` (`STORE_REVIEW_PHONE`, `STORE_REVIEW_CODE`), `apps/api/src/modules/auth/otp.ts`, `apps/api/test/auth/store-review-signin.test.ts` | One number in the reserved +254 000 range, one 6-digit code and an end date (`STORE_REVIEW_UNTIL`), all three or none, weak codes refused, set only in the server settings. No SMS, no code row. In production every number in the reserved range gets the same answers, so the reviewer's number can't be found by trying them. Wrong tries: at most 10 an hour per caller and 40 a day per number; each wrong reviewer code is logged. Keep the number private: anyone who knows it can use up its daily tries; changing `STORE_REVIEW_PHONE` recovers. The end date stops new sign-ins only, so delete the account after approval to end its sessions. The account is marked `auth.store_review_account` in the audit log so it can be removed after review. |
| 17 | No placeholders or "coming soon" in the store build (Apple 2.1) | Partly done; the rest **Rows** | see next table | Removed here: the "Kiswahili, coming soon" row in Settings. |
| 18 | Live back end during review | **Nilay** | `apps/api/src/config.ts` | Production refuses the mock SMS provider. With `SMS_PROVIDER=none` only the reviewer number can sign in; real users need a paid SMS provider (T11, P5). |
| 19 | Android target API 36 (Google) | Done | React Native 0.88 default (`targetSdk = 36`) | |
| 20 | iOS 26 SDK, Xcode 26 (Apple) | Done at build time | EAS build image | EAS picks the newest image for SDK 58. Check the Xcode version in the first build log. |
| 21 | Build and submit profiles | Done | `apps/mobile/eas.json`, `docs/store/eas-release.md` | Android goes to internal testing as a draft. iOS needs `ascAppId` at submit. |
| 22 | App ID fixed before the first upload | Done | `apps/mobile/app.json` (`com.jengalabs.plansy`) | Kept as is. |
| 23 | Listing text, keywords, reviewer notes | Done as drafts | `docs/store/listing.md` | The checked `[review.notes]` block still describes the 3 Dec build (its test holds it). The "next version" block below it is the one to paste once rows T10 and P4.2 are in. |
| 24 | Encryption answer (Apple) | **Nilay** | `apps/mobile/app.json` `ios.infoPlist` | Standard HTTPS only. Add `ITSAppUsesNonExemptEncryption` once decided. |
| 25 | Digital purchases through in-app purchase (Apple 3.1) | Done (none) | | Version 1 sells nothing digital; tables and tickets are real-world. |

## Remaining "opens soon" and "coming soon" screens, by owner

| Screen | Shown when | Owner |
| --- | --- | --- |
| Delete my account; Download my data (`settings/Data.tsx`) | Always today (route mismatch, rule 8) | T10 (P4.7) |
| "Apple / Google sign-in isn't switched on yet" (`onboarding/screens/Welcome.tsx`) | A tap on either button | P4.2 (F4, T7) |
| "Voice is coming soon" (`ask/voice/VoiceSheet.tsx`) | The microphone button in Ask | P4.5 (F9, Tilly): hide the button until speech-to-text exists |
| "Voice notes open soon" (`takes/Composer.tsx`) | Voice in the Take composer | P4.6 (F22, Takes) |
| "… is coming soon" feeds; "These filters need our new search" (`explore/ExploreScreen.tsx`, `FeedScreen.tsx`) | A feed or filter whose ranking is off | P4.3 (F7, F10, T6) and 2.8 (trending) |
| "Matching friends from contacts opens soon" (`plan/screens/Members.tsx`) | Invite from contacts | P4.4 (F16, contacts with consent) |
| Seen feed and Take drafts (`me/data/routes.ts`, pending routes) | Their screens | P4.3 (F7) and P4.6 (F22) |
| Demo reviews | Store build | N13 (1.8) |

## What Nilay alone must do

1. **Accounts:** D-U-N-S number, then Apple Developer (Organisation, US$99 a year) and Google Play Console (Organisation, US$25 once) under Nucleus Cloud Limited. Expo account (free).
2. **Keys:** App Store Connect API key and Google service account, given to EAS (never in git). Then `eas init` (project ID, not committed).
3. **Reviewer sign-in:** pick a number `+254000` plus six digits, a 6-digit code and an end date a few weeks out (at most 90 days ahead; the API refuses to start with an impossible, past or later date); set `STORE_REVIEW_PHONE`, `STORE_REVIEW_CODE` and `STORE_REVIEW_UNTIL` on the production server; type both in App Review Information (Apple) and App access (Google). After approval remove the three settings and delete the reviewer account (found by `auth.store_review_account` in the audit log), which ends its sessions.
4. **Legal facts:** registered office address, DPO, ODPC registration (KES 4,000, T52), hosting provider and region, SMS provider, backup period; then the advocate reviews the privacy notice, terms and the C-AI wording.
5. **AI:** a paid tier or a no-training contract with the AI providers before real users' questions go out (Google's free Gemini tier may use prompts).
6. **Production:** a live API address over https, a paid SMS provider for real users (T11), the three EAS settings (`EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_PRIVACY_URL`, `EXPO_PUBLIC_WEB_URL`), and where the Plansy site is served (domain still open, decision 25).
7. **Forms:** age rating (18+), privacy labels, Data safety, content rating, target audience, encryption answer; paste the listing drafts.
8. **Name:** clear "Plansy" for both stores.

## Reviews (decision 144)

- Round 1 (Opus): 1 major (the reviewer number could be found by trying the reserved range, and its never-changing code guessed or locked out), 5 minors (a stale phone "yes" after a Settings "no", the last person's yes during a switch of account, Brave and the event reader not named, the deletion page ahead of T10, block probing). All fixed or recorded above.
- Round 2 (Opus): 1 major (the Tilly sheet on place, event, feed and plan screens sent questions without the C-AI ask), 2 minors (reviewer sessions outlive the end date; anyone who knows the reviewer number can use up its tries). Major fixed with one shared gate and a test; minors recorded in rule 16 and Nilay's step 3.
- Round 3 (Opus): no blocker, no major; the loop stops (decision 144). 3 minors: a held question could follow an account switch (fixed), an open Ask screen misses a later Settings "no", and a privacy-page line depends on the model key (both recorded in rule 6).

## How this was checked

- API: `apps/api/test/auth/store-review-signin.test.ts`, `staging-seed-signin.test.ts`, `coverage.test.ts`, `route-table.test.ts` on the shared test database.
- Mobile: the whole suite (1,207 pass; one plan-sheet test fails on `main` too), lint and typecheck.
- Site: tests, build and a page check of `/delete-account`, `/child-safety`, `/terms`, `/support` and both privacy pages.
- The C-AI migration was applied and tried inside a rolled-back transaction on the test database.
