Round: 1
Findings: 7
Blockers: 0
Majors: 3

Checked on the merge of oracle/pfgdelc (d339dce05) with origin/main 01594096b, on throwaway databases, made-up data.

1. [major] supabase/migrations/20261223110000_pfgdel_01_guest_deletion.sql:61 (delete_guest never touches `plan_messages`)
   Input: guest Zuri is in a bill split; the payer's app posts it in the plan chat, as web and phone both do
   (apps/web/app/(consumer)/night/_night/SquareUpPage.tsx `create`; phone: features/night/logic/split.ts). Zuri deletes.
   Result: "deleted", and the chat still says "Square up: KSh 4,000 in all. Zuri KSh 2,000. Please send it to ...", for up
   to 12 months. The page says the name and bill part go, and does not name this under "What stays". The job's test puts
   the bill in by SQL with no chat post, so its "in NO table" misses it. main's docs/legal/19 asks for exactly this.
   Fix: before the shares go, take "<name> KSh <amount>" of each of this guest's shares (the share's own `first_name`,
   which a later rename does not change) out of that plan's messages that start "Square up"; add the case to the test.
2. [major] same file:61: with the link alone, a stranger removes somebody else's part of a bill
   Input: organiser adds the name Baraka ("they know"), plan booked, organiser splits KSh 4,000 with Baraka (owes 2,000).
   A person with only the link takes the free name (claimGuestName), then deletes. Result: Baraka's share is gone, the bill
   reads "settled", the payer's M-Pesa number is cleared; the payer no longer sees that 2,000 is owed.
   The organiser's own undoGuestClaim on the same set-up keeps the share and the bill open.
   The job kept the name for this very reason (anyone can take a free name), but not the share.
   Fix: for `g.kind = 'named'` keep the share and the ID in the draft, and set the share's `first_name` back to the
   organiser's name. Say on the page that the part stays under that name. Add the case to the test.
3. [major] supabase/migrations/20261223110000_*: main already uses this number (20261223110000_pf25_01_booking_handoffs.sql)
   Input: `supabase migration up` on the merged tree. pf25 applies, then pfgdel fails: duplicate key (version)=(20261223110000),
   and `private.delete_guest` does not exist. Same when pf25 is already applied. `pnpm db:reset` uses the same tool (not run:
   it would wipe the shared database). infra/staging/deploy.sh and test-db.sh go by file name and do work.
   Fix: rename to 20261223120000_pfgdel_01_guest_deletion.sql (no branch here had a later number when I looked).
4. [low] apps/api/src/modules/guests/my-data.ts:21: a made-up token (`gst_` + 32 x) on a called-off, expired or switched-off
   link gets 401; other guest routes, and a link that never was, give 404. So it tells that the link once named a plan,
   against the comment at line 7. Codes are random: small harm. Fix: on a bad token run `loadPlan` first, then 401.
5. [low] docs/legal/19-tester-privacy-check.md (new on main): row 20, the "Remove me" row and "A friend with no account" say
   there is no delete button. Untrue once this lands. Fix: correct those three.
6. [low] same migration:79: `dedupe_key like '%:...'` cannot use an index, so each delete reads all of `notifications` with the
   plan locked. By reading, not measured. Fix: also filter on `type = 'plan_running_late'`.
7. [low] MyData.tsx `rows`: the API sends when the guest joined (`joinedAt`); the page does not show it, though it is kept.

| Point of the brief | Result, with my own input |
| --- | --- |
| Sees what is kept | Done, but for finding 7. Read at 4 statuses x in, out, invited: 200 each |
| Deletes it all | Not true with a split in the chat (1). Else yes: real routes, rename after the bill, paid in cash, "late", place search, Tilly question: 8 tables before, none after |
| Only the same guest session | Own data: yes. Link alone, made-up token, another plan's guest, reset link: refused. A bill part: no (2) |
| Says what goes, what stays, no undo | Shown before the tap; wrong on the chat message (1) |
| Plan goes on, nobody told who | Yes: decided stays, count drops by one, the seat offer passes to the next in line |
| Second tap, same moment | No harm: 6 rounds of delete + vote + bill + another delete + join: one 200, no row left, no 500 |
| Same table list as account deletion | Taken from the foreign keys, with a test that names them all; chat messages are the gap (1) |
| Unwritten rules asked | Yes, five questions for Nilay |
| Present pages untouched, link line given | Yes. Until the line is added, nobody can find the page |
| Page at phone size, light and dark | Yes: walk 4 of 4 (phone and laptop, both themes); I looked at phone pictures in both: clear, nothing cut off |

New tests on the old code (origin/main): 23 of 23 fail, as they should. With steps taken out of the deletion they notice
the notification key, the "I decide" suggestion and the bill; the second photo queueing was hidden behind the bill failure.
Merge: no text conflict with 01594096b, nor with main as it was at the end (0730253ec); only the number (3) must change.

Tests run on the merged tree: my-data 23; 10 neighbour API files 155; web guest 322; contracts 346; pgTAP 10 files, no
failure (account deletion failed once on a database with my leftover rows; 35 of 35 on a clean one); types, lint, web build clean.

Tests: pass
Verdict: fix needed
