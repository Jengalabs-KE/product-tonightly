# idecide-suggest: hand-over

Status: finished

Task: on an "I decide" plan, a guest may type a suggestion; only the organiser decides. 23 Dec 2026.
Ran as: opus, effort medium (as launched).
Next: the independent review the brief asks for, before landing. Only the session that wrote this has checked it.

## Founder said

Nothing typed in this session.

## What changed

- **Guest page.** "In your own words" beside "Another time" and "Another place". A note above the box says who sees it, when it is deleted, what is kept if it is reported, and "Please do not add phone numbers or private details". Send, Edit, Delete. Delete works after a No, after "It's on", and when the plan is off or over.
- **Organiser's page.** A card "In their own words". Beside each text: Change the time, Change the place, Hide / Show again, Remove, Report. The two changes open the ordinary form as the plan stands.
- **Change the place** is new for the organiser (`POST /plans/:id/i-decide/place`). Before this, an "I decide" plan could change its place only by taking a guest's listed place.
- **Database.** `supabase/migrations/20261224000500_idecide_suggest_01_words.sql`: `plan_guest_words` (the live text) and `plan_guest_word_reports` (the desk's copy). The nightly `retention_sweep` has one more step, `plan_guest_words`.
- **Desk.** The Moderation page of the admin console shows the reported words as plain text.
- **Joins per hour.** One setting, `GUEST_JOINS_PER_HOUR = 20` in `packages/contracts/src/guests.ts`. `JOIN_PER_PLAN_HOUR` is gone.
- **Switches.** `I_DECIDE` as before. `I_DECIDE_WORDS` for typed words alone. Not set: both off in production. Off stops new texts; texts already sent can still be read, hidden, reported and deleted.
- **"Words are never stored"**: corrected in the contracts, the API comments and `plan/25`. `.handover/idecide.md` is a record of its day and is left as it was.
- **Privacy drafts** (still marked for the advocate): `docs/legal/01`, `07` (new notice N-GW), `08` (new row P33), `19` (rows 20 and section 4), `docs/product/12`, `docs/store/data-safety-and-privacy-labels.md`, `plan/25`, and the web page `/privacy`.

## Main was merged into this branch

While this ran, main got "a guest without an account can delete their data" (pfgdel) and later migrations. I merged `origin/main` (55b1cafbd), with no conflicts, because the two touch the same data:

- The migration was renamed, so it comes after main's latest (`20261223210000`).
- `/p/<code>/my-data` now lists what the guest typed, and says that a reported text stays with the safety desk for 3 years.
- "Delete my data" deletes the typed text. pfgdel's own database test names the new table, and names the desk's copy as the one exception.

## Rules and their tests

API tests are in `apps/api/test/contract/plans-i-decide-words.test.ts` ("words" below), database tests in `supabase/tests/idecide_suggest_words_test.sql` ("pgTAP"), the walk in `apps/web/app/(guest)/_e2e/i-decide-words.e2e.ts` ("walk").

| Rule | Test |
| --- | --- |
| 1. Short plain text | words: "keeps 140 characters after tidying, refuses 141, and counts an emoji as one in the API and the database"; "takes text and nothing else". pgTAP "The text". `packages/contracts/test/i-decide.test.ts`. Walk: 141 is refused on the page |
| 2. One at a time, 5 at most | words: "a new one replaces the last, of either kind, and the same text again is not counted"; "stops at five, deleted ones included, also when they arrive together" |
| 3. Plain text everywhere | words: "gives back hostile text as the letters typed, and fetches nothing". Page tests in `apps/web/app/(guest)/_tests/i-decide.test.tsx`, `src/consumer/plan/_tests/i-decide.test.tsx`, `apps/admin/test/unit/moderation.test.tsx`. Walk: no link, no script, no request |
| 4. Who sees it | words: "the organiser with a first name or Guest, and the guest; nobody else, anywhere". pgTAP "Who can read". Walk: another guest does not see it; the message to send does not hold it |
| 5. The organiser decides | words: "a typed suggestion changes nothing on the plan, whatever it says"; "the organiser changes the place by their own tap, with the checks of any place". Walk: the time form opens at 7pm although the text says 8:30 |
| 6. Hide, remove, delete | words: "the organiser hides, shows again and removes..."; "a guest deletes their own after a No, after It's on, when it is off and when it is over; another guest cannot"; "another plan's guest or organiser cannot touch it, by any route" |
| 7. Report | words: "uses the reasons the app has"; "goes to the staff queue once, leaves the plan at once, and only the desk can read the copy". pgTAP "A report keeps a copy" and "The clock" (3 years) |
| 8. Deletion | words: "goes on the 30th day after the plan's date by the nightly job; a reported copy stays"; "goes when the organiser undoes a claimed name". pgTAP "Deletion" (guest, plan, organiser's account). `apps/api/test/guests/my-data.test.ts`: "what they typed is shown and goes; a reported one is only in the safety desk's copy" |
| 9. Never sent on | words: "is in no other table, log or export after a night of the plan, and Tilly's answer does not hold it"; "only its own file reads the table: not Tilly, the booking agent, WhatsApp, pushes, email or analytics" |
| 10. The note before typing | Guest `_tests/i-decide.test.tsx`, block "in your own words". Walk: the note is there before anything is typed |
| Joins per hour | words: "the 20th joins, the 21st is told when to try again, and people on the plan are not affected" |
| Second switch | words: "off: no new ones, the box is closed, the rest works..." |

The period: 30 days after the plan's date is the shortest already written for a guest's or member's private plan answers (`docs/legal/08`, row P4).

## Tests run (only the changed files and those beside them, after the merge)

- Contracts, whole package: `Test Files 25 passed (25)`, `Tests 354 passed (354)`.
- API (`test/guests`, plans-i-decide, plans-i-decide-words, plans-guests, guest-gone-pitches, route table, coverage, limits): `Test Files 14 passed (14)`, `Tests 193 passed (193)`.
- Web (`src/consumer/plan`, `app/(guest)`): `Test Files 48 passed (48)`, `Tests 900 passed (900)`. Seven stored page drawings were updated in the last round; the only differences are one reworded sentence and the taller report sheet.
- Admin unit: `Test Files 14 passed (14)`, `Tests 112 passed (112)`.
- Database: `idecide_suggest_words_test` 43 ok, `pfgdel_guest_deletion_test` 29 ok, `pt38_limits_test` 13 ok, `001_coverage_test` 1885 ok; none failed.
- Browser walk on the real API, phone 390 and laptop 1440, light and dark: `i-decide-words` `4 passed (32.3s)`; `i-decide` and `my-data` together `8 passed (51.7s)`.
- First screens: `63 measured, 0 over 300.0 KB; biggest /me at 298.2 KB`.
- Types: contracts, api, web, admin clean. Lint: contracts, and the changed folders of api and web, clean. Web production build: clean.
- Not run: the full suites, the admin database tests, the phone app's tests (the app reads the contracts and is not changed).

## Done when

| Line | Result |
| --- | --- |
| A guest types, edits and deletes a suggestion | Done: walk, steps 1 and 4 |
| The organiser hides one, removes one, reports one | Done: walk, step 2 |
| The organiser changes the plan by their own tap | Done: walk, step 3, the time and the place |
| An untouched suggestion changes nothing | Done: walk, step 2, and the rule 5 test |
| Rules 1 to 10 each name their test | The table above |
| Screens saved, phone and laptop, light and dark | 40 pictures in `design/idecide-suggest-2026-12-23/`. A long page is stitched from several screens, so the top bar can show in the middle |
| Every sentence on screen is true | Read on the pictures. One was not and is fixed: "Only you see these" now says that the writer sees it too |

## For Nilay and the advocate

1. **A guest asks for deletion under the law, and their text was reported.** Today "Delete my data" does not delete the desk's copy: it stays 3 years, and the page says so before the tap. Is that right, or must some requests delete it?
2. The desk's copy keeps the guest's ID, which after a deletion links to nobody. Is that acceptable for 3 years?
3. Is a notice enough before typing, or is a consent needed? The draft says legitimate interest, marked [A].
4. The guest is not told that their text was reported. It just leaves their page. Should they be told?

## Known limits

- A report cannot be undone by the organiser, and the desk cannot put the text back.
- These reports show in the admin console only, not in the older API staff list, which shows takes, comments, replies and people.
- A guest's data is in no export file, so typed words are not either. The guest sees them at `/p/<code>/my-data`.
- At most 40 typed suggestions wait on one plan.
- Nothing links to `/my-data` from the guest page yet; pfgdel left that line to pfw5 and pf35a.
- `docs/legal/19` still says in rows 5, 20 and section 4 that a link guest has no delete button. pfgdel made that untrue. I changed only the parts about typed words.

## Left

- The review. Then the phone app (task idecide-app).
- To turn it on: `I_DECIDE=on` and `I_DECIDE_WORDS=on`. Production stays off until Nilay says so.

## Line for STATUS.md

> 23 Dec 2026: **idecide-suggest** built, waiting for its review: on an "I decide" plan a guest can type a short suggestion, only the organiser reads it and decides; hide, remove, report, 30-day deletion; joins per hour is one setting (20). Off in production (`I_DECIDE_WORDS`).
