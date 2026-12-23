Round: 1
Findings: 11
Blockers: 0
Majors: 2
Minors: 9
Tests: pass

Checked: `idecide-suggest-90m0m2` at `5ad3990ea`, merged locally (not pushed) with `origin/main` at `ce05c6e89`. No conflict.
Reviewer: a session that did not write this code. Made-up data only. "Seen" means it was run on the merged code with a real local database; "read" means it was found by reading.
The feature is off in production (`I_DECIDE_WORDS`), so nothing here is live. Both majors should be closed before landing.

## Majors

1. [major, seen] `supabase/migrations/20261223220000_idecide_suggest_01_words.sql:56-65`. **When the organiser changes, the next organiser reads words that were not meant for them.** The trigger deletes the words only when the organiser's account goes. When the organiser leaves the plan, the role passes to the co-organiser, or to the member who joined first (`apps/api/src/modules/plans/handover.ts:84`). That person got 403 a moment before and now reads every typed text. The guest was told "[first name] sees this. Other people on the plan don't." `plan/25` and the privacy drafts say the same.
   - Reach today: the API allows it and its own tests cover the hand-over, but the web page of an "I decide" plan gives the organiser "Call it off", not "Leave". I found no screen, web or phone, that does it. The phone part of "I decide" is the next task.
   - Smallest fix: run the trigger whenever `organiser_id` changes, not only when it becomes empty (`old.organiser_id is not null and new.organiser_id is distinct from old.organiser_id`). Add one database test and one API test: the words are gone after a hand-over, with a co-organiser and with a plain member.

2. [major, seen] `apps/api/src/modules/plans/i-decide-words.ts:48` and `apps/api/src/modules/guests/routes.ts:50-59`. **Neither limit holds after a guest's row has gone.** "At most 5 typed per guest per plan" is counted on the guest's row. "20 joins an hour" is counted from the guests' rows. Main now lets a guest delete their data, which removes the row (or empties it, for a name the organiser added). Both counts then start again. The new comment says a deleted suggestion "does not give another try"; that is true for Delete, not for "Delete my data". This came with the merge: each part is right alone.
   - Why it matters: 20 an hour is Nilay's own number (DECISIONS #57), and this is text from people with no account. The other limits that still hold are 40 waiting texts per plan, one text at a time per guest, and the general limit on calls.
   - Smallest fix: count both per plan, somewhere that does not go with the guest and holds nothing about them. The code already does this for Ask Tilly: `GUEST.askPerPlan` in `apps/api/src/lib/limits.ts`, "the plan's cap holds when someone leaves and joins again". Keep the count of 5 on the row as it is and add a cap on typed texts per plan. For joins, count each join as it happens. Test both after a guest has deleted their data. The size of the per-plan cap is Nilay's choice.
   - Keep "deleting my data deletes everything about me" as it is. The fix must not keep a guest's ID.

## Minors

3. [minor, read] `apps/web/src/consumer/plan/IDecideHome.tsx`, `IDecideWordsCard.tsx`. **The organiser can act on a text, not on the person.** Hide and Remove work on one text. If the same guest types again, the new text shows, not hidden (seen). The API can remove a guest and make a new link (`removeGuest`, `resetPlanLink`), but no web or phone screen calls either. What is left is "It's on" or "Call it off". The guest's own data page also says "ask the organiser to remove you", which the organiser has no button for. That gap was there before; free text makes it matter more. Smallest fix: a "Remove this person" choice beside Report, on the call that exists.

4. [minor, seen] `apps/api/src/modules/plans/i-decide-words.ts:107-115`. **A text that changed a moment ago cannot be reported.** If the writer edits or deletes it while the organiser is reading, Report answers "That suggestion is gone" and the desk gets nothing, not even that something happened. That is right for the writer's privacy and weak for a threat. Smallest fix: say what to do next in the message. Whether the desk should get a report without the words is a question for Nilay.

5. [minor, seen] `apps/web/app/(guest)/_components/guest/OwnWords.tsx:20` and `:67`. **"Or when you delete it" stops being true on the page two days after the plan.** The link then opens nothing, and the organiser can read the text for about four more weeks. `/p/<code>/my-data` still works in the same browser, but no page links to it (the hand-over says so). If the organiser made a new link after the plan was over, that page refuses the writer too, and the text stays until day 30. Smallest fix: put the "See or delete what we keep about you" line, already written in `.handover/pfgdel-p1.md`, on this page before the feature is turned on, and delete typed words when a link is reset.

6. [minor, read] `supabase/migrations/20261223220000_idecide_suggest_01_words.sql:74-90`. **A reported phone number is kept for 3 years, and staff cannot take it out.** "Shares a phone number or private details" is one of the reasons. The desk's copy then holds that number, often a third person's, and no tool deletes or blanks it. Rule 1 in `CLAUDE.md` promises takedowns within 24 hours. The hand-over's questions for the advocate cover the guest who asks, not the person written about. Smallest fix: when staff close a report with this reason, blank the text in the copy and keep the rest. Add the third person to the advocate's question.

7. [minor, seen] `apps/admin/app/(console)/moderation/page.tsx:41-44`. **The desk can only close these reports.** Both choices save and are logged (seen), and neither does anything else. "Close: it broke the rules" is stored as `warn`, though nobody is warned. The page does not say whether the same guest was reported before on that plan, though the copy holds the IDs. Fine for a first version; name it in the runbook, or show "reported before: n".

8. [minor, seen] `apps/api/src/modules/plans/i-decide-words.ts:35`. **A guest can type to nobody.** When the organiser's account is deleted and the plan stays for its members, the old words go, but the box stays open and still says "The organiser sees this". New words are kept for up to 30 days and no one can read them. Smallest fix: `open` is false, and the call refuses, when the plan has no organiser.

9. [minor, read] `docs/legal/19-tester-privacy-check.md:55`, `:149` and `:250`. **The tester's privacy sheet still says a link guest has "no delete me button".** This branch edited two of these lines and left that sentence, which main has made untrue. The hand-over names it. Smallest fix: correct all three here.

10. [minor, seen] `packages/contracts/src/i-decide.ts:89`. **Joining characters are taken out, so some words are not "as typed".** Persian and some Indian-script words lose the mark that joins or parts letters, and a family emoji becomes three people. Also, 32 characters that stand for nothing pass the page's check and are refused by the database: the guest gets "That value is not allowed." Nothing is stored or counted (seen). Smallest fix: keep U+200C and U+200D between letters or emoji, in both checks, and drop unassigned characters in `tidyWords`.

11. [minor, read] `apps/web/src/consumer/plan/IDecideWordsCard.tsx:31`. **If the list cannot be read, the organiser sees nothing at all.** The card is hidden, as if no one had written. Smallest fix: one line, "We couldn't load what people wrote", with Try again.

## Checked and found right

- **What a guest can write.** One line, 140 characters, plain text. I put every character through the shared check and the database's own: only the 32 in finding 10 differ. Markup and addresses come back as letters. The pages draw them as text, with phone and link detection off.
- **Who sees it.** The organiser, with a first name or "Guest", and the writer. A member, a co-organiser, a stranger, a signed-out caller, another guest and another plan's organiser are refused on every route. The database gives signed-in users no right to the table, nor to the column that counts texts. It is not in the plan, the link preview, chat, pushes, Tilly's answer, logs or an export.
- **Report.** Two taps make one report. The text leaves the plan at once. Only a moderator or the founder reads the copy. Both desk choices save. The copy stays after the guest, the plan and the organiser's account go, and goes with its report at 3 years.
- **Deletion.** "Delete my data" removes the live words, for a guest with their own name and for a name the organiser added. So do removing the guest, undoing a claimed name, resetting the link on a running plan, deleting the plan, deleting the organiser's account, and the nightly job on day 30.
- **The switch.** Off stops new texts only.
- **Change the place.** The same checks as taking a suggestion. Organiser only, before "It's on", and refused from an old page.

## The database step's number

Nothing depends on the old number. I ran the whole set of steps twice: with `20261223220000` (before main's two `20261224…` steps), and renamed to come last. Both build, and the tests pass on both. Applying the renamed step again on top of itself also works, so a database that already has it under the old number is safe.

- The only mention of the number is in `.handover/idecide-suggest.md`.
- It must stay after `20261213120000_pt38_limits.sql`: it replaces the whole of `private.retention_sweep()`, and today's copy equals pt38's plus one step.
- It also replaces the whole list of what can be reported (`reports_target_table_check`). A later step that changes either of these and lands first would be undone without an error. No step on main or on any pushed branch does so today. Look again at landing.

## Seen on main, not from this branch (not counted)

- After a change of organiser, the new organiser's first name shows to anyone with the link, although only the first organiser ticked "Show my first name on the link" (`buildCard`, `hideOrganiser`). Same cause as finding 1; the same fix round could clear `show_name` at the hand-over.

## Tests

On the merged code. All pass.

| What | Result |
| --- | --- |
| Type checks: contracts, api, web, admin | clean |
| Lint, changed files of the same four | clean |
| Contracts, whole package | `Test Files 25 passed (25)`, `Tests 354 passed (354)` |
| API: typed words, "I decide", route table | `Test Files 3 passed (3)`, `Tests 58 passed (58)` |
| API: `test/guests`, plan guests | `Test Files 8 passed (8)`, `Tests 121 passed (121)` |
| API: guest places, coverage, limits, hand-over | `Test Files 4 passed (4)`, `Tests 37 passed (37)` |
| API: privacy, worker, admin | `Test Files 5 passed (5)`, `Tests 48 passed (48)` |
| API: plans started from another plan | `Test Files 1 passed (1)`, `Tests 17 passed (17)` |
| Web: guest pages | `Test Files 31 passed (31)`, `Tests 336 passed (336)` |
| Web: plan pages | `Test Files 17 passed (17)`, `Tests 564 passed (564)` |
| Admin unit | `Test Files 15 passed (15)`, `Tests 119 passed (119)` |
| Database, old number: typed words 43, guest deletion 29, limits 13, coverage 1893, data rights 70, account deletion 35, group loop 132 and 21, seats 32, takedown 66 | none failed |
| Database, new number: typed words 43, guest deletion 29, coverage 1893, data rights 70 | none failed |
| Web production build | clean |
| Browser walk on the real API, phone and laptop, light and dark: typed words and my-data | `8 passed (1.3m)` |
| Browser walk: `i-decide` | `4 passed (39.1s)` |

The branch's own tests pass because none of them covers findings 1 and 2.

Not run: the full suites, the admin database tests, the phone app's tests, the first-screen size check. The local database ran without the sign-in and storage servers, which these tests do not use. The commands were run package by package, because the task runner would not start here ("Exec format error"); the same scripts ran.
