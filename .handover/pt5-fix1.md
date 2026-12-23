# pt5-fix1

Status: finished

Ran as: opus, effort medium, as the brief asked. No helpers or sub-sessions.

Branch: `claude/pt5-fix1-privacy-zy7ksm` = `origin/main` at `615c97d73` + pt5 (`claude/feedback-button-screen-tracking-rlw2tu`) + these fixes. The merge had no conflict.

## What changed

1. **Major: pictures.** A picture can now be added on four public listing screens only: Trending, Events, an event, and a thing to do. Every other screen has none, and a new screen starts with none. The app hides the button and the API refuses (400). This covers bill split, party, booking, voting, home safe, activity, Me and settings.
   - This list is shorter than the review suggested. The phone's Today and place screens name friends and where they went. The phone's Explore can show that same feed, and Explore and Search have a map. So those four are out too.
2. **Minor: typed links and numbers.** Links are taken out however they start: `https://`, `plansy://`, no start at all, straight after a word, or only the private path. Numbers written with slashes or long dashes go too.
3. **Minor: the form and the tester notice.** The form now says who reads it, how long it is kept and that deleting the account removes it. `docs/legal/19-tester-privacy-check.md` has a new row 44 and a line in `T-NOTICE-1` in English and Kiswahili. **These are draft words for Nilay and the advocate. The Kiswahili needs a fluent reader.**
4. **Minor: the database step** is now `20261224020300_pt5_01_feedback.sql`.
5. **Lows.** Dates with a full year and `KES 1 500 000` stay in the words. The weekly read asks the database for the first 100 pictures only. The admin README is corrected.

**Found on the way, not in the review.** pt5's database step rewrites the list of things a report can be about. `main` has since added `plan_guest_words` to that list, and pt5 would have removed it. Reporting a friend's typed words on an "I decide" plan would have failed. Three tests caught it. The step now keeps it.

## Tests run

The brief named all tests of each changed package, so those ran, in parts. No GitHub Actions.

| What | Result |
|---|---|
| Contracts | `Test Files 25 passed (25)`, `Tests 354 passed (354)` |
| Admin, unit | `Test Files 16 passed (16)`, `Tests 128 passed (128)` |
| API, part 1 of 3 | `Tests 2 failed, 601 passed, 1 expected fail (604)` |
| API, part 2 of 3 | `Tests 1 failed, 608 passed, 9 expected fail (618)` |
| API, part 3 of 3 | `Tests 1 failed, 670 passed (671)` |
| API, failed files again after the fix | `plans-i-decide-words` + `feedback`: `Tests 47 passed (47)`; `my-data`: `Tests 30 passed (30)`; `cost-map`: `Tests 1 passed (1)` |
| API, WhatsApp | `Test Files 6 failed, 2 passed (8)`, `Tests 9 failed, 64 passed (73)` |
| WhatsApp on `main` without pt5 | `Test Files 5 failed, 3 passed (8)`, `Tests 8 failed, 65 passed (73)` |
| Database (pgTAP), all 69 files | 5,622 ok, 0 not ok in the first run, where `pdig_trends` stopped on a deadlock; alone it gave 47 of 47 |
| Web, all | `Test Files 1 failed, 153 passed (154)`, `Tests 1 failed, 2446 passed (2447)` |
| Web, `pf27fix` + feedback again | `Test Files 2 passed (2)`, `Tests 60 passed (60)` |
| Mobile, all | `Test Files 3 failed, 127 passed (130)`, `Tests 3 failed, 2064 passed, 2 skipped (2069)` |
| Mobile, those 3 files + feedback again | `Test Files 1 failed, 3 passed (4)`, `Tests 1 failed, 156 passed (157)` |
| Type check: contracts, API, admin, web, mobile | no errors |
| Lint on the changed folders (contracts, API, web, mobile) | no errors |
| Web first-screen check | `63 measured, 0 over 300.0 KB; biggest /me at 300.0 KB` (`main` alone: 299.7) |

About the failures:

- **API:** the three in parts 1 and 2 were the database step above, now fixed. `cost-map` timed out while the machine was busy.
- **WhatsApp:** 8 tests fail the same way on `main` without pt5. The ninth, in `consent-race.test.ts`, passed three times out of three alone. The review also saw it fail on `main`. pt5 changes no WhatsApp file.
- **Mobile, still failing:** `src/ui/__tests__/screens.test.tsx`, "Ask (answer)". It fails the same way on `main`: its saved picture lacks the new "Book" button. Not touched here.
- **Web `pf27fix`:** the timing test the review also saw fail once. It passes alone.
- The three API parts were not run again in full after the database step was fixed, only the files that failed.
- The pgTAP files were run with `psql` in the database container, because the usual runner's image could not be downloaded.

## Done when

1. No picture on any screen that shows another person's number, address, money owed or whereabouts, bill split and party included: **yes**. Tests check every screen name in the API and every page and route on web and phone.
2. The minors: **yes**, all three. The notice words wait for Nilay and the advocate.
3. Database step numbered `20261224020300`: **yes**. It ran twice more on the same database with no error.
4. Tests, type checks and first-screen check: **run**. What still fails also fails on `main`.

## Known limits

- The screen name comes from the app, and nobody checks what a picked picture shows. The form asks people not to send one with other people's details.
- Code cannot spot a typed name.
- A long number that might be a phone number is taken out, so `1500-2000` or `24/12/26 19:30` goes.
- `/me` on the web is at the 300 KB limit. The next change to it will probably go over.
- A weekly file someone saved is a copy. Deleting an account does not reach it.
- Not checked: a real phone, a signed-in visit in a browser, the admin database tests, and the API's separate module runs (takes, ask, seen and others).

## What is left

- Nilay and the advocate: approve the notice words and the 3-year time.
- `main`: the 8 WhatsApp tests and the "Ask (answer)" picture need their own fixes.
- Landing order: database step, API, web and console, then a new phone build.
