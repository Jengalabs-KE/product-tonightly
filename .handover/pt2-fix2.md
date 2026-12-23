# pt2-fix2: tester privacy check, fix round 2

Status: finished

Ran as: opus, effort medium.
Built on the fix round 1 branch, with `origin/main` at `f086470a8` merged in. Check answered: `.review/pt2-c1.md` (copied here). This fix round is not reviewed yet.

## Answer in one line

Both majors and minors 3, 4, 6 and 7 are fixed in the documents. The advice has not changed: do not invite real people yet. No code was changed.

## What changed

- `docs/legal/19-tester-privacy-check.md`: the fixes below.
- `.handover/pt2.md`: "eight" questions is now "eleven", in the text for `STATUS.md` too.
- `.review/pt2-c1.md`: the check, copied.

## How each finding was closed

1. **Major, bill split keeps a removed friend's name: closed.** Rows 20, 21 and 36, both languages of the link friend's notice, section 4 and section 6 line 5 now say so, with the step to clear it by hand.
   - Added to the check: the payer's app also posts the split in the plan chat, with first names and amounts (`messageFromView` in `apps/web/app/(consumer)/night/_night/SquareUpView.tsx`; `splitMessage` on the phone). So the name stays there too. Clearing `square_up_guest_shares` alone is not enough. The notice and the hand step name the chat as well.
   - The same message keeps the name of a member who later deletes their account. Row 21, step 9 and section 6 line 2 say so.
2. **Major, what the browser keeps: closed.** Row 41 lists the usual spend and areas, the list of plan links and the plans made without an account. Section 6 line 23 has `tonightly.web.answers`. Both languages of the friend's notice have the sentence about the list.
   - Added to the check: the party page and the fallback link page keep their own sign-in, device code and list of plans joined.
3. **Minor, what sign-out clears: closed.** Rows 4 and 41 and the commit in line 3 are up to date.
4. **Minor, who sees it: closed.** Both notices, both languages. The tester's notice also names "we're here" and "home safe". It does not say the M-Pesa number shows only while the bill is open, because the chat message keeps it.
5. **Minor, branch history: not touched.** Settled at landing, as the brief says.
6. **Minor, "eight" questions: closed.** The eight questions for the advocate are unchanged.
7. **Minor, items with no row: closed.** New row 43. Only the moderation notices are in use. No app code saves to the other tables today, and the row says so.

## Tests run

No project tests: only documents changed, and no test reads them. No database was started. The new facts were read in the code, so they do not carry the **[tested]** mark.

Checks run on the document:

```
bad table rows []
paths 49 missing ['infra/staging/backups/nightly/*.dump', 'infra/staging/backups/*.dump']
True 43
True 24
paras 9 9 brackets 5 5 numbers same True
paras 8 8 brackets 4 4 numbers same True
```

The two "missing" paths are patterns for backup files that exist only on the server, not files in the repository.

## Done when

- Both majors fixed, each claim checked in the code: yes.
- Minors 3, 4, 6 and 7 fixed: yes.
- English and Swahili say the same: yes, by our own reading. A fluent Kenyan speaker must still read them.
- Describes what is kept, not how to exploit anything: yes.
- Nothing says legal or cleared: yes.
- The round 2 check is copied into the branch: yes.

## Known limits

- The live staging server was not looked at. Screens were read in the code, not tapped.
- The notices are true only after PT1 and the "before" steps in section 4.
- Clearing a name out of a chat message is a hand change in the database. No tool does it.

## Follow-ups that need code (none changed here)

- Clear `tonightly.web.answers` and the night card at web sign-out in `apps/web/src/consumer/session/SessionProvider.tsx`.
- When a link friend is removed, or a member's account is deleted, clear their name in the split message in the chat. For a friend, clear it in `square_up_guest_shares` too.
- The follow-ups in `.handover/pt2-fix1.md` still stand.

## What is left

- Review, then landing as one new commit (minor 5).
- Nilay: the eleven answers.

## Founder said

Nothing typed in this session beyond the brief.
