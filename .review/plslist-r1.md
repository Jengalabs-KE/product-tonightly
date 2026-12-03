# Review: plslist, round 1

Branch reviewed: `origin/oracle/plslist` at ccb3669, against `main` at 8506107 (`git diff 8506107...origin/oracle/plslist`: 3 files, `docs/store/listing.md`, `tests/unit/store-listing.test.ts`, `.handover/plslist-build.md`). Reviewer: fresh session, opus, effort high.

Round: 1
Findings: 13
Blockers: 0
Majors: 4
1. [major] docs/store/listing.md:143 `apple.whatsnew` says "Tell us what you think from the app. We read everything." The app has no general feedback. The only feedback is "Wrong or missing?" on a Tilly answer (`apps/mobile/src/features/ask/components/FeedbackSheet.tsx`, `POST /ask/:runId/feedback`), which feeds a demand signal and the verification queue, not a reader. Settings (`apps/mobile/src/features/settings/Home.tsx`) and Me have no feedback, help or contact row. Fix: drop the line, or say "Tell Tilly when an answer is wrong or missing", until a real feedback channel exists.
2. [major] docs/store/listing.md:336 `review.notes` tells App Review that typed text goes to the third-party AI "after the person agrees" and that Tilly "is an AI ... can be wrong and says so". No consent step exists: `ask()` in `apps/mobile/src/features/ask/AskScreen.tsx:91` sends at once, the example chips send on one tap (line 258), and the only consent in the Ask feature is the microphone one (`voice/micConsent.ts`). The Ask screen never calls Tilly an AI ("Your going-out concierge", line 220) and never says it can be wrong (it says "tell you how sure I am"). The document's own checklist row 5 says there is no consent card, so the notes contradict it. A false statement to App Review about 5.1.2(i). Fix: write what is true now (or mark the sentence TO CONFIRM until blocker 4 is done), and add "say in the Ask screen that Tilly is an AI" to row 5 and blocker 4.
3. [major] tests/unit/store-listing.test.ts:185 The claim checks read only `apple.description` and `google.full` (phrase list), plus `apple.whatsnew` and `google.release_notes` (banned list, line 207). `apple.promo`, `google.short` and `review.notes` are never checked. Tried on a scratch copy (restored, not committed): `apple.promo` = "Book a table, buy tickets, find friends from your contacts, use voice Ask." and `google.short` = "Book tables and pay deposits in the app. Kiswahili inside. Sign in with Google." left all those claims uncaught; the run failed only on a "Delete your account" line put in `whatsnew`. "Book tables" also slips past `/book(ing)? a table/`. The phrase list has nothing for feedback, AI consent, location or "people who went", so findings 1, 2 and 7 pass. The promise "every claimed feature has a works row" can be got round by normal editing. Fix: run both checks over every copy field including `review.notes`; widen the banned list (`/\bbook/`, `/deposit/`, `/\bpay\b/`, `/feedback|tell us/`, `/agree|consent/`); map each copy sentence to a row ID, not a loose phrase.
4. [major] docs/store/listing.md:354 Checklist row 4 (Google: accept terms before posting) is `check`, but its own evidence says no terms-acceptance screen exists. Confirmed: nothing in `apps/mobile/src/features/onboarding` or `apps/mobile/src/features/takes/Composer.tsx` asks anyone to accept terms or community rules before posting a Take, comment or chat message. Google's user content policy needs that, so the row is really `not ready`, and it is missing from "Before submission" (section 8). Row 8's "remove those permissions or confirm the use before submission" is also missing from section 8. Fix: set row 4 to `not ready` and add both to the blocker list.
5. [minor] docs/store/listing.md:353 Row 3 (Apple 1.2) and blocker 3 leave out plan chat. Chat messages cannot be reported or filtered: report targets are only take, comment, reply and user (`apps/api/src/modules/takes/contract.ts:235`), and `PlanHome.tsx` Chat (line 289) has no report action. Apple 1.2 covers chat. Fix: name plan chat in row 3 and blocker 3.
6. [minor] docs/store/listing.md:371 Row 21 ("old names out of ... screens") is `ok`, but users still see "Tonightly". The sign-in SMS says "Your Tonightly code is ..." (`apps/api/src/modules/auth/otp.ts:24`), the SMS sender defaults to "Tonightly" (`apps/api/src/config.ts:85`), and invite errors say "people you know on Tonightly" (`apps/api/src/modules/plans/routes.ts:64`, `apps/api/src/modules/crews/routes.ts:60`). The reviewer signs in through that SMS. Fix: set it to `not ready` and add it to section 8.
7. [minor] docs/store/listing.md:103 (and :203) "Read Takes: short reviews from people who went." Posting a Take does not need a visit. The Visited check is optional ("You can still post; the Take just won't say Visited", `apps/mobile/src/features/takes/Composer.tsx:289`), and the API weights visit-backed Takes higher (`apps/api/src/modules/takes/takes.ts:214`). Fix: "short reviews from people on Plansy; a Visited mark shows who checked in".
8. [minor] docs/store/listing.md:278 (and :316) Age rating "Shared location: Yes, 'We're here' tells the plan group". "We're here" sends no location (`apps/mobile/src/features/night/data/useNightMarks.ts:3`: "no location is sent or kept"), and the Night screen points people to WhatsApp for live location (`Night.tsx:364`). The reason is wrong, and an honest answer is probably No. Fix: correct the answer and reason, and keep 18+ through the other answers and the override.
9. [minor] docs/store/listing.md:31 F14 marks "photo uploads for Takes" as `opens soon`. `POST /me/uploads` (`createUploadLink`, purpose `take_photo`) is in `packages/contracts/src/night.ts:183` and is mounted through `uploadHandlers` in `apps/api/src/app.ts`, and `Composer.tsx:126` calls it. Only voice notes (`createTakeDraft`, pending) are not served. Fix: split F14 and mark photos `works` once checked against a running build. This also affects the photos permission in row 8.
10. [minor] docs/store/listing.md:357 Row 7 and F23 (line 40) cite a test file (`onboarding/__tests__/screens.test.tsx:65`) as proof of the screen. The screen is `apps/mobile/src/features/onboarding/screens/Welcome.tsx:26`. The cited-path test checks only that a file exists, never the line or what it says. Fix: cite the screen file.
11. [minor] tests/unit/store-listing.test.ts:236 (and :261) The topic checks use bare substrings `"ai"` and `"user"`, which match almost any text ("detail", "said", "users"), so a deleted AI-chat row would still pass. Fix: match whole words or phrases (`/\bai chat\b/`, `/user-generated|user interaction/`).
12. [low] docs/store/listing.md:25 F08 says Tilly "answers from our places and events". Tilly also searches the public web (Ask empty state, `AskScreen.tsx:256`; privacy notice section 4). Fix: say so in the row.
13. [low] .handover/plslist-build.md:2 The builder ran on Sonnet. `CLAUDE.md` rule 4 puts product docs on Opus. A process note, not a fault in the files.
Tests: pass
Verdict: fix needed

## Was round 1 earned (decision 144 (6))

- Definition of done with a test per edge case: yes (context pack; the test file has one block per item).
- Full tests and lint run, output pasted: yes. `.handover/plslist-build.md` lines 8 to 13 give the targeted run (51 passed), the tests package run (13 files, 310 passed, 4 expected fail, 48 todo), lint and typecheck. These are pasted count lines, not full logs.
- Self-check against the brief with known limits: yes (lines 14 to 26).

## Checks run in this session

- `pnpm install --frozen-lockfile`: installed all 1192 packages, then exited 1 with `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp build scripts not approved). This is the same notice the builder reported. The tests still ran.
- `timeout 900 pnpm --filter @tonightly/tests exec vitest run unit/store-listing.test.ts`: `Test Files 1 passed (1)`, `Tests 51 passed (51)`.
- `pnpm --filter @tonightly/tests lint`: `eslint .`, no output, exit 0.
- `pnpm --filter @tonightly/tests typecheck`: `tsc --noEmit`, no output, exit 0.
- The full suite was not run (brief). No GitHub Actions were run or changed.
- Test strength, tried on a working copy and restored with `git checkout` (nothing committed):
  - A field marker renamed (`google.contact_email`): the test fails ("field marker missing").
  - A code block removed (`apple.subtitle`): the test fails ("no code block").
  - `google.short` set to 86 characters: the test fails ("expected 86 to be less than or equal to 80").
  - Unsupported claims in `apple.promo` and `google.short`: the test passes. Only `whatsnew` was caught (finding 3).

## How every copy claim was checked

Each sentence was traced to a screen in `apps/mobile/app/` or `apps/mobile/src/`, then to a route in `packages/contracts` or a module table, then to the mount in `apps/api/src/app.ts` (`allHandlers`, `mountTakes`, `mountAsk`, `mountPrivacy`).

| Claim (fields) | Result | How checked |
| --- | --- | --- |
| Start a plan, share a link, say what time suits (promo, description, full, whatsnew, short, release notes, review notes) | true | `NewPlan.tsx`, `Members.tsx`, `PlanHome.tsx:124` time answers; `planHandlers`, `guestHandlers` mounted |
| Suggest places and events, vote by list or by swiping | true | `Pitch.tsx`, `Vote.tsx` (swipe); `pitchHandlers`, `voteHandlers` mounted |
| Chat inside the plan | true | `PlanHome.tsx:289`; `chatHandlers` mounted |
| Explore places and events around Nairobi; search | true, with the data caveat F05 names | `ExploreScreen.tsx`, `SearchScreen.tsx`; `placeHandlers`, `discoveryHandlers` mounted. Ranked rows show "coming soon" when ranking is off (checklist 15 covers it) |
| Save places and events | true | `saves.ts`; `saveHandlers` mounted |
| Read and write Takes | true | `Composer.tsx`, `PlaceTakes.tsx`; `mountTakes` |
| Takes "from people who went" | not true | finding 7 |
| Ask Tilly by typing; suggests places and events | true (fixture answers until model keys, as F08 says) | `AskScreen.tsx`; `mountAsk` |
| "Tilly is an AI and can be wrong" (store descriptions) | a fair statement in store copy; the app itself does not say it | finding 2 |
| What you type is sent to a third-party AI service | true once production keys are set | privacy notice section 4; `[provider]` blank (row 5) |
| "after the person agrees"; "Tilly ... says so" (review notes) | not true | finding 2 |
| We're here, Home safe | true | `Night.tsx`, `HomeSafe.tsx`; `nightHandlers` mounted |
| Square up | true | `SquareUp.tsx`; `squareUpHandlers` mounted. No money passes through Plansy (`SquareUp.tsx:173`) |
| Plansy asks before it uses your location; you can say no | true | Consent card before the OS prompt in Explore (`explore/hub/location.ts:213`) and Takes (`Composer.tsx:281`); onboarding asks no location (`Asks.tsx:15`) |
| You sign in with a code sent to your phone | true in code; the SMS provider is a mock (row 13) | `sign-in.tsx`, `(onboarding)/phone.tsx`, `code.tsx`; `authHandlers` mounted |
| Plansy is for people aged 18 and over | policy, matches terms line 17 | No age check in the app; row 22 covers it |
| Launching first in Nairobi, Kenya | consistent | City time zone and map fallback are Nairobi (`explore/hub/time.ts`); SMS countries default `254` |
| Plansy is not the venue; bookings are the venue's | true | `place/sheets.tsx:70` "You book with the venue directly" |
| Tell us what you think from the app (whatsnew) | not true | finding 1 |
| Report a Take, a comment or a person (review notes) | true | `takes/Report.tsx`, `me/People.tsx:124`; `POST /reports` in the takes table, `mountTakes` |
| Plansy takes no payments (review notes) | true | No purchase, billing, StoreKit or Stripe code in `apps/mobile`; Square up and Booking only point to M-Pesa or WhatsApp outside the app |
| No password, no Google or Apple sign-in (review notes) | true for sign-in; the buttons are still visible | `Welcome.tsx:26` (row 7) |

## Feature table rows checked

- `works` rows F01 to F12 and F20: each screen calls a route that is mounted (see above). F11 `partyHandlers` and F12 `notifyHandlers` are mounted. F20 `createReport` is in `b17Routes` as `built` and is served by `mountTakes`.
- The delete-account mismatch (F22, row 1) is confirmed. The app calls `POST /me/delete` (`apps/mobile/src/features/me/data/routes.ts`, `pending`; `settings/Data.tsx:104`). The API serves `/me/account-deletion` and `/me/data-export` (`apps/api/src/modules/privacy/contract.ts:51-64`). The screen shows "Deleting from the app opens soon" (`Data.tsx:111`).
- Block (F19): `PUT /users/:userId/block` is `pending` (`routes.ts:90`), and there is no block route in `packages/contracts` or `apps/api/src`. Confirmed.
- Report a place or event (F21): `place/sheets.tsx:208` says "open soon". Confirmed.
- Seen (F16): `apps/api/src/modules/seen/mount.ts` is not called from `buildApp`. Confirmed.
- Bookings (F15): `apps/api/src/modules/bookings/self/` is not mounted. Confirmed.
- F14 (photos): wrong, see finding 9.

## Checklist rows checked

- Every rule in the research table has a row: rows 1-2 (deletion), 3-4 (user content), 5-6 (AI), 7 (Sign in with Apple), 8 (permissions), 9 (privacy forms), 10-11 (age rating), 12 (child safety), 13 (reviewer login), 14 (build tools), 15 (completeness), 16 (payments). Apple's under-13 point has no row; it does not matter at 18+.
- Each citation was checked at its line: `Data.tsx:104`, `privacy/contract.ts:55`, `me/data/routes.ts:90`, `place/sheets.tsx:208`, `docs/legal/01-privacy-notice.md:100`, `apps/api/src/config.ts:84`, `settings/Account.tsx:148` and `docs/legal/02-terms-of-use.md:17` all say what the rows say. `apps/site/src/pages/` has no delete-account page (row 2), and `privacy/index.astro` exists but `privacy/app/` does not (row 19).
- Statuses that are wrong: row 4 (finding 4), row 17 (`ok`, but findings 1, 2 and 7 show the copy goes beyond what works), row 21 (finding 6).
- Before submission: missing row 4, row 8's action, plan chat reporting and the old name in the SMS (findings 4, 5 and 6). The other blockers are listed.
- Age rating: both stores end at 18+, and the wording is marked unverified. Field limits match the stores' rules: Apple name and subtitle 30, promotional text 170, description and what's new 4000, keywords 100 bytes (counted with `Buffer.byteLength`); Google title 30, short description 80, full description 4000, release notes 500. The one wrong answer is shared location (finding 8).

## Rules

- `CLAUDE.md`: no secrets, no client or personal data, no invented company name, domain, email or phone number (`<site>` and `TO CONFIRM` are used throughout). No `main` change: the diff holds 3 new files only. No AI tool is named in the copy. Plain English throughout.
- Nothing was submitted, uploaded or signed up for.
