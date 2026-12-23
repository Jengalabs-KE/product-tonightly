# Check of pt5, fix round 1

Blockers: 0
Majors: 1
Minors: 0
Lows: 3
Tests: fail (11 tests, and the same 11 fail on `main` without pt5; nothing fails because of pt5)
Verdict: one more small fix needed. The major is closed on every screen but one: the event page on the phone.

Checked: `claude/pt5-fix1-privacy-zy7ksm` at `ee31c10b6`, merged locally with `main` at `6db548251`, then again at `40d5c1d1a` when `main` moved. Both merges are clean. Neither was pushed.
Database step: `20261224020300_pt5_01_feedback.sql`, as asked. No other branch uses that number, and it comes after the last one on `main`.
Checker: a fresh session that did not build, review or fix this.

## The questions asked

| Question | Answer |
| --- | --- |
| Is the major closed on every screen, web and phone? | **Web: yes. Phone: all but the event page** (finding 1). Bill split, party, booking, voting, home safe, Me and every other screen have no picture button, and the API refuses one (400). |
| Are the minors done? | **Yes, all three.** Links and spaced numbers go. The form says who reads it, how long it is kept and that deleting the account removes it. The database step has its own number. |
| Are the lows done? | **Yes, all three.** Full dates and `KES 1 500 000` stay, only the first 100 pictures are read, and the admin README is right. |
| Did the fix break anything? | **No.** "Report a problem" has the same fields and words on web and phone. The list of things a report can be about keeps `plan_guest_words`. |

## Findings

1. [major] packages/contracts/src/feedback.ts:52 A picture can still be added from the event page, and on the phone that page shows people. Its "Takes" tab (`apps/mobile/src/features/event/EventScreen.tsx:129`) is the same part the place page uses. It shows each writer's first name, their words and "Visited", with a "People I follow" view. A Take its writer shares with friends only shows there too. The fix left the place page out for this reason, and its own comment says these screens have nobody's name or whereabouts on them.
   - **What it means:** a tester's picture can hold a friend's name and where they went. Our team sees it, and it is kept for up to 3 years, even if the friend deletes their account. That is the harm round 1 described. No phone number or address shows there.
   - **Tried:** with made-up data, the phone's event page drew a Take with its writer's name, and the rule for that same page allowed a picture. The phone test for pictures lists this page as allowed.
   - **Also there:** the Ask Tilly panel opens over this page, and the fix keeps pictures off Ask Tilly.
   - **Smallest fix:** take `event` out of `FEEDBACK_PICTURE_SCREENS`. Then change the three tests that name it (web, phone, API) and row 44 of `docs/legal/19-tester-privacy-check.md`. Trending, Events and a thing to do can stay: I read all three on web and phone, and none lists people.
2. [low] apps/mobile/src/features/place/sheets.tsx:142 and apps/web/src/consumer/components/PlaceActions.tsx:154 "Pitch it to a plan" opens over an event or a thing to do and lists the tester's plans by title. A title someone typed can hold a name. The form already asks people not to send that. Fix only if Nilay wants no picture at all from a thing to do.
3. [low] apps/api/src/modules/feedback/routes.ts:35 A phone number typed with commas, underscores or colons between the digits stays, and so does one in non-Latin digits. Few people type numbers that way. Smallest fix: allow those marks between digits, and match any digit.
4. [low] apps/web, `/me` The first screen is 300.0 KB of the 300.0 KB allowed (`main` alone: 299.7). It passes, but the next change to that page will probably fail the check.

## Tests run on the merged copy

On `main` at `6db548251` plus the fix, unless the row says otherwise.

| What | Result |
| --- | --- |
| Contracts | `Test Files 25 passed (25)`, `Tests 355 passed (355)` |
| API, part 1 of 3 | `Test Files 49 passed (49)`, `Tests 614 passed, 1 expected fail (615)` |
| API, part 2 of 3 | `Test Files 1 failed, 47 passed (48)`, `Tests 10 failed, 604 passed, 9 expected fail (623)` |
| API, part 3 of 3 | `Test Files 1 failed, 47 passed (48)`, `Tests 1 failed, 671 passed (672)` |
| API modules: takes, ask, seen, advisory, consents, editorial, freshness | 35 files, 377 tests passed |
| API, WhatsApp | `Test Files 2 failed, 8 passed (10)`, `Tests 2 failed, 80 passed (82)` |
| **API, WhatsApp, on the newer `main`** | **`Test Files 10 passed (10)`, `Tests 82 passed (82)`** |
| Database (pgTAP), all 70 files | 5,662 checks: 5,660 ok, 2 not ok |
| Admin, unit | `Test Files 16 passed (16)`, `Tests 131 passed (131)` |
| Admin, database | `Test Files 8 passed (8)`, `Tests 156 passed (156)` |
| Web, all | `Test Files 1 failed, 157 passed (158)`, `Tests 2 failed, 2480 passed (2482)` |
| Phone, all | `Test Files 1 failed, 133 passed (134)`, `Tests 1 failed, 2102 passed, 2 skipped (2105)` |
| Type check: contracts, API, admin, web, phone (both merges) | no errors |
| Lint: the same five | no errors |
| Web first-screen check | `63 measured, 0 over 300.0 KB; biggest /me at 300.0 KB` |
| Newer `main`: contracts | `Test Files 26 passed (26)`, `Tests 357 passed (357)` |
| Newer `main`: feedback, guests, weekly, "I decide" words, removed listings | `Test Files 17 passed (17)`, `Tests 277 passed (277)` |
| The database step, run twice more on the same database | no error |

About the failures:

- **Fail on `main` too, 11 tests:**
  - 10 in `apps/api/test/contract/plans-late-close.test.ts`. I ran them between 18:10 and 18:25 in Nairobi and did not find the cause. The time of day is worth checking first.
  - 1 in the phone's `src/ui/__tests__/screens.test.tsx`, "Ask (answer)". The fix session saw it too.
- **WhatsApp:** the same 2 failed on `main` without pt5. `main` has since fixed both.
- **Web, 2 in `pf27fix.test.tsx`:** the timing test both earlier sessions saw. It passed three times out of three alone.
- **API, `removed-match.test.ts`:** failed once on a busy machine, then passed twice. I did not find the cause.
- **Database, 2 in `ps11_guest_pitches_test.sql`:** see below. Not pt5.

## Found on `main`, not from pt5

**Deleting a plan that has a guest's pitch can fail, depending on the database.** When a plan is deleted, its guests and pitches go too, in an order set by internal numbers the database hands out. In one of my two test databases the guests went first, and the delete was refused. In the other, and in one built from `main` alone, it worked. So a new or rebuilt server could get the bad order. It needs its own fix: the step that withdraws a guest's pitches (`private.ps11_withdraw_guest_pitches`) should do nothing when the plan itself is going. I did not check whether account deletion can meet it.

## Not checked

- A real phone, and a signed-in visit in a browser.
- The full API, web, phone and database runs on the newer `main` (`40d5c1d1a`). That one commit touches voting, one contracts file and two WhatsApp tests, and shares no file with pt5.
- The Kiswahili words in the tester notice. They need a fluent reader, and all the notice words wait for Nilay and the advocate.
