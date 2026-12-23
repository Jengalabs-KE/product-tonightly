# pwalk14: walk 14 of 16, our staff, content pages

Status: finished
Model: opus, effort: high
Report: `.review/pwalk14-r1.md`. Pictures: `.review/pwalk14/`.
Result: Blockers 2, Majors 9, Minors 37. Rows walked 18 of 18 (row 2 in part). To walk again: 0.

## Needs an answer

1. **A private way to pass on one security fault.** M6, on `/claims/[id]`, major. This repository is public, so the details are not in
   any file here. Tell me where to put them.
2. **B1 is an old fault.** `.handover/idecide-phone.md` already names it. The API does not have most staff actions yet, so the console
   cannot be used on a server. Someone needs to own it.

## The start was not as the brief says

The brief says: if one of the eight parts is missing on `origin/main`, write blocked and stop. `optout2` and `pt5` were missing.
The orchestrator session, not Nilay, asked me to walk `origin/oracle/stack-1224a` at `9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830` instead.
I checked that it is main (`dfcf13d55`) plus exactly those two commits, and did so. If main lands differently, the results may not hold.

## Done when, line by line

- **Every row has a result:** yes, 18 of 18.
- **Each row not walked has its reason:** yes. Only part of row 2: a right code and a truly wrong authenticator code. Codes are off in the
  local set-up and enrolment is not built.
- **The counts at the top agree with the table:** yes. Each fault is counted once; the table lists which faults touch each row.
- **Every process and database I started is stopped:** yes. Console, API, web, the local database set and its Docker service are stopped, and the
  Docker network and data are removed. Ports 5180, 5185, 5186, 54421, 54422 and 54424 were checked and are free. The machine's own Postgres was
  running before me and was left alone. The copy of the code I walked is removed.

## Set-up lines that were wrong

They are in the report, with what works. I had to correct two of my own lines after pushing them: line 2 (what a missing setting does) and
line 5 (when to set `ADMIN_API_URL`). A walk that read the first version should read it again.

## Known limits

- Most rows were walked with the console's local stand-in, then the actions were tried again with the API on. Moderation, bookings, staff and
  the other operations pages are not in this walk.
- Development servers, not a production build. Loading times are only a guide.
- Made-up data only. The seed has no repeating events, collections, kinds to sort or trending items, so I added those by SQL to the local
  database, with made-up claims, visits and check dates. It is gone with the database.
- N11 (the list stops at 50) was read in the code, not seen.
- N32 (a hidden venue on the public collection page) was not looked at again after the wait.
- For M8 I did not find the line that sorts the public list.

## What is left

- Fix B1, B2 and the nine majors. Nothing was fixed here, as asked.
- Walk row 2 again when authenticator enrolment exists.
- Walk rows 5, 6, 8, 10, 11, 13, 14, 15 and 18 once with the API on, after B1 and B2 are fixed.

## Founder said

Nothing.
