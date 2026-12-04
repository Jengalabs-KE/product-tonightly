# Review: plslist, round 1

Branch reviewed: `origin/oracle/plslist` at b7dcb192, against `origin/main` at 78d1ac25 (`git diff origin/main...origin/oracle/plslist`). Fix diff read on its own: `git diff 8b32337d b7dcb192`. Reviewer: a fresh session that wrote none of this, opus, effort high. This report replaces rev2's round 1 report (still in git history).

Round: 1
Findings: 15
Blockers: 0
Majors: 0
1. [minor] tests/unit/store-listing.test.ts:209 Apple name, Google title and each keyword are checked only against the banned list, so a false claim in words not on that list passes. On a scratch copy `apple.name` "Plansy: Dating and Free Drinks" and `apple.keywords` "nightlife,dating,free drinks,taxi,..." ran 73 of 73 green. Row 17 now says the test is a guard against known bad phrases, so the row does not overclaim. Fix: pin name, title and subtitle to an exact allow set (as `ALLOW` does for prose), and keywords to a listed set, so any change needs a matching test edit.
2. [minor] tests/unit/store-listing.test.ts:226 `SKIP_LINES` are skipped in any claim field and in any piece after a colon split. On the scratch copy the line "- Account deletion." in `apple.description` passed, although F22 (deletion) is `opens soon` and `/\bdelete\b/` does not match "deletion". Row 17's "matches each whole copy sentence to an exact, listed sentence" is not quite true for these words. Fix: skip the all-caps headings only in `apple.description` and `google.full`, and the labels only in `review.notes` when followed by a colon; or add `/deletion/` and similar to the banned list.
3. [minor] tests/unit/store-listing.test.ts:190 Still open from rev2 (its 2): `stripConfirm` cuts from `TO CONFIRM:` to the next full stop or the end of the line. On the scratch copy "Back end: TO CONFIRM: provider; Tilly books tables and takes M-Pesa deposits inside the app" in `review.notes` passed 73 of 73. Only `review.notes` is open to this (the test at line 263 refuses TO CONFIRM in the other prose fields). Fix: end each TO CONFIRM at its own closing mark and fail when there is none, or run the banned list over the cut text too.
4. [minor] docs/store/listing.md:356 Still open from rev2 (its 3): row 8 is `check`, but its action is blocker 13, which section 8 defines as "the stores would reject the app today". Fix: set row 8 to `not ready`.
5. [minor] docs/store/listing.md:366 Still open from rev2 (its 4), checked on main 78d1ac25: (a) row 18, section 2 (line 61) and blocker 8 (line 384) say `app.json` has `app.tonightly.dev`; main's `apps/mobile/app.json:13` and `:17` have `com.jengalabs.plansy`; (b) row 9 (line 357) says "Not drafted"; main has `docs/store/data-safety-and-privacy-labels.md`; (c) row 19 (line 367) says the page "is being built by another part"; main has `apps/site/src/pages/privacy/app.astro`, while the app's privacy link still defaults to a local address (`apps/mobile/src/shell/config.ts:33`); (d) row 22 (line 370), blocker 11 and the Apple "Age assurance" row (line 271) say the privacy notice claims a date of birth; main's app notice says "It does not ask for your date of birth" (`app.astro:133`), and only `docs/legal/01-privacy-notice.md:33` and `:174` still say so; (e) row 11 (line 359) does not mention the icon now on main (072eab61). Fix: re-read these rows against main, cite the new files, and keep `not ready` only where a draft or the domain still blocks.
6. [minor] docs/store/listing.md:351 Still open from rev2 (its 5): row 3 and blocker 3 (line 379) leave out plan chat. Report targets are only take, comment, reply and user (`apps/api/src/modules/takes/contract.ts:235` on main), and main's own data-safety draft lists "No report button on plan chat messages" as a major (`docs/store/data-safety-and-privacy-labels.md:32`). Fix: name plan chat in row 3 and blocker 3.
7. [minor] docs/store/listing.md:369 Still open from rev2 (its 6): row 21 is `ok`, but people still see "Tonightly" on main: the sign-in SMS "Your Tonightly code is ..." (`apps/api/src/modules/auth/otp.ts:24`), the SMS sender default (`apps/api/src/config.ts:85`) and invite errors (`apps/api/src/modules/plans/routes.ts:65`, `apps/api/src/modules/crews/routes.ts:60` and `:92`). The App Review reviewer signs in through that SMS. Fix: `not ready`, and add it to section 8.
8. [minor] docs/store/listing.md:276 Still open from rev2 (its 7): age rating "Shared location: Yes, 'We're here' tells the plan group" (also line 314). "We're here" sends no location (`apps/mobile/src/features/night/data/useNightMarks.ts:3`; `apps/api/src/modules/night/routes.ts:6` on main: "No location is sent or kept"). Fix: answer No in both stores and correct the reason; 18+ still holds through alcohol and user content.
9. [minor] docs/store/listing.md:31 Still open from rev2 (its 8): F14 marks "photo uploads for Takes" `opens soon`, but they are served (`Composer.tsx:126` calls `createUploadLink` with purpose `take_photo`), and main's data-safety draft declares review photos (`data-safety-and-privacy-labels.md:66`). Only voice notes are refused (`Composer.tsx:186`). Fix: split F14 and mark photos `works`.
10. [minor] docs/store/listing.md:40 Still open from rev2 (its 9): F23 and row 7 (line 355) cite a test file as proof of a screen. The screen is `apps/mobile/src/features/onboarding/screens/Welcome.tsx` (buttons at lines 48 and 52 on main). Fix: cite the screen.
11. [minor] tests/unit/store-listing.test.ts:497 Still open from rev2 (its 10): the age rating topic checks use bare substrings `"ai"` and `"user"` (and line 522 uses `"ai"` for the checklist), which match "detail", "said", "users"; a deleted AI row would still pass. Fix: whole words or phrases (`/\bai chat\b/`, `/user-generated|user interaction/`).
12. [minor] docs/store/listing.md:361 Row 13 says "no reviewer bypass in `apps/api/src`", but the API has a staging seeded sign-in (`STAGING_SEED_SIGNIN`, decision 44, `apps/api/src/config.ts` on the branch and on main): on staging any phone number signs in with no code; production refuses to start with it. The row and `review.notes` do not say whether a review build may use staging or why not. Fix: name it in row 13 and blocker 7, and state the choice (fixed reviewer number on production, or a live staging back end for review) as a Nilay decision.
13. [low] docs/store/listing.md:25 Still open from rev2 (its 11): F08 says Tilly answers "from our places and events"; the Ask screen says "I look in our places first, then the web" (`apps/mobile/src/features/ask/AskScreen.tsx:256` on main). Fix: say so in F08, and check the AI sentence in the copy once the provider is named.
14. [low] tests/unit/store-listing.test.ts:335 `apple.category` and `google.category` are not checked at all: on the scratch copy "Book tables and pay deposits in the app." appended to `google.category` passed. These are pickers, not pasted text, so the risk is small. Fix: pin both to exact values, or say in section 4 that they are notes, not copy.
15. [low] .handover/plslist-fix1b.md:2 Still open from rev2 (its 12), now for fix1b too: the fix ran on Sonnet, medium; `CLAUDE.md` rule 4 puts product docs on Opus. A process note, not a fault in the files.
Tests: pass
Verdict: minors only

## Old majors

| # | Old major | Result | Evidence |
| --- | --- | --- | --- |
| rev2-1 (= rev1-3) | Claim check could be got round by normal editing: (a) name, title, keywords unchecked; (b) all-caps and label lines skipped; (c) one row keyword cleared a false clause; (d) "Plansy takes M-Pesa." passed | fixed | (a) `checkCopy` runs `BANNED` on name, title and each keyword (test.ts:209-216); "Plansy: Book Tables, Pay Here" fails. (b) Only an exact, case-sensitive list of today's headings and labels is skipped, after the banned check (test.ts:155, :221-226). (c) `CLAIM_ROWS` is an exact whole-sentence map (test.ts:109); "Plansy is for people aged 13 and over who plan nights out." fails. (d) fails through the map and `/m-pesa/`. Row 17 is now `check` and says "not proof" (listing.md:365). Mutation check run here, since fix1b did not: putting back the skip of name and keywords, an all-caps and label skip, and a `\bplan\b`/`\btakes?\b` keyword fallback made tests (a), (b) and (c) fail (3 failed, 70 passed); restored. Residual gaps are minors 1, 2 and 3. |
| rev1-1 | `apple.whatsnew` promised in-app feedback | fixed | listing.md:133-141 has no feedback line; banned `/feedback|tell us|what you think|we read/`; test "the what's new text promises no in-app feedback" passes. |
| rev1-2 | `review.notes` claimed a consent step and an in-app AI notice | fixed | listing.md:334 says provider TO CONFIRM and "today it does neither". Main's `AskScreen.tsx` still has no AI notice or Ask consent (only the microphone consent, line 200), so it stays true. |
| rev1-4 | Row 4 (accept terms before posting) was `check` | fixed | Row 4 `not ready` (listing.md:352); section 8 items 12 and 13; test "row 4 ... is not ready" passes. |

## Was round 1 earned (decision 144 (6))

- Definition of done with a test per edge case: yes. The build brief's "Done when" is in this brief; `.handover/plslist-build.md` names a test per item, and `.handover/plslist-fix1b.md` names one test per bypass (a) to (d), append cases and row 17.
- Tests and lint pasted: yes. fix1b: `Tests 73 passed (73)`, lint and typecheck clean (count lines, not full logs).
- Self-check with known limits: yes. fix1b says it did not run the new cases against the old check; this review did (mutation check above), and they fail as they should.

## Checks run in this session

- `timeout 900 pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done (esbuild and sharp builds left awaiting approval, as before).
- `timeout 900 pnpm --filter @tonightly/tests exec vitest run unit/store-listing.test.ts`: `Test Files  1 passed (1)`, `Tests  73 passed (73)`.
- `timeout 900 pnpm --filter @tonightly/tests lint`: `eslint .`, no output, exit 0.
- `timeout 900 pnpm --filter @tonightly/tests typecheck`: `tsc --noEmit`, no output, exit 0.
- Attack on a scratch copy of `docs/store/listing.md`: false name, false keywords, a claim hidden after a TO CONFIRM in `review.notes`, an "Account deletion." line in the description and a claim in `google.category` all ran 73 of 73 green (a "Payments:" label was caught by `/\bpay/`). Restored with `git checkout`; `git status` clean.
- Mutation check on a scratch copy of the test file: three weakenings put back; tests (a), (b), (c) failed. Restored; `git status` clean. Nothing of either scratch copy was committed.
- Not run: the full suite (brief). No GitHub Actions were run or changed.

## Rules

- `CLAUDE.md`: no secrets or personal data; no invented company name, domain, email or phone number (`<site>` and `TO CONFIRM` throughout); no AI tool named in the copy; plain English. The diff adds hand-overs, the review, the document and the test only: no `main` or workflow change.
- Nothing was submitted, uploaded or signed up for.
