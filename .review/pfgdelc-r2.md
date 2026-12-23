Round: 2
Findings: 7
Blockers: 0
Majors: 0

Checked: oracle/pfgdelc (317e606bb) merged with origin/main d826d8c9c, on my own throwaway databases, made-up data. The bill
messages were built by the web page's and the phone's own message code and posted through the real chat route.

1. [minor] apps/mobile/src/features/night/data/liveSquareUp.ts:52 (the migration, line 106, looks for the share's name)
   Input: the payer has the phone's split screen open, guest Zuri changes the name to New, the payer shares the split, then the
   guest deletes. Result: "deleted", but the chat still says "Zuri KSh 2,000". The phone keeps the name from its screen; the bill
   part has the new one. The page says the name and amount come out. Narrow (a rename while that screen is open); web is right.
   Fix: for a line with `l.name`, let that name win: `if (l.name) all[l.userId] = l.name`.
2. [minor] supabase/migrations/20261223120000_pfgdel_01_guest_deletion.sql: the number is now older than the last ones on main
   Input: a database that has main's 20261223130000, then `supabase migration up`. Result: refused, "local migration files to be
   inserted before the last migration", `private.delete_guest` missing; with `--include-all` it applies cleanly. No script in the
   repo uses that command: infra/staging/deploy.sh and test-db.sh go by file name (read; test-db.sh also run), so landing works.
   Two unmerged branches had this number as well (optout, pt3a; both also have a renamed file).
   Fix at landing: rename to 20261223210000 (no branch here had it at 08:05) and correct the number in the hand-over.
3. [low] same migration:107: two guests, same name, same amount; the payer marks one "paid in cash" before the message gets
   through, so it lists only the other one. That one deletes: "Zuri KSh 2,000" stays, taken for the first one's entry.
   Fix: none needed now; the line is also true of the guest who stays.
4. [low] apps/api/src/modules/guests/my-data.ts:21 (round 1's 4, open): a made-up token on a called-off or expired link gets
   401, where renameGuest gives 404, so it tells that the link once named a plan. Fix: `loadPlan` first, then 401.
5. [low] docs/legal/19-tester-privacy-check.md on main (round 1's 5, open): lines 55, 149, 165, 250 and 303 say a friend with no
   account has no way to delete, and that the name stays in the bill and the chat. Untrue once this lands. Fix: correct them.
6. [low] same migration:160 (round 1's 6, open): `dedupe_key like '%:...'` reads all of `notifications` with the plan locked.
7. [low] apps/web/app/(guest)/_components/guest/MyData.tsx:21 (round 1's 7, open): when the guest joined is kept, not shown.

| Round 1 | Result | Input used |
| --- | --- | --- |
| Major 1: bill in the chat | Fixed | Round 1's: even split of KSh 4,000, posted, Zuri deletes. Name, ID and token in no table, no amount in the chat |
| own input | Fixed | Venue "Al KSh 7, Bar: KSh 9 in all. Grill", name "Zu. (x) %_\", 1,234,567, renamed after the bill, next to a guest "Al" who owes 7: only the right entry goes, then Al's |
| own input | Fixed | By item with a tip, no venue, the phone's message, paid and confirmed, bill settled: in no table |
| own input | Not found | The phone's stale name: finding 1 |
| Major 2: somebody else's part | Fixed | Round 1's: Baraka owes 2,000, a stranger with the link takes the name and deletes. Share, open bill, pay-to number and message all stay |
| own input | Fixed | Taken, renamed, undone by the organiser, taken again, renamed, split, "paid in cash", deleted: part stays as Baraka's, both typed names in no table; the payer can say "not received", then confirm, and it settles |
| own input | Fixed | Typed "Baraka" and a link guest "Baraka", 2,000 each, both delete: one part and one entry stay, bill open |
| own input | Fixed | The same name taken and deleted twice in a row: still owed |
| Major 3: migration number | Fixed | Number is on no file of main. Built from zero (134 files): works. `migration up` on a database at main: finding 2 |

New gaps from the fix: none found but finding 1.
- Guest deletes while the payer starts over and splits again (4 rounds): the delete works, the payer gets a plain 400, the name is
  in no table, no 500, no hang. A message sent in the seconds after a delete can still carry the name; the fixer says so too.
- The payer left first (pf37a): the guest's delete still leaves nothing.
- main's new bill change (pxbill) and this one work together: its test and the job's pass on the merged tree.
- The page's words match what happens, for a typed name and a link guest, with and without a bill (its tests, and by reading).

Merge: clean, no text conflict, with d826d8c9c and with 028f64882 (main at 08:05). The four commits in between were not tested;
their three migrations name no guest, bill or chat table. Only the number should change (finding 2).
Still true from round 1: no page links to /my-data. Until that line is added, a guest finds it only through the privacy notice.
Not done: no browser walk (the fix changed only words on the page).

Tests run on the merged tree, all pass: my-data and pxbill-square-up 33; my own 12; web my-data and guest square up 25;
contracts 346; pgTAP pfgdel 29; types and lint for contracts, web and api.

Tests: pass
Verdict: minors only
