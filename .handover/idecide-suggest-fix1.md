# idecide-suggest-fix1: hand-over

Status: finished

Task: fix both majors of the first review of typed suggestions on an "I decide" plan (`.review/idecide-suggest-r1.md`, copied here). 23 Dec 2026.
Model and effort: as set in the launch brief, effort medium. The model's name is left out of this file and given in the session's reply.
Built on `idecide-suggest-90m0m2` with `origin/main` at `b6934a8d4` merged in. No conflicts.
Next: a second review by a session that did not write this, before landing.

## Founder said

Nothing typed in this session.

## What changed

**Major 1: the next organiser read words that were not meant for them.** Typed words now go whenever the plan's organiser changes, not only when the account is deleted. This holds for a co-organiser and for a plain member who takes over. The guest sees that theirs is gone and can type again for the new organiser. Copies the safety desk holds are not touched.

**Major 2: neither limit held after a guest's row had gone.** A new table, `plan_guest_counts`, has one row per plan: how many texts were typed, and the times of link joins in the last hour. It holds nothing about who.
- **Typed texts:** still 5 per guest, and now 40 per plan for all guests together (`GUEST_WORDS_ALL_GUESTS` in `packages/contracts/src/i-decide.ts`). At 40 the box closes on the page. Another time and another place still work.
- **Joins:** the 20 an hour now counts each join as it happens. A guest who deletes their data, or is removed, still counts for that hour. The wait message is the same. A new link starts a new count, as before.
- "Delete my data" deletes the same things as before.
- The nightly job clears old join times. The row goes with the plan.

**Minor 8 (same lines):** a plan with no organiser takes no typed texts, because nobody would read them.

**Database step:** renamed to `supabase/migrations/20261224000500_idecide_suggest_01_words.sql`. It is still one step and has never been on main. It copies in the joins of the hour before it runs.

The privacy drafts (`docs/legal/01`, `08`), `plan/25` and `supabase/README.md` say the same as the code.

## Tests that failed first

Run on the old code, before the fix: `Tests 9 failed | 19 passed (28)`. Four of the nine failed only because the new table did not exist yet. These show the faults themselves:

| Fault | Test | Before the fix |
| --- | --- | --- |
| 1 | "the next organiser (a co_organiser before) reads nothing typed for the last one..." and the same for a member | they read both texts |
| 1 | database: "the next organiser gets none of the words typed for the last one" | not ok |
| 2, texts | "holds after guests delete their data and join again..." | the 41st text was taken |
| 2, joins | "a join still counts after the guest deleted their data or the organiser removed them" | the 21st joined |
| Minor 8 | "a plan with no organiser takes no texts" | the box was open |

Two older tests moved a guest's join time to check the hour. They now move the time in the plan's count. What they check is the same.

## Tests run

The brief asks for all tests of each changed package, so those were run whole.

- Contracts, whole package: `Test Files 25 passed (25)`, `Tests 354 passed (354)`.
- API, the two changed files: `Test Files 2 passed (2)`, `Tests 49 passed (49)`.
- API, whole package in three parts, each on its own database: `Test Files 47 passed (47)`, `Tests 569 passed | 1 expected fail (570)`; `Test Files 46 passed (46)`, `Tests 541 passed | 9 expected fail (550)`; `Test Files 46 passed (46)`, `Tests 656 passed (656)`. The 10 "expected fail" are marked so in tests this branch did not touch.
- Database, all 69 files: 5623 ok, none failed. Among them `idecide_suggest_words` 56, `pfgdel_guest_deletion` 29, `001_coverage` 1901.
- Web, pages that show typed words and the guest's data: `Test Files 3 passed (3)`, `Tests 68 passed (68)`. No web code changed.
- Types: contracts, api, web clean. Lint of the changed api and contracts files: clean. All 140 database steps build from zero.
- Not run: the rest of the web tests, the admin and phone tests, the browser walks. The local database ran without the sign-in and storage servers.

## Done when

| Line | Result |
| --- | --- |
| Start from the build branch, merge main | Done |
| First review copied in | Done |
| Both majors fixed, each with a test that failed first | Done |
| Minors only where small and in the same lines | Minor 8 only |
| All tests of each changed package | Done, see above |
| Database step numbered 20261224000500 | Done |

## For Nilay

- **Is 40 typed texts per plan right?** I chose it to match the other caps on a plan (40 people, 40 waiting texts, 40 questions to Tilly a day). It counts edits. A big group could reach it, and so could one person who keeps rejoining. It is one setting.

## Known limits

- A guest page left open through a change of organiser still shows the old name until it reloads. A text sent from it goes to the new organiser.
- The guest is not told why their text went when the organiser changed.
- Seen on main, not fixed here: after a change of organiser, the new one's first name shows on the link although only the first one agreed to it (see the end of the review).
- At landing, check again that no other step replaces `private.retention_sweep()` or `reports_target_table_check` (see the review).

## Left

- Minors 3 to 7 and 9 to 11 of the first review.
- The second review.
