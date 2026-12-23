# pwalk1: walk 1 of 16, web discovery, not signed in

Status: finished

Effort: high, as set in the brief. The model is named in the session's final answer only, because the rules for this session keep tool names out of the repository.

Report: `.review/pwalk1-r1.md`. Walked `9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830`. Blockers 0, majors 5, minors 20. Nothing was fixed.

## Done when

1. **Every row has a result:** yes, 12 of 12.
2. **Each row not walked has its reason:** none was left out. Six Table B rows are marked AGAIN with their tasks.
3. **The counts agree with the table:** yes. M1 is one fault on three pages.
4. **Everything started is stopped:** yes. API, web, file stand-in, database and Docker are stopped.

## Set-up: what differed from the brief

- `dockerd` was started by hand, and the network was made before `pnpm db:start`. It then worked first time.
- The `admin.require_aal2` row went into `tonightly_web_test`, the database the servers read.
- `e2e:db` has no photos, collections, things to do, unknown hours or listed closed place. I added made-up ones with SQL.
- For photos, the API was given `SUPABASE_URL` pointing at a small stand-in on port 5189, with a made-up key.
- The search box shares its name with the "Ask Tilly" box in the header. A script must look inside `main`.

## Known limits

- Walked around midnight. A daytime state was made by moving opening hours, not the clock.
- Location refused could not be tried: the site never asks for it.
- pf20l, pxanyage2, pxidec, pfgapm and the rest of pt3 had no branch I could find by name. If one of them already covers a minor on its page, drop it. I read the changed files of pf20m and pt4, and of the pxanyage branch: none touches the cause of M1 to M4.
- pf20m and pxanyage also change files behind three Table A pages: search, place cards and the photo address. Those may need another look.
- The branch name was given by the brief. It does not follow decision 146.

## What is left

- Fix M1 to M5, then walk `/map` and the cards again.
- Walk the six AGAIN rows once their tasks land.
