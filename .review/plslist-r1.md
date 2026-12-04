# Review: plslist, round 1

Branch reviewed: `origin/oracle/plslist` at 7cebf437, against `origin/main` at 5f50a40d (`git diff origin/main...origin/oracle/plslist`; base 85061070). Fix diff read on its own: `git diff aebb2eb2 7cebf437`. Reviewer: a fresh session that wrote none of this, opus, effort high. This report replaces the earlier round 1 report (still in history), which was made before the build was recorded as collected.

Round: 1
Findings: 12
Blockers: 0
Majors: 1
1. [major] tests/unit/store-listing.test.ts:90 Old major 3 is still open in part: the claim check can still be got round by normal editing, so row 17 (`ok`, "each copy sentence maps to a works row ... tested", docs/store/listing.md:365) promises more than the test does. On a scratch copy (restored, not committed) all of these passed with 67 of 67 green: (a) `apple.name` set to "Plansy: Book Tables, Pay Here" and `apple.keywords` to "nightlife,booking,tickets,deposits,..." (name, Google title and keywords are not in `CLAIM_FIELDS`, yet they are the most visible copy and Apple 2.3.7 judges them); (b) "RESERVE TABLES AND GET TICKETS IN THE APP" and "Pay deposits now:" in `apple.description` (the filter at line 151 drops every all-caps line and every short "Label:" line before any check runs; the old whole-text check would have read them, so this is a weakening); (c) "Reserve a table at any bar straight from your plan", "Chat inside the plan and see live maps of where your friends are", "Tilly answers in Swahili and Sheng and reserves your table", "Takes are checked by our team before they go live" (a false pre-post filter, Apple 1.2) and "Plansy is for people aged 13 and over who plan nights out" (an allow-listed truth edited into a false one) all pass because one row keyword (`\bplan\b`, `\bchat\b`, `\btilly\b`, `\btakes?\b`) anywhere in the sentence clears it; (d) "Plansy takes M-Pesa." passes because `\btakes?\b` (line 108) also matches the verb. Fix: run `BANNED` over name, Google title and each keyword too; stop skipping all-caps and label lines (check them, or skip only an exact list of the section headings used today); narrow `CLAIM_ROWS` to the exact phrases the copy uses (for example `/^start a plan for /`, `/^chat inside the plan\.$/`) so an added clause fails; add `reserve`, `table`, `live map`, `swahili`, `m-pesa`, `checked by` to the banned list; and reword row 17 to say the test is a guard against known bad phrases, with a person checking each sentence, not proof.
2. [minor] tests/unit/store-listing.test.ts:143 `stripConfirm` cuts from `TO CONFIRM:` to the next full stop or the end of the line, so a claim after a TO CONFIRM with no full stop is never checked. On the scratch copy, adding "Payments: TO CONFIRM: provider; Tilly books tables and takes M-Pesa deposits inside the app" to `review.notes` passed. Fix: end each TO CONFIRM at its own closing mark (a full stop or ")"), fail when a TO CONFIRM line has no end mark, or run `BANNED` over the cut text as well.
3. [minor] docs/store/listing.md:356 Row 8 (permission texts) is `check`, but its action is blocker 13 in section 8, which section 8 defines as "the stores would reject the app today". A row whose action is a blocker should be `not ready`. Fix: set row 8 to `not ready`.
4. [minor] docs/store/listing.md:366 Several statuses and evidence lines are stale against current `origin/main`: (a) row 18, section 2 (line 61) and blocker 8 (line 384) say `apps/mobile/app.json` still has `app.tonightly.dev`; main's `app.json` now has `com.jengalabs.plansy` for iOS and Android (4b4efe4), so row 18 is `ok` and blocker 8 should go; (b) row 9 (line 357) says the privacy labels and Data safety are "Not drafted"; main has `docs/store/data-safety-and-privacy-labels.md` (3e84d81, a draft); (c) row 19 (line 367) says `<site>/privacy/app/` "is being built by another part"; main has `apps/site/src/pages/privacy/app.astro` (ce5e596, marked draft), while the app's privacy link still defaults to a local address (`apps/mobile/src/shell/config.ts:33`); (d) row 22, blocker 11 and the Apple "Age assurance" row (line 271) say the privacy notice claims a date of birth; main's app notice says "It does not ask for your date of birth" (`app.astro:133`), and only `docs/legal/01-privacy-notice.md` still says so; (e) row 11 says nothing on the new icon (072eab6) and screenshot script (9b2eba7). Fix: re-read these rows against main and cite the new files; keep `not ready` where a draft or the domain still blocks.
5. [minor] docs/store/listing.md:351 (and :379) Row 3 (Apple 1.2) and blocker 3 still leave out plan chat. Chat messages cannot be reported: report targets are only take, comment, reply and user (`apps/api/src/modules/takes/contract.ts:235`), and the plan chat has no report action. Main's own data-safety draft lists it as item 5. Fix: name plan chat in row 3 and blocker 3.
6. [minor] docs/store/listing.md:369 Row 21 ("old names out of store copy and screens") is `ok`, but people still see "Tonightly" on main: the sign-in SMS "Your Tonightly code is ..." (`apps/api/src/modules/auth/otp.ts:24`), the SMS sender default (`apps/api/src/config.ts:85`) and invite errors (`apps/api/src/modules/plans/routes.ts:65`, `apps/api/src/modules/crews/routes.ts:60` and `:92`). The App Review reviewer signs in through that SMS. Fix: `not ready`, and add it to section 8.
7. [minor] docs/store/listing.md:276 (and :314) Age rating "Shared location: Yes, 'We're here' tells the plan group". "We're here" sends no location ("no location is sent or kept", `apps/mobile/src/features/night/data/useNightMarks.ts:3`; the API stores only a time, `apps/api/src/modules/night/routes.ts:68` on main), and the Night screen points to WhatsApp for live location. Fix: correct the answer and reason in both stores; 18+ still holds through the other answers.
8. [minor] docs/store/listing.md:31 F14 still marks "photo uploads for Takes" `opens soon`. Photo upload is served (`createUploadLink`, purpose `take_photo`, called from `Composer.tsx`), and main's own data-safety draft declares review photos as collected, so the two store documents now disagree. Only voice notes are refused. Fix: split F14 and mark photos `works`.
9. [minor] docs/store/listing.md:40 (and :355) F23 and row 7 still cite a test file (`onboarding/__tests__/screens.test.tsx:65`) as proof of a screen. The screen is `apps/mobile/src/features/onboarding/screens/Welcome.tsx` (buttons at lines 48 and 52 on main). Fix: cite the screen.
10. [minor] tests/unit/store-listing.test.ts:364 (and :389) Topic checks still use bare substrings `"ai"` and `"user"`, which match "detail", "said", "users", so a deleted AI row would still pass. Fix: whole words or phrases (`/\bai chat\b/`, `/user-generated|user interaction/`).
11. [low] docs/store/listing.md:25 F08 says Tilly answers "from our places and events"; the Ask screen says "I look in our places first, then the web" (`apps/mobile/src/features/ask/AskScreen.tsx:256`). The copy's "sent to a third-party AI service" also leaves out web search. Fix: say so in F08 and check the AI sentence once the provider is named.
12. [low] .handover/plslist-fix1.md:2 The fix ran on Sonnet, medium, and the build on Sonnet, high. `CLAUDE.md` rule 4 puts product docs on Opus. A process note, not a fault in the files.
Tests: pass
Verdict: fix needed

## Old majors

| # | Old major | Result | Evidence |
| --- | --- | --- | --- |
| 1 | `apple.whatsnew` promised in-app feedback | fixed | docs/store/listing.md:133-141 has no feedback line; `google.release_notes` (line 225) has none either. Banned `/feedback|tell us|what you think|we read/` runs on every prose field, and the test "the what's new text promises no in-app feedback" passes. |
| 2 | `review.notes` claimed a consent step and an in-app AI notice | fixed | Line 334 now says the provider is TO CONFIRM and "today it does neither", which matches `AskScreen.tsx` (send at once, header "Your going-out concierge" at line 220, no AI or "can be wrong" text). Row 5 (line 353) and blocker 4 (line 380) both say "say in the Ask screen that Tilly is an AI"; a test reads both. |
| 3 | Claim checks read only some fields; "Book tables" slipped past | still open (in part) | Fixed: every prose field incl. promo, short and review notes is checked, "Book tables", "pay deposits", "after the person agrees" and the old scratch sentences are caught. Still open: name, Google title and keywords are unchecked, all-caps and label lines are skipped, and the keyword-per-sentence mapping lets a false clause through. See finding 1 (ten bypasses that passed). |
| 4 | Row 4 (Google: accept terms before posting) was `check` | fixed | Row 4 is `not ready` with the evidence (line 352); section 8 has item 12 (terms before posting) and item 13 (microphone and contacts permissions). Confirmed in code: nothing in `apps/mobile/src/features/onboarding` or `takes/Composer.tsx` asks anyone to accept terms. Row 8's own status is finding 3. |

Old minor 7 ("from people who went"): fixed. Lines 103 and 201 now say "short reviews from people on Plansy. A Visited mark shows who checked in." The Visited check is real: `Composer.tsx:280-305` asks for consent, then calls `createLocationCheck` (`apps/api/src/modules/takes/contract.ts:400`, served by `mountTakes`).

## Was round 1 earned (decision 144 (6))

- Definition of done with a test per edge case: yes. `.handover/plslist-build.md` self-check names a test per item; `.handover/plslist-fix1.md` names a test per fix.
- Tests and lint pasted: yes. Build: 51 passed, the tests package 310 passed, lint and typecheck clean. Fix: `Tests 67 passed (67)`, lint and typecheck clean. Count lines, not full logs.
- Self-check with known limits: yes, in both hand-overs. The fix's own limits (keyword-per-sentence, name/title/keywords unchecked, allow-list truths not re-checked) are honest; finding 1 judges them.

## Checks run in this session

- `timeout 900 pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- `timeout 900 pnpm --filter @tonightly/tests exec vitest run unit/store-listing.test.ts`: `Test Files  1 passed (1)`, `Tests  67 passed (67)`.
- `timeout 900 pnpm --filter @tonightly/tests lint`: `eslint .`, no output, exit 0.
- `timeout 900 pnpm --filter @tonightly/tests typecheck`: `tsc --noEmit`, no output, exit 0.
- Not run: the full suite (brief). No GitHub Actions were run or changed.
- Attack on the claim check: eleven false lines put into `apple.name`, `apple.keywords`, `apple.description` and `review.notes` of a working copy; the file still ran 67 of 67 green. Restored with `git checkout -- docs/store/listing.md`; `git status` clean. Nothing committed.
- Earlier cases: the old whole-text banned check read every line of description, full, whatsnew and release notes. The new one skips all-caps and short "Label:" lines and allow-listed sentences. The skip of caps and label lines is a weakening (finding 1 (b)). Every other old case is kept or widened.
- Every cited path in the document exists on `origin/main` (only the new test file is not on main yet). Cited lines checked on main: `Data.tsx:104`, `privacy/contract.ts:55`, `me/data/routes.ts:90`, `place/sheets.tsx:208`, `01-privacy-notice.md:100`, `config.ts:84`, `Account.tsx:148`, `02-terms-of-use.md:17` say what the rows say.

## How every copy sentence was checked

Each sentence of `apple.promo`, `apple.description`, `apple.whatsnew`, `google.short`, `google.full`, `google.release_notes` and `review.notes` was traced to a screen in `apps/mobile/`, then to a route in `packages/contracts` or a module contract, then to its mount in `apps/api/src/app.ts`, on the branch and on `origin/main`.

| Sentence (fields) | Result | How checked |
| --- | --- | --- |
| Start a plan for dinner, drinks, an event or a night out | true | `NewPlan.tsx` occasion picker; `Occasion` enum in `packages/contracts/src/plans.ts:4` (dinner, drinks, night_out ...); plan routes mounted |
| Share a link so friends can join and say what time suits them | true | `Members.tsx`, guest join (`guests/routes.ts`, moved on main), `PlanHome.tsx:125` `TimeAnswer` and "What time works for you?" sheet |
| Suggest places and events; everyone votes; by list or by swiping | true | `Pitch.tsx`, `Vote.tsx`; pitch and vote routes mounted |
| Chat inside the plan | true | `PlanHome.tsx` chat; chat routes mounted |
| Explore places and events around Nairobi; search; save | true (data caveat F05) | `ExploreScreen.tsx`, `SearchScreen.tsx`, `hub/saves.ts`; place, discovery and save routes mounted |
| Read Takes from people on Plansy; a Visited mark shows who checked in | true | `PlaceTakes.tsx`, the Visited badge in `TakeBlock.tsx`, `Composer.tsx:280-305`; `createLocationCheck` in the takes contract, `mountTakes` |
| Write a Take about where you went | true | `Composer.tsx`; `mountTakes` |
| Tilly is our AI helper; type and Tilly suggests places and events | true (fixture answers until model keys, F08) | `AskScreen.tsx`; `mountAsk`. Also searches the web (finding 11) |
| Tilly is an AI and can be wrong (store copy only) | fair in store copy | The app itself does not say it; row 5 and blocker 4 cover that |
| What you type is sent to a third-party AI service | true once keys are set; web search not named | privacy notice line 100 `[provider]`; finding 11 |
| Tap "We're here" so your group knows you arrived | true | `Night.tsx:283`; `nightHere` stores a time and everyone in the plan sees the marks (`night/routes.ts`) |
| Tap "Home safe" when you get home | true | `HomeSafe.tsx`; on main it also tells the crew (86ccbc8) |
| Square up: work out who owes what | true | `SquareUp.tsx`; Square up routes mounted; no money passes through the app |
| Plansy asks before it uses your location; you can say no | true | Explore asks C-LOC first (`explore/hub/location.ts:209-226`, the phone is asked only after a yes); Takes asks first (`Composer.tsx:282-284`, `:548`); onboarding's `devicePermissions.location()` is commented "only after the person said yes" and no onboarding screen calls it |
| You sign in with a code sent to your phone | true in code; SMS is a mock (row 13) | `sign-in.tsx`, `shell/session.ts`; auth routes mounted |
| Plansy is for people aged 18 and over | policy | Terms line 17; no age check in the app (row 22) |
| Launching first in Nairobi, Kenya | consistent | Nairobi defaults in `explore/hub/location.ts` and `packages/geo` |
| Plansy is not the venue; bookings are the venue's | true | `place/sheets.tsx` "You book with the venue directly" |
| Plansy takes no payments in this version | true | No purchase, billing, StoreKit, Stripe or RevenueCat code or package in `apps/mobile` (searched on the branch) |
| No password, no Google or Apple sign-in in this version | true for sign-in; the buttons still show | `Welcome.tsx:48`, `:52` (row 7, blocker 5) |
| People can report a Take, a comment or a person | true | `takes/Report.tsx`; `createReport`, targets take, comment, reply, user (`takes/contract.ts:235`) |
| `review.notes` TO CONFIRM items (reviewer login, deletion path, provider, block, contact, live API) | correctly marked | Each matches a blocker in section 8 |

`apple.subtitle` ("Decide tonight with friends"), `apple.name` and `google.title` ("Plansy: Plan Your Night Out") and `apple.keywords` make no claim beyond the above today; finding 1 is that nothing stops one being added.

## Checklist rows checked

- Every rule in the research note has a row: deletion (1, 2), user content (3, 4), AI (5, 6), Sign in with Apple (7), permissions (8), privacy forms (9), age rating (10, 11), child safety (12), reviewer login (13), build tools (14), completeness (15), payments (16). Apple's under-13 point has no row; it does not apply at 18+.
- Statuses: rows 3 (plan chat missing, finding 5), 8 (finding 3), 9, 18, 19, 22 (stale on main, finding 4) and 21 (finding 6) are off. Row 17 overclaims (finding 1). The rest are right.
- Every `not ready` row is in section 8 except row 21 (finding 6); row 8's action is there but its status is `check` (finding 3).
- Age rating: both stores end at 18+; questionnaire wording marked unverified; the one wrong answer is shared location (finding 7).
- Field limits match the context pack: Apple name and subtitle 30, promo 170, description and what's new 4000, keywords 100 bytes (`Buffer.byteLength`); Google title 30, short 80, full 4000, release notes 500. All pass.

## Rules

- `CLAUDE.md`: no secrets, client or personal data; no invented company name, domain, email or phone number (`<site>` and `TO CONFIRM` throughout); no AI tool named in the copy; plain English. No `main` or workflow change: the diff adds hand-overs, the report, the document and the test only.
- Nothing was submitted, uploaded or signed up for.
