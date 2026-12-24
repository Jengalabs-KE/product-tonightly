# pwalk7: walk 7 of 16, parties, web and phone

Status: finished

- Report: `.review/pwalk7-r1.md`. Pictures: `.review/pwalk7/`.
- Walked: `7debf0ce3f`. **Blockers: 1, Majors: 6, Minors: 13.** Rows walked: 5 of 5. To walk again: 4.
- Ran on the model this session was started with; the brief asked for high effort, and I cannot read the effort setting from inside the session.

## Needs an owner first

**B1 has no task.** A host cannot let a guest in, so with the normal settings no guest ever gets the address. M1, M2 and M5 belong with it: guest list, let in or refuse, change, message, call off, and the notices for each. The server routes exist; the pages and the sender's list do not.

## Done when

| Line | State |
| --- | --- |
| Every row has a result | Yes, 5 of 5 |
| Each row not walked has its reason | None was left out |
| The counts at the top agree with the table | Yes: 1 blocker, 6 majors, 13 minors; 4 rows marked AGAIN |
| Every process and database I started is stopped | Yes: the three servers, the local database, Docker |

## Start checks

- pxclosed, pvdead, pfrankm, pxleftshare, pf35b, pfp3, optout2 and pt5 are in `7debf0ce3f` and on `origin/main`.
- pfw5m, pxanyage and pxrep2 are in neither, so all four rows of table B are marked AGAIN.

## Known limits

- The phone app ran as its web build, not on a real phone.
- Accept, refuse, change and message were done by direct call to the API; two party dates were moved by SQL.
- The API's hourly sign-in limit stopped new sign-ins near the end. I left it alone and did the second tries with people already signed in.
- M4 was looked for once on each page, then checked in the code. M5's guest page without an address was seen once.

## Set-up lines in the brief

- The network fix for `pnpm db:start` was needed, and worked as written.
- `PW_CHROMIUM` was not needed: scripts run with the browser already on the machine.
- The rest worked as written.

## What is left

- One short closing walk of the four AGAIN rows, once pfw5m, pxanyage and pxrep2 are in.
