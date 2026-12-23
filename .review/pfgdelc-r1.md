Round: 1
Findings: 7
Blockers: 0
Majors: 3

DRAFT: three runs wait for the end of the quiet window (see "Still to run"). Checked on the merge of
oracle/pfgdelc (d339dce05) with origin/main (01594096b), on throwaway databases, made-up data.

1. [major] supabase/migrations/20261223110000_pfgdel_01_guest_deletion.sql:61 (delete_guest never touches `plan_messages`)
   Input: guest Zuri is in a bill split; the payer's web or phone app posts it in the plan chat, as it always
   does: "Square up: KSh 4,000 in all. Zuri KSh 2,000. Please send it to ..." (apps/web/app/(consumer)/night/_night/SquareUpPage.tsx
   `create`, split.ts `splitMessage`; phone: features/night/logic/split.ts). Zuri deletes. Name and amount stay in
   the chat for 12 months. The page says the name and bill part go, and does not name this under "What stays". The
   job's test puts the bill in by SQL with no chat post, so its "in NO table" does not cover it. main's
   docs/legal/19 (row 20, table row 5) says a "remove me" route must clear this message.
   Found by reading; the run that proves it is waiting.
   Fix: before the shares are deleted, take "<name> KSh <amount>" of each of this guest's shares (the share's own
   `first_name`, which a later rename does not change) out of that plan's messages that start "Square up"; add the case to the test.
2. [major] same file:61: with the link alone, a stranger removes somebody else's part of a bill
   Input: organiser adds the name Baraka ("they know"), plan booked, organiser splits KSh 4,000 with Baraka (owes
   2,000). A person with only the link taps "Are you Baraka?" (claimGuestName), then deletes. Result: Baraka's share is
   gone, the bill reads "settled", the payer's M-Pesa number is cleared. The payer can no longer see that 2,000 is owed.
   The organiser's own undoGuestClaim on the same set-up keeps the share and the bill open.
   The job kept the name for exactly this reason (a free name can be taken by anyone), but not the share.
   Fix: for `g.kind = 'named'` do not delete the share or blank the ID in the draft; set the share's `first_name` back to the
   organiser's name. Say on the page that the part stays under that name. Add the case to the test.
3. [major] supabase/migrations/20261223110000_*: the number is already used on main (20261223110000_pf25_01_booking_handoffs.sql)
   Input: `supabase migration up` on the merged tree. pf25 applies, then pfgdel fails: duplicate key (version)=(20261223110000),
   and `private.delete_guest` does not exist. `pnpm db:reset` records versions the same way. With pf25 already applied it fails too.
   git reports no conflict. infra/staging/deploy.sh and test-db.sh go by file name, so they do work.
   Fix: rename to 20261223120000_pfgdel_01_guest_deletion.sql (no branch uses a later number today). Nothing else names the file.
4. [low] apps/api/src/modules/guests/my-data.ts:21: a made-up token (`gst_` + 32 x) on a called-off, expired or switched-off
   link gets 401; every other guest route, and no such link, get 404. So it says that the link once named a plan, against
   the comment at line 7. Codes are random, so the harm is small. Fix: on a bad token run `loadPlan` first, then 401.
5. [low] docs/legal/19-tester-privacy-check.md (new on main): row 20, table row 5 and "A friend with no account" say there is no
   delete button. Untrue once this lands. Fix: correct those three lines.
6. [low] same migration:79: `dedupe_key like '%:...'` cannot use an index, so each delete reads all of `notifications` with the plan
   locked. Not measured. Fix: also filter on `type = 'plan_running_late'` and `payload ->> 'planId'`.
7. [low] MyData.tsx `rows`: the API sends when the guest joined (`joinedAt`) and the page does not show it, though it is kept.

## Every point of the brief

| Point | Result, with my own input |
| --- | --- |
| Sees what is kept | Done, but for finding 7. Read at 4 statuses x in, out, invited: 200 each |
| Deletes it all | Not in every case: finding 1. Else yes: real routes, rename after the bill, paid in cash, "late", a search, a Tilly question: 8 tables before, none after |
| Only the same guest session | Yes for a guest's own data; finding 2 for a bill part. Another plan's guest, the link alone, a made-up token, a reset link: refused |
| Says what goes and stays, not undoable | Shown before the tap; wrong on the chat message (1) |
| Plan goes on, nobody told who | Yes: decided stays, count drops by one, the seat offer passes to the next in line |
| Second tap, and at the same moment | No harm: 6 rounds of delete + vote + bill + another delete + join: one 200, no row left, no 500 |
| Same table list as account deletion | Foreign keys, with a test that fails on a new table; chat messages are the gap (1) |
| Rules not written down are asked | Yes, five questions for Nilay |
| Present guest pages untouched, link line given | Yes. Until it is added nobody can find the page |
| Page looked at, phone, light and dark | Claimed; its pictures are gone from the run folder. See "Still to run" |

New tests on the old code (origin/main): 23 of 23 fail, as they should.
Merge with origin/main 01594096b: no text conflict; the number in finding 3 must change.

## Tests run on the merged tree
my-data 23 passed; 10 neighbour API files 155 passed; web guest 322; contracts 346; types and lint clean (11 tasks).
Still to run: proof of finding 1; ten pgTAP files; the job's test with four steps of the deletion taken out.

Tests: pending
Verdict: fix needed (draft)
