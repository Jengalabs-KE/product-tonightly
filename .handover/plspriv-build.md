Status: finished
Model and effort I ran as: sonnet, high

What I did: Wrote the plain-words app privacy notice at `/privacy/app/` from `docs/legal/01`, cut to what the code does today (step 2 inventory below). Linked it from the footer ("App privacy" under Trust), the sitemap and the website privacy page's lead.
Added `apps/site/tests/app-privacy.test.ts`: it builds the site with Astro into a temp folder and reads the built HTML (7 checks). It fails, never skips, if the build fails.
The page is marked as a draft (visible line) because many `[to be confirmed]` placeholders remain. The AI model provider is one of them: store blocker.

Files changed:
- apps/site/src/pages/privacy/app.astro (new)
- apps/site/tests/app-privacy.test.ts (new)
- apps/site/src/pages/privacy/index.astro (lead now links to the app notice; "The app will have its own notice" removed; nothing else changed)
- apps/site/src/components/Footer.astro
- apps/site/src/pages/sitemap.xml.ts
- apps/site/README.md (one bullet on the new page, one word in the layout list)
- apps/site/tests/e2e/a11y.e2e.mjs (added `/privacy/app/` to the page list)
- .handover/plspriv-build.md

Wiring files touched: Footer.astro, sitemap.xml.ts, privacy/index.astro, README.md, tests/e2e/a11y.e2e.mjs

Tests run and result:
- `pnpm install --frozen-lockfile`: installed all 1192 packages, then exited non-zero with `ERR_PNPM_IGNORED_BUILDS` (esbuild x3, sharp: pnpm 10 asks to approve build scripts). Container quirk, not my change. Everything below ran fine after it (sharp works; `make-assets` ran).
- `pnpm --filter @tonightly/site test`: pass. `# tests 22  # pass 22  # fail 0  # skipped 0` (15 are the old forms tests plus 7 new ones; new file shows tests 1 to 7 ok).
- `pnpm --filter @tonightly/site build` (astro check, then build): pass. `Result (47 files): 0 errors, 0 warnings, 0 hints`, `9 page(s) built`, includes `/privacy/app/index.html`.
- `pnpm --filter @tonightly/site lint`: pass (eslint printed nothing).
- a11y (axe, WCAG 2.1 A and AA): ran against `astro preview` on 5184 (stopped after). Pages `/`, `/privacy/`, `/privacy/app/`, light and dark, 390 and 1440 wide: "No WCAG A/AA problems found, no horizontal scroll." The repo script `tests/e2e/a11y.e2e.mjs` itself cannot launch here: the pinned Playwright 1.65 wants `chromium_headless_shell-1255` and the container has 1243. I ran an identical check from a scratch script with `executablePath: '/opt/pw-browsers/chromium'`. The full page list in the repo script (venues, organisers, takedown, thanks, 404) was not rerun.

Data inventory (step 2). "Today" = the code does it now. Paths are from the repo root. Mobile app = `apps/mobile`.

| Data item | Status | Proof (file) | Outside provider that gets it |
| --- | --- | --- | --- |
| Phone number, SMS sign-in code | Today | `apps/mobile/src/shell/session.ts` (otpStart, otpVerify); `apps/api/src/modules/auth/otp.ts` | SMS provider: none in code. Only `mock` and `none` exist (`apps/api/src/lib/providers.ts`, `config.ts`). Page says `[to be confirmed]` |
| Random device ID (`x-device-id`; stored hashed) | Today | `shell/device.ts`; `shell/api.ts`; `apps/api/src/modules/auth/sessions.ts:57` | None (our API) |
| Sign-in token in phone secure storage | Today | `shell/kv.ts`, `shell/session.ts` | None |
| Sign in with Google or Apple | Not yet | `features/onboarding/screens/Welcome.tsx` (comment: buttons say so); `session.signInWithIdToken` has no caller | None. Page says "not offered yet" |
| Date of birth | **Not asked in the app.** The API has a column (`user_sensitive.date_of_birth`, `apps/api/src/modules/users/routes.ts`) but no mobile code sets it | grep `dateOfBirth` in `apps/mobile/src`: no hits | None. The draft notice says "we ask your date of birth at sign-up": cut. App shows only "Plansy is for people 18 and over" (`features/onboarding/screens/Phone.tsx`) |
| Profile: first name, photo, home area, bio, favourite food, persona; who-sees-what choices | Today | `features/settings/Privacy.tsx` (updateMyProfile); `apps/api/src/modules/users/routes.ts` | Database and file hosting (not named) |
| Allergies, diet, faith (sensitive, explicit consent C-SEN) | Today | `features/onboarding/screens/Diet.tsx`; `routes.ts` putMySensitive refuses without consent | Hosting. Whether flags reach the AI model: **unclear**; page does not claim either way |
| Crews, plans, availability, pitches, votes, plan chat | Today | mobile calls createPlan, castVote, createPitch, postMessage, putAvailability; `apps/api/src/modules/plans` | Hosting |
| Private plan answers (budget, "not tonight", area); kept 30 days after plan | Today | mobile putNeeds; `supabase/migrations/20261130100800_b08_09_data_jobs.sql:416` | Hosting |
| Reviews (Takes), photos, comments, reactions, saves, follows | Today | `features/takes/media.ts`; createTake, createSave, follow calls | Hosting and file storage |
| Parties; event posters, links, forwarded text | Today | `features/ask/poster/posterPort.ts` (startPosterUpload, createSubmission); createParty | Hosting and file storage |
| Location while the app is open (rounded to ~100 m, not stored) | Today | `features/explore/hub/location.ts`; `features/takes/media.ts` (here) | None. No map or routing service in code |
| Visit check (stores only place and time of a pass; swept after 7 days) | Today | `apps/api/src/modules/takes/takes.ts:457`; `supabase/migrations/20261202150000_b30_01_takes_trust.sql:488` | Hosting |
| Contacts: read and scramble on the phone | Today (on phone only) | `features/plan/data/people.ts` (readContactNumbers, hashNumbers) | None |
| Contacts: scrambled codes sent to us for matching | **Not yet** | `matchContacts` is not in `packages/contracts`, so `hasRoute` is false and the app sends nothing (`people.ts`, `not_ready`) | None. Page says nothing is sent today |
| Voice note (max 60 s, deleted on post or after 7 days at most) | Today (code path; needs a live speech host) | `features/ask/voice/recorder.ts`; `features/ask/model/liveTilly.ts:152`; `apps/api/src/modules/ask/voice.ts` | Speech-to-text: host and model set by config, none named (`services/agents/src/live/stt.ts`, `live/config.ts`). Page: `[to be confirmed]` |
| Photos library (system picker, no camera, EXIF stripped by redraw) | Today | `features/takes/media.ts` (launchImageLibraryAsync, exif false, ImageManipulator) | Hosting and file storage |
| Asks to Tilly (words kept 90 days) | Today | `features/ask/model/liveTilly.ts`; `apps/api/src/modules/ask`; `supabase/.../20261130100800_b08_09_data_jobs.sql:463` | **AI model provider: not named in code** (config only: `services/agents/src/model/config.ts`, example "deepinfra" in a comment). Page: `[to be confirmed]`. Store blocker |
| Live web search for Asks (search words only) | Today, default off | `services/agents/src/live/web-search.ts` (Brave Search API) | Brave Search, only when switched on |
| "We're here", "home safe", "Did you go?" (words and times only; on-phone alerts) | Today | `apps/api/src/modules/night/routes.ts`; `features/night/data/device.ts` | None |
| Bill split ("Square up"): amounts, shares, paid marks, payer's M-Pesa number shown while open; kept 24 months. **No money moves** | Today | `apps/api/src/modules/squareup/routes.ts` (header comment); migration line 433 | None |
| Push token, phone type, app version (after the notifications consent) | Today | `features/plan/ui/NotifyAsk.tsx` (registerDevice); `services/notify/src/channels/expo.ts` | Expo push service (`exp.host`), then Apple and Google |
| App use events (screen names, pseudonymous ID, area only; can be switched off per build) | Today | `shell/analytics.ts`; `packages/analytics`; `shell/config.ts` (`ANALYTICS_ON`); raw events 30 days (migration line 474) | None. Own API only |
| Internet address | Today (for rate limits). How it is stored: **unclear** (device ID is hashed; some network keys are hashed in takes; plain IP in limit buckets not checked) | `apps/api/src/lib/limits.ts`; `modules/takes/shared.ts:97` | Hosting. Page says only "your internet address" |
| Consent answers (type, version, time, surface) | Today | `shell/consent.ts`; `settings/Privacy.tsx` | Hosting |
| Reports, blocks | Today | calls createReport, blockUser; reports swept after 3 years (migration line 443) | Hosting |
| Withdraw a consent in the app | Works today | `features/settings/Privacy.tsx` PermissionsPage (recordConsent) | None |
| **Delete my account in the app** | **Screen exists; server route does not match** | `features/settings/Data.tsx` calls `deleteAccount` (`POST /me/delete`, `features/me/data/routes.ts:88`, "backend: pending"). The API serves `POST /me/account-deletion` (`apps/api/src/modules/privacy/contract.ts:55`) | n/a. Page tells people to use email if the screen says it "opens soon" |
| **Download my data in the app** | **Same mismatch** | `Data.tsx` calls `POST /me/data-requests/export` (`routes.ts:87`); API serves `GET /me/data-export` (`contract.ts:64`) | n/a. Page: ask by email, within 7 days |
| Notifications, device, other retention rows (30, 90 days, 12, 24 months, 7 years) | Match code | `supabase/migrations/20261130100800_b08_09_data_jobs.sql:410-474` | n/a |
| Payments, cards, M-Pesa PIN | Not collected | no payment call in the mobile calls list; `apps/api/src/modules/squareup/routes.ts` header: "Nobody's money passes through Plansy" | None |
| WhatsApp chats and Plan groups; live location sharing; bookings; marketing; maps | Not in the app | no mobile calls (`apps/mobile/src`) | Left out of the page |

Self-check against the brief:
- `/privacy/app/` builds and shows the policy: test 1 reads the built `privacy/app/index.html` (title, one h1, 14 main h2 headings). Passes.
- Footer on every page links to it, and sitemap has it: test 2 checks the footer link on `/privacy/app/` and on `/` (the footer is one component, so every page has it) and `<loc>…/privacy/app/</loc>` in `sitemap.xml`. Passes.
- Website notice links to it: test 3 checks the link in `privacy/index.html` and that "will have its own notice" is gone. Passes.
- Each app.json permission (contacts, location, microphone, photos) and notifications are explained: test 4 reads `apps/mobile/app.json` plugins and fails if a plugin is missing from the page or if camera or background location is switched on. Passes.
- Account deletion, rights, retention, 18+, ODPC complaint route: test 5 (headings, both delete routes, 7 and 30 and 14 day times, "Our reason under the Act", "Kept for", 18+ line, ODPC name and `odpc.go.ke` link, 72-hour breach line). Passes.
- No invented company details; placeholders marked and the draft line shows: test 6 (draft notice present, at least 10 `[to be confirmed`, AI provider is a placeholder, no email, phone number or Ltd name on the page, no mailto when the env is unset). Passes. The build sets `PUBLIC_CONTACT_EMAIL` empty on purpose, so this tests the placeholder state.
- Every data item on the page has a "collected today" row with a file: row by row against the table above. The page's rows are: phone and codes, profile, who-sees-what, allergies, plans, private answers, Takes, parties and posters, Tilly asks, position, night taps, Square up, picks made for you (personalisation), push address, device and internet address, app use events, reports and blocks, consents. Each is "Today" above. Two stated with care because they are "unclear" above: the internet address, and the personalisation row (the consent and its Settings switch exist; I did not trace the taste-profile job).
- Hand-over says `Status: finished` and is pushed: this file.
- Extra checks (test 7): page mentions no WhatsApp, Meta, Claude, Anthropic; says no payments, no live location, no date of birth; no script src; no outside address except the ODPC link.

DRAFT-for-the-advocate parts: none included (section 2a, WhatsApp rows, Plan groups, "people mentioned in a plan chat"). None of those features exist in the app.

Cut from the draft because the code does not do it: WhatsApp (all of it), live location sharing, payments and M-Pesa receipt codes, bookings, marketing, date of birth at sign-up, contacts matching (kept only as "not switched on yet"), Google and Apple sign-in, "Settings → Privacy → Download my data" as a working control.

Known limits:
- Placeholders still on the page, all shown in the draft line: company name, number and address; ODPC number; data protection officer; AI model provider; speech-to-text provider; SMS provider; hosting provider and region; backup length; privacy contact email (it uses `PUBLIC_CONTACT_EMAIL`; empty today).
- Retention numbers come from `docs/legal/01` and match the sweep job in `20261130100800_b08_09_data_jobs.sql` where I checked (private answers 30 days, chat and plans 12 months, asks 90 days, Square up 24 months, reports 3 years, notifications 90 days, devices 90 days, events 30 days, consents 7 years). Voice 7 days and "not used to train AI" come from the app's own microphone wording (`app.json`, C-MIC); "not used to train AI" is true only if the speech provider's contract says so (`docs/legal/07` note).
- "The AI model provider's contract forbids training on your data": written as "we will only use a provider whose contract forbids it", because no provider exists yet.
- Sentences about vote totals, "never shown to friends or venues" and "tables only you can read" follow the app's own consent wording and the API comments (`getMySensitive` is owner-only). I did not audit the plan engine to prove no allergy flag is ever shown to a group.
- Lighthouse table in the site README was not re-measured for the new page.
- The page is English only.

What is left or risky (each needs another part or Nilay):
1. **Store blocker: AI model provider is not named in the code.** Apple 5.1.2(i) needs it named on this page. Also the SMS, speech-to-text and hosting providers (and region). Fill the `open` list and the table rows in `apps/site/src/pages/privacy/app.astro` when decided.
2. **Store blocker: in-app deletion does not work against the API.** `apps/mobile/src/features/me/data/routes.ts` lines 86 to 88 call `/me/delete` and `/me/data-requests/export` (marked "backend: pending"), but the API serves `/me/account-deletion` (GET, POST, DELETE) and `/me/data-export` (`apps/api/src/modules/privacy/contract.ts`). Apple 5.1.1(v) and Google need in-app deletion that works. Fix: change those routes and their request and response shapes in `routes.ts`, `Data.tsx` and `types.ts`. The API deletes after a 7-day grace period and the app can only undo for about 15 minutes (`apps/api/src/modules/privacy/README.md`); `apps/api/src/modules/privacy/README.md` also still says "Not mounted yet" but `apps/api/src/app.ts:106` mounts it. The page promises "within 14 days", which both fit. The page says what to do (email) if the screen says it "opens soon": remove that sentence when the route works.
3. `EXPO_PUBLIC_PRIVACY_URL` should point at `<site>/privacy/app/`. Not changed (off limits): `apps/mobile/src/shell/config.ts` (`LOCAL_PRIVACY_URL`), `apps/mobile/README.md` (documents `<site>/privacy`), and the web guest sign-in link to `/privacy`. The website notice stays at `/privacy/`.
4. Google Play also needs a web page that deletes an account without the app (a later part, not built). Until then the page offers email only.
5. The Settings Permissions screen lists "WhatsApp reminders" and "News and offers" switches (`apps/mobile/src/features/settings/consents.ts`) although nothing in the app sends them. Not on my page. Store forms must match: check before filling the Data safety form.
6. The draft `docs/legal/01` should be updated: it says date of birth is asked at sign-up (it is not), and it promises "Settings → Privacy → Download my data / Delete my account" as working controls (they are not connected yet, see 2).
7. The repo's `a11y.e2e.mjs` cannot launch the browser in this container (Playwright 1.65 vs installed Chromium 1243); not tested through that script itself.

Blocked on: nothing.

## Founder said
nothing
