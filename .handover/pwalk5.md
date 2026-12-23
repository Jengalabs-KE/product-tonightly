# pwalk5: walk 5 of 16 of Plansy, web, guest with a link, and I decide

Status: finished

Ran as: the model set in the brief, effort high. The name is left out because the repository rules keep it out of files. No helpers were started. Report only: nothing was fixed.

- Report: `.review/pwalk5-r1.md`. Pictures: `.review/pwalk5/`.
- Commit walked: `7debf0ce3f` (branch `oracle/stack-1224d`), as the change of 24 Dec says. All eight parts the brief names are in it.
- Result: 0 blockers, 4 majors, 16 minors. 12 of 12 rows walked. 9 to walk again after their tasks.

## The majors

1. M1: a guest's "I've paid KSh 2,751" on an old screen is saved as "paid KSh 5,000" when the bill has changed. A member's page does the same.
2. M2: the my-data page lists cancelled bills as money still owed.
3. M3: "I decide" never says that the event was called off, and the organiser can still say "It's on". Drop it if pxidec covers it.
4. M4: no page links to a guest's my-data page. The line is ready in `.handover/pfgdel-p1.md`.

No security or privacy fault was found, so nothing is held back.

## Founder said

Nothing typed in this session.

## Done when

- Every row has a result: done, 12 of 12.
- Each row not walked has its reason: none was left out.
- The counts at the top agree with the table: done.
- Every process and database started is stopped: done. The browser, web app, API, photo storage stand-in, local database and Docker are stopped, and the extra checkout is removed.

## The set-up, where it differed from the brief

- `pnpm db:start` failed with the network message. Making the network by hand with the localhost bind fixed it, as the brief says.
- The browser that is already on the machine worked with its own Playwright.
- The journey's server also needs `GUEST_GATEWAY_SECRET`, the made-up value in `tests/journey/support/env.ts`.
- The album cannot be walked on the journey's server: it keeps files in memory and gives no upload address. I ran a copy of that server against a small local stand-in for file storage on port 5187, and built the web with `NEXT_PUBLIC_STORAGE_ORIGIN` set to it. Neither is in this branch.

## Known limits

- Moved by SQL, because no page can do it: a plan's time to tonight and to the past, a cancelled event, a closed place, and a place's name in another script.
- The old link was switched off through the API. I found no button for it on the web.
- The slow line was made by the browser: 50 KB a second with a 600 ms delay.
- The album was tried against the stand-in, not real storage.
- No real phone and no screen reader.

## What is left

- The closing walk of the nine rows in table B.
- The branch name breaks decision 146. This session was given it and may push nowhere else. Rename it on landing.
