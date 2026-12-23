# pwalk9

Status: finished

All 11 pages were walked. There are 0 blockers, 8 majors and 29 minors. The report is `.review/pwalk9-r1.md`. Nothing in the product was changed.

Walked commit: `9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830` (branch `oracle/stack-1224a`)

Model and effort: the model the brief asked for, effort high. The name is left out, because this repository names no AI vendor or tool.

## Done when

- Every row has a result: yes, 11 of 11.
- Each row not walked has its reason: yes, there is none.
- The counts at the top agree with the table: yes, checked by counting (8 majors, 29 minors, 6 rows marked AGAIN).
- Every process and database started is stopped: yes. Four preview servers, the worker, the local database and Docker are stopped.

## Worth fixing first

- M1: one shared line says "You're offline… Your vote is saved" on Today, Explore and search when our server is down. One change should fix all three.
- M5: after midnight, a plan picked for "Tonight" shows as "Tomorrow" on Today. A choice is needed: does the night end at midnight or at 5am?
- M7: a place that is closed for now promises an alert when it opens again. No such alert exists. Build it or drop the words.

## Security and privacy

No security or privacy fault was found. Nothing is held back.

## Known limits

- A browser stood in for the phone. Push, contacts, location, the share sheet, haptics, app links and voice need a real phone. The report says which, row by row.
- Ask answered from our own list only. No model keys were set.
- The made-up places have no diet marks, so every halal answer is empty here (M8).
- Some states were set in the local database. The report lists them.
- The Plans, Activity and Me tabs were not looked at in the dark theme.

## What is left

- Walk the six rows of table B again after their tasks land: `tonight`, `explore`, `ask`, `place`, `event`, `thing`.
- A short walk on a real phone for the list in the report.

## Set-up lines that were wrong or missing

- `WEB_TEST_DB=tonightly_mobile_test pnpm --filter @tonightly/web e2e:db` also builds the tables. No other step is needed for them.
- Ask does not work in the web build as it stands (m20). The test browser needs one line before the page loads: `window.fetch = window.fetch.bind(window)`.
- The preview server sees every person at one address, so fast page loads hit the sign-in limit (429). A scratch copy that gave each person an address of their own fixed it. This is not a product fault.
- The rest worked as written, with the corrections in the brief.
