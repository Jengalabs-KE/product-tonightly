# pt2-fix1: tester privacy check, fix round 1

Status: finished

Ran as: opus, effort medium.
Built on the pt2 docs branch, with `origin/main` at `0f6436e4c` merged in (PF37a and PF37b are in it). Review answered: `.review/pt2-r1.md` (copied here). This fix round is not reviewed yet.

## Answer in one line

All ten majors and minors 11 to 19 are closed in `docs/legal/19-tester-privacy-check.md`. The advice has not changed: do not invite real people yet. No code was changed.

## What changed

- `docs/legal/19-tester-privacy-check.md`: the fixes below.
- `.handover/pt2.md`: one line about the test sign-in now says only that it is not safe for real people (finding 17).
- `.review/pt2-r1.md`: the review, copied.

## How each finding was closed

Majors:

1. **Who can see a plan: closed.** Both languages now say that anyone with the plan link can see the plan and some first names, and that anyone who opens the test site can read reviews. Rows 13, 14 and 23 now say exactly what shows.
2. **Full deletion promised: closed.** Both languages now say that we keep a few records for up to 7 years, and that backup copies go within 14 days after the deletion.
3. **Outside services: closed.** New row 42, a notice paragraph in both languages (OpenFreeMap, Expo, Apple, Google, Cloudflare), and section 29(d) and regulation 4(1) in section 2 and question 7. Push and Cloudflare are in brackets until the server is checked.
4. **Bookings that are real: closed.** The notice says Tilly's bookings are pretend and that calling or messaging a place yourself is real. Section 3 has a row for the self-booking buttons, tied to PT4's check. Section 6 has line 24.
5. **Missing stored items: closed.** New rows 35 to 40: crews, names typed into a plan, approval taps, review fingerprints, the helper action log and moderation reasons. The hand-clear list and section 6, line 2 are updated. Approval taps and the helper log are named as kept on purpose, for the advocate to confirm.
   - Added to the review: a 90-day clean-up for review fingerprints exists, but nothing runs it.
6. **Kept on the phone: closed in the document.** New row 41, section 6 line 23 and deletion steps 6 and 7.
   - Different from the review: the app now reads bill splits from the server. Only older builds could have left one on the phone.
   - Added to the review: the browser also keeps a night card and the terms tick after sign-out.
7. **Handing a plan over: closed.** Step 4 now says "Leave this plan", on the web only, and that "Can't make it" does not hand over.
   - Added to the review: in an "I decide" plan the organiser has no leave button, only "Call it off".
8. **Notice for a friend who joins by link: closed.** New `T-NOTICE-2` in English and Swahili.
9. **The 60-day rule: closed in the document.** Section 31(5) and regulations 51 and 52 are in question 5, and the wait is one of the six things that come first. We read these texts again in the official copies.
10. **Delete screens: closed in the document.** Both screens are in section 6, line 2. Line 3 takes only the sentence about plans.

Minors:

11. Row 29 names the staff roles that can read Tilly's rows. Closed.
12. Step 8 names `overdue_promises` and the 36 hours. Closed.
13. One sentence at the top marks every legal point for the advocate to confirm. Closed.
14. The one-box question is beside the consent words and is question 6. Closed.
15. The web is named for the terms tick, in the consent notes, line 21 and rows 4 and 41. Closed.
16. Row 15 mentions open voting. Closed.
17. The document says only that the test sign-in is not safe for real people. The sign-in row in section 3 and question 1 are shorter too. Closed.
18. Rows 21 and 24, steps 3 and 9 and section 6 line 2 match PF37a. Section 4 asks to confirm that staging has the new migration. Closed.
19. Row 7 names `routes.ts` and lists every field. Row 9 named no file for this, so it did not change. Row 12 names none either. Closed.

## Follow-ups that need code (none changed here)

- **Finding 6.** Call `forgetNightData` and `forgetPlanData` at sign-out in `apps/mobile/src/shell/Shell.tsx`. Clear the terms tick there too, once the server keeps it. On the web, clear the saved night card at sign-out in `apps/web/src/consumer/session/SessionProvider.tsx`.
- **Finding 10.** Change the words on both delete screens: `apps/web/app/(consumer)/me/privacy/_parts/DataRights.tsx` and `apps/mobile/src/features/settings/Data.tsx`. Or clear the leftovers in a new migration that replaces `private.delete_account`, and carry PF37a's steps in it.
- Schedule `runTakesNightly`, so visit checks go after 7 days and review fingerprints after 90.
- PT4: decide on the self-booking buttons (question 11).

## Follow-ups that need other documents

- `docs/legal/00-kenyan-rules-register.md` (K9) and `docs/legal/dpia/README.md`: they explain the 60 days from regulation 51 only.
- `docs/legal/README.md` still needs its row for this document, and `STATUS.md` its line. Both texts are in `.handover/pt2.md`; "eight" questions is now eleven.

## Tests run

No project tests: only documents changed, and no test reads the file.

Checks run on the document:
- Every repository path in it exists: `missing paths: []`
- Every table row has the right number of cells: `bad rows: []`
- Row numbers are complete: `section 1 rows ok: True`, `section 6 rows ok: True`
- Each English and Swahili notice pair has the same number of paragraphs and brackets.

No database was started. The new rows were read in the code, so they do not carry the **[tested]** mark. The PF37a facts are marked tested from the review's run (`pf37a ok=35`).

## Done when

- All ten majors fixed, each checked in the code: yes.
- Minors 11 to 19: yes.
- English and Swahili say the same: yes, line by line, by our own reading. A fluent Kenyan speaker must still read them.
- No open gap described as a way in: yes.
- Nothing says legal or cleared; legal points are for the advocate: yes.
- Findings 6 and 10 listed as code follow-ups: yes.
- Yes or no questions kept at the end, new ones added: yes. The eight are kept; 1, 3, 4, 6 and 8 were updated, and 9, 10 and 11 are new.

## Known limits

- The live staging server was not looked at. The country, host, push, tunnel and backup schedule are still to check there.
- Buttons and screens were read in the code, not tapped.
- Whether each outside service keeps the data, and for how long, was not checked.
- The notices are true only after PT1 and the "before" steps in section 4.
- The list at the end is now eleven lines, not the eight PT2 aimed for.

## What is left

- Review, then landing.
- Nilay: the eleven answers.

## Founder said

Nothing typed in this session beyond the brief.
