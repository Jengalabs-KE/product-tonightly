# Plansy: store readiness, app side

Checked 8 Dec 2026 against the store rules in agency-plan `research/notes/agency-ops/2026-12-04-app-store-accounts-fast-approval.md` (sections 3 and 5). Updated 10 Dec 2026 to match `main`. Publisher: Nucleus Cloud Limited (PVT-AJUX26XK, Kenya), trading as Jenga Labs.

**Status words.** *Done*: in the code or docs now. *Row*: a Plan 19 row (`plan/19-sprint-plan-2026-12-08.md`) is building it; this branch did not touch that code. *Nilay*: only Nilay can do it (accounts, keys, legal facts, money).

**In short.** The app-side store work that no sprint row owned is done: reviewer sign-in, AI consent, the public deletion, child-safety, terms and support pages, the company details in the legal texts, and the listing and privacy-form drafts. In-app deletion and data download, the phone-only sign-in screen with a terms tick, the abusive-text hold and the removal of made-up reviews from the store build are on `main`. Blocking a person is built (**pxblock**, row 2); its branch must be on `main`, with its three database steps run, before the first submission. The rest is Nilay's.

## Rule by rule

| # | Rule (store) | Status | Where it lives | Note |
| --- | --- | --- | --- | --- |
| 1 | Report content and people (Apple 1.2; Google user content) | Done | `apps/api/src/modules/takes/contract.ts` (`POST /reports`), `apps/mobile/src/features/takes/Report.tsx` | Takes, comments, replies and profiles. Plans are private groups and are reported by email (child-safety page). |
| 2 | Block a person (Apple 1.2; Google) | **Built (pxblock); done once it is on `main` and its database steps are run** | `apps/api/src/modules/blocks/routes.ts`, `apps/mobile/src/features/me/BlockSheet.tsx`, `apps/mobile/src/features/settings/Privacy.tsx`; tests `apps/api/test/contract/plsblock.test.ts` and `pxblock-places.test.ts` | Block from a person's profile or from their Take. The sheet says what happens, that they are not told, and which of your own plans and crews they leave. Settings, Privacy, Blocked people lists them, with Unblock. Neither person sees the other's Takes, comments, profile, chat lines or notices, and neither can invite the other. You can still report someone you blocked. In a plan or crew somebody else runs, both stay. There the name and photo are hidden (the app shows "Friend"), the line that says who picked the place reads "The organiser", and a bill shows no M-Pesa number to the other person. Known limit: each can still see that somebody is in, their answer, their votes and their role. No block screen on the web app yet. |
| 3 | Filter objectionable text before it is posted (Apple 1.2) | Done (on `main`, pp46) | `services/trust/src/abuse.ts`, `apps/api/src/modules/takes/shared.ts` | Takes and comments with phone numbers, contact details or abusive or sexual words are hidden until a moderator checks them. |
| 4 | Terms accepted before posting; banned content defined (Google) | Done (on `main`, pp42), server record owed | `docs/legal/04-community-rules.md`, site `/terms`; `apps/mobile/src/features/onboarding/screens/Phone.tsx` | The phone screen has an unticked box for the Terms of use and Community rules. The acceptance is kept on the phone only (`onboarding/terms.ts`); a server record comes later. |
| 5 | Published contact for users (Apple 1.2) | Done (this branch) | site `/support`, footer; `support@nucleus.business` | |
| 6 | Name the outside AI service and ask before the first send (Apple 5.1.2(i)) | Done (this branch) | `apps/mobile/src/features/ask/aiConsent.ts`, `useAiGate.tsx` (shared by `AskScreen.tsx` and the Tilly sheet `anywhere/TillyAnywhere.tsx`, the only two callers of the live Tilly); wording C-AI v1 in `docs/legal/07-consent-wording.md`; migration `20261212190000_store_01_ai_assistant_consent.sql` | Names Groq, Cerebras and Google Gemini (plan/19 rows 1.10–1.11), and Brave Search for live web results. Signed in, a failed read of the answer asks again. Stored with the account (`consents`, type `ai_assistant`) or on the phone when signed out. Can be turned off in Settings › Privacy. The web app and WhatsApp channel are not gated (not in the store builds), and the API does not check the consent itself: the gate is in the app. Known minor: an Ask screen left open under Settings keeps the yes it read until it is opened again. Whoever sets the model keys (rows 1.10–1.11) also rewrites the privacy page line "Today no AI provider receives any of your data" (`apps/site/src/pages/privacy/app.astro`). Not covered: event text sent to Tilly (`apps/api/src/modules/ask/reader.ts`) once its model reader is switched on; gate or name it before then (owner: whoever switches the reader on, rows 1.11 and 2.6). |
| 7 | AI output not offensive or deceptive (Google, chatbot central) | **Rows 1.13, 1.14 (FA4, FA5) and P4.5 (F9 Tilly)** | `services/agents` | The bake-off's booking-reply rules and "no personal data in any prompt" sit in those rows. |
| 8 | Delete the account inside the app (Apple 5.1.1(v); Google) | Done (on `main`) | `apps/mobile/src/features/settings/Data.tsx`, `apps/mobile/src/features/settings/rights.ts` | The app calls `/me/account-deletion` and `/me/data-export`. "Download my data" needs a new native build; try both screens on that build before submitting. |
| 9 | Delete the account on the web, without the app (Google) | Done (this branch) | site `/delete-account` | Steps in the app, the email route, what is deleted and kept. |
| 10 | Sign in with Apple when other social sign-in is offered (Apple 4.8) | Done (on `main`) | `apps/mobile/src/features/onboarding/screens/Welcome.tsx` | Phone code only; the Apple and Google buttons are gone. |
| 11 | Permission purpose texts (Apple; Google) | Done | `apps/mobile/app.json` | Contacts, location while in use, microphone, photos. Camera, write contacts and draw-over blocked. Motion and precise-location prompts off. |
| 12 | Privacy labels (Apple) and Data safety (Google) | Done as drafts | `docs/store/data-safety-and-privacy-labels.md` | AI data declared as shared until a no-training contract exists. Nilay submits. |
| 13 | Public privacy policy with the company named | Done, with open items | site `/privacy/app`, `docs/legal/01-privacy-notice.md`, `docs/legal/README.md` ("Filled on 8 Dec 2026") | Open: registered address, DPO, ODPC certificate, hosting and region, SMS provider, backup period, Plansy domain. Advocate review owed. |
| 14 | Age rating: aim for 12+/13+, earned by the content (decision 60) | Done as drafts | `docs/product/27-store-age-rating.md`, `docs/legal/02-terms-of-use.md` | No screen asks an age. Nilay first makes the alcohol choice in that file. The rating could be 18+ on Apple, and 16 or 18 on Google in some countries. He answers both questionnaires truthfully and accepts the rating they give. |
| 15 | Google "Social": child-safety standards page, in-app feedback, named contact | Done (this branch) | site `/child-safety`; in-app report (rule 1); contact `support@nucleus.business` | |
| 16 | Reviewer login that works from anywhere, no Kenyan SMS (Apple 2.1; Google) | Done (this branch) | `apps/api/src/config.ts` (`STORE_REVIEW_PHONE`, `STORE_REVIEW_CODE`), `apps/api/src/modules/auth/otp.ts`, `apps/api/test/auth/store-review-signin.test.ts` | One number in the reserved +254 000 range, one 6-digit code and an end date (`STORE_REVIEW_UNTIL`), all three or none, weak codes refused, set only in the server settings. No SMS, no code row. In production every number in the reserved range gets the same answers, so the reviewer's number can't be found by trying them. Wrong tries: at most 10 an hour per caller and 40 a day per number; each wrong reviewer code is logged. Keep the number private: anyone who knows it can use up its daily tries; changing `STORE_REVIEW_PHONE` recovers. The end date stops new sign-ins only, so delete the account after approval to end its sessions. The account is marked `auth.store_review_account` in the audit log so it can be removed after review. |
| 17 | No placeholders or "coming soon" in the store build (Apple 2.1) | Partly done; the rest **Rows** | see next table | Removed here: the "Kiswahili, coming soon" row in Settings. |
| 18 | Live back end during review | **Nilay** | `apps/api/src/config.ts` | Production refuses the mock SMS provider. With `SMS_PROVIDER=none` only the reviewer number can sign in; real users need a paid SMS provider (T11, P5). |
| 19 | Android target API 36 (Google) | Done | React Native 0.88 default (`targetSdk = 36`) | |
| 20 | iOS 26 SDK, Xcode 26 (Apple) | Done at build time | EAS build image | EAS picks the newest image for SDK 58. Check the Xcode version in the first build log. |
| 21 | Build and submit profiles | Done | `apps/mobile/eas.json`, `docs/store/eas-release.md` | Android goes to internal testing as a draft. iOS needs `ascAppId` at submit. |
| 22 | App ID fixed before the first upload | Done | `apps/mobile/app.json` (`com.jengalabs.plansy`) | Kept as is. |
| 23 | Listing text, keywords, reviewer notes | Done as drafts | `docs/store/listing.md` | The checked `[review.notes]` block still describes the 3 Dec build (its test holds it). The "next version" block below it is the one to paste once the build you submit has in-app deletion and the reviewer sign-in is set on the server. |
| 24 | Encryption answer (Apple) | **Nilay** | `apps/mobile/app.json` `ios.infoPlist` | Standard HTTPS only. Add `ITSAppUsesNonExemptEncryption` once decided. |
| 25 | Digital purchases through in-app purchase (Apple 3.1) | Done (none) | | Version 1 sells nothing digital; tables and tickets are real-world. |

## Remaining "opens soon" and "coming soon" screens, by owner

| Screen | Shown when | Owner |
| --- | --- | --- |
| "Voice is coming soon" (`ask/voice/VoiceSheet.tsx`) | The microphone button in Ask | P4.5 (F9, Tilly): hide the button until speech-to-text exists |
| "Voice notes open soon" (`takes/Composer.tsx`) | Voice in the Take composer | P4.6 (F22, Takes) |
| "… is coming soon" feeds; "These filters need our new search" (`explore/ExploreScreen.tsx`, `FeedScreen.tsx`) | A feed or filter whose ranking is off | P4.3 (F7, F10, T6) and 2.8 (trending) |
| "Matching friends from contacts opens soon" (`plan/screens/Members.tsx`) | Invite from contacts | P4.4 (F16, contacts with consent) |
| Seen feed and Take drafts (`me/data/routes.ts`, pending routes) | Their screens | P4.3 (F7) and P4.6 (F22) |

## What Nilay alone must do

1. **Accounts:** D-U-N-S number, then Apple Developer (Organisation, US$99 a year) and Google Play Console (Organisation, US$25 once) under Nucleus Cloud Limited. Expo account (free).
2. **Keys:** App Store Connect API key and Google service account, given to EAS (never in git). Then `eas init` (project ID, not committed).
3. **Reviewer sign-in:** pick a number `+254000` plus six digits, a 6-digit code and an end date a few weeks out (at most 90 days ahead; the API refuses to start with an impossible, past or later date); set `STORE_REVIEW_PHONE`, `STORE_REVIEW_CODE` and `STORE_REVIEW_UNTIL` on the production server; type both in App Review Information (Apple) and App access (Google). After approval remove the three settings and delete the reviewer account (found by `auth.store_review_account` in the audit log), which ends its sessions.
4. **Legal facts:** registered office address, DPO, ODPC registration (KES 4,000, T52), hosting provider and region, SMS provider, backup period; then the advocate reviews the privacy notice, terms and the C-AI wording.
5. **AI:** a paid tier or a no-training contract with the AI providers before real users' questions go out (Google's free Gemini tier may use prompts).
6. **Production:** a live API address over https, a paid SMS provider for real users (T11), the three EAS settings (`EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_PRIVACY_URL`, `EXPO_PUBLIC_WEB_URL`), and where the Plansy site is served (domain still open, decision 25).
7. **Forms:** age rating (aim 12+/13+, true answers), privacy labels, Data safety, content rating, target audience, encryption answer; paste the listing drafts.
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
