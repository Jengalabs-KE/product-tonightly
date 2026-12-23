# pwalk15 hand-over

Status: finished

Walk 15 of 16: staff, safety, money and system pages. Report only. Nothing was fixed.
Ran as: opus, effort: high. No helpers were started.
Sha walked: `9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830` (as asked, in place of main).

Result: 3 blockers, 5 majors, 36 minors. 15 of 15 rows walked. 6 rows to walk again. Report: `.review/pwalk15-r1.md`.

## Done when, line by line

- Every row has a result: yes, 9 rows of table A and 6 of table B.
- Each row not walked has its reason: no row was left out.
- The counts at the top agree with the table: yes, checked by script. Each fault is counted once.
- Every process and database started is stopped: yes. The console, web app, API, local database and Docker were stopped, and
  ports 5180 to 5189 and 54421 to 54424 are free. The extra copy of the code I made for the walk is removed.

## For the orchestrator

- **B2 is a privacy fault on `/takedowns/[id]`, severity blocker. Details are held back.** Please say which private way to use.
  I also give them in my final answer.
- **B1:** the pause switches save, but nothing that runs reads them. Please look at this one before Tilly books for real people.
- "Unknown action." with the API on (B1 of walk 14) stops nine of my pages too. I did not count it again.

## Known limits

- Table B will change: none of pxrep2, pxagent2, pfsrcm, pvsrcm, pt3 or the pt4 work was on main on 23 Dec 2026.
- Most rows ran with the console's local stand-in, not with the API.
- That a paused venue still gets booking requests is read in the code. I did not send one.
- I did not check whether the server's health check is switched on, so M3 speaks of the code and its README only.
- Some states were made by SQL. The report lists them.

## What is left

- Walk the six rows of table B again after their tasks land.
- Walk every staff action on these pages with the API on, once walk 14's B1 is fixed.

## Set-up lines that were wrong

- None. The corrections in the brief all worked as written. Three things to add to them:
  - The sample data has no booking at a demo venue, and "Take over" shows only for those. I added three by SQL.
  - To use a tester code, the API must be started with `TESTER_CODES=on`.
  - The seed gives no way to find an account ID for `/staff`. It has to come from SQL.

## Founder said

Nothing. Nilay did not type in this session.
