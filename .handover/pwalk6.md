# pwalk6: walk 6 of 16, a member's own web pages

Status: finished

Ran as: opus, effort high. One session, no helpers.

Report: `.review/pwalk6-r1.md`. Pictures: `.review/pwalk6/`.
Commit walked: `7debf0ce3f`. Report only, no code changed.

**Blockers: 1, Majors: 9, Minors: 15. Rows walked: 12 of 12. To walk again: 8.**

## Read first

- **Blocker A:** on `/me/privacy`, adding one food need deletes the saved ones, a nut allergy included, and says "Saved".
- **Privacy fault J on `/takes/new`:** major, details held back because this repository is public. **Please give a private way to pass on the rest.** The details are only in the session chat.
- **Fault I (nights out never show in Seen):** needs a decision from Nilay before a fix. Should a member be asked to share a visit, or should the pages stop promising it?

## Done when

- **Every row has a result:** yes, 12 of 12.
- **Each row not walked has its reason:** yes, no row was left out. Single checks not tried are listed at the end of the report.
- **The counts at the top agree with the table:** yes. Faults A to J and minors 1 to 15 each appear on a row. I shows on two rows and is counted once.
- **Every process and database you started is stopped:** yes. The browser, web server, server part, test database and Docker are stopped. The extra checkout is removed.

## Known limits

- None of the Table B tasks is in the commit walked, so all 8 of its rows need a second walk.
- I found no brief here for pftakem, pxdel, pxneworg or pfgapm. Where one might cover a fault, the report says so.
- B is a shared contract with the phone app. It was seen on the web only.
- For C, only the walk-in notice was tapped. The other missing links come from reading the code.
- Not tried: an invite past its 30 days, a real phone, a screen reader, blocked people, the slow line outside `/activity` and `/takes`.

## Set-up corrections for the next walk

- Docker was not running in this container. It had to be started by hand.
- `pnpm db:start` failed with "network supabase_network_tonightly not found". Making that network by hand, bound to this machine only, fixed it.
- Photo upload needs more than the brief says: the server part needs the local storage address and the local stack's demo key, and the web needs `NEXT_PUBLIC_STORAGE_ORIGIN` when it is built. Without the last one the page blocks the upload.

## What is left

- The orchestrator lands this branch and turns A to J into fix tasks.
- The second walk of the 8 rows, once their tasks are in.
