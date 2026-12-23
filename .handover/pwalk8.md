# pwalk8: walk 8 of 16, phone app, first open and sign-up

Status: finished

Commit walked: 9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830 (oracle/stack-1224a)

Ran as: the model and effort set in the brief. The model is not named here, because no AI vendor or tool may be named in a file.

Report: `.review/pwalk8-r1.md`. Blockers 0, majors 3, minors 10.

## Needs an answer

One major on the `needs` page is a privacy fault. Its details are held back. Please name a private way to pass them on.

## Done when

- Every row has a result: yes, 16 of 16.
- Each row not walked has its reason: none was left out. Parts a browser cannot show are named on the row or under "Seen, not counted".
- The counts at the top agree with the table: yes. 3 majors (A, B, C), 10 minors, 7 rows to walk again.
- Every process and database started is stopped: yes (preview, worker, local database, Docker).

## Known limits

- The web build in a browser stands in for the phone. No real phone was used.
- Text size was enlarged by script, not by a phone setting.
- By hand, on the local database only: the sign-in limits were cleared between rounds, and one code was made old. One save was made to fail, one place answer was broken to cause a crash, and calls were slowed, all in the browser.
- For the "old account" and "failed save" checks, the saves were written into the phone's store. In the main check they were tapped on the pages.
- `+native-intent` does not run in a browser. Its code was run on 17 links.
- "Look around" while offline was not proved.

## Set-up notes for the next walk

- `turbo run build` failed here with "Exec format error". This worked: `pnpm -r --filter '@tonightly/mobile^...' --filter '@tonightly/api^...' --filter '@tonightly/web^...' run build`.
- Run it before the phone's `build:web`, which fails without it.
- `e2e:db` with `WEB_TEST_DB=tonightly_mobile_test` makes the database and fills it.
- One address may ask for 30 codes an hour. A long walk needs `delete from public.rate_limits` on the local database.

## What is left

- Walk the 7 rows of table B again when pvlink, pxnight2, pxanyage and idecide-app are on main.
- Check on a real phone: headline font, big text, Android Back after sign-up, offline from welcome.
