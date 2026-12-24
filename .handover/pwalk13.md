# pwalk13: walk 13 of 16, venue staff

Status: finished

Model and effort: the model the brief set, at effort high. It is named in the session's final answer only, because this repository may
not name an AI tool.

Report: `.review/pwalk13-r1.md`. Pictures: `.review/pwalk13/`.
Commit walked: `9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830`.
Result: Blockers 0, Majors 4, Minors 17. Rows walked 10 of 10. To walk again: 6. Nothing was fixed.

## Needs an answer

1. **A private way to pass on one privacy fault.** N1, on `/venues/claim/[placeId]`, minor. This repository is public, so the details are
   not in any file here.
2. **What pxvenue2 covers.** I found no brief or branch for it. The list "left to pxvenue2 and not counted" in the report depends on it.
3. **Who finishes the venue terms (M3).** They wait for the advocate, and owners can accept the draft today.

## Done when, line by line

- **Every row has a result:** yes, 10 of 10.
- **Each row not walked has its reason:** none was left out.
- **The counts at the top agree with the table:** yes. M1 touches two rows and is counted once.
- **Every process and database I started is stopped:** yes. The harness, the local database set and Docker are stopped, and the database's data
  and network are removed. Ports 5180, 5184, 5185, 5186, 5188, 54421, 54422 and 54424 are free. The copy of the code I walked is removed.

## Set-up: what differed from the brief

- `dockerd` was started by hand and the network was made before `pnpm db:start`. It then worked first time.
- The venue README's own steps worked: `build-db.ts` with `WEB_TEST_DB=tonightly_b20`, a production build, then the harness on port 5184.
  Leave `VENUE_MOCK` unset; the harness does not need it. The README says it does.
- The `admin.require_aal2` row went into `tonightly_b20`, the database the harness reads.
- `f10.mjs` in the README needs the stand-in, so I did not run it.
- Open a public page after it was cached and you see old data for 10 minutes. Use a place you have not opened yet to check a change.

## Known limits

- The manager, the host, the founder role that refused a claim, and the 48 hours were made by SQL. No page can add staff.
- Guests' Takes were posted through the API, not by hand.
- The made-up places have no source for their hours, so N10 may be rarer with real data.
- M4 in the phone app was read in the code, not walked.
- Walked about 3 in the morning, Nairobi time.
- The branch name was given by the brief. It does not follow decision 146.

## What is left

- Fix M1, M2 and M4. M3 needs the advocate.
- Walk the six table B rows again once pxvenue2 and pxrep2 have landed.

## Founder said

Nothing.
