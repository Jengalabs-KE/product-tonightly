# pwalk4: walk 4 of 16, web, after the decision

Status: finished

Run as: the model named on the brief's Model line, effort high (model names are not written into repo files). No helpers or sub-sessions.

Walked commit: `9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830`. Report: `.review/pwalk4-r1.md`. **Blockers 0, majors 5, minors 20. Rows walked 7 of 7. To walk again: 3.**

## The five majors

1. The notice "Your share is ready" opens a blank calculator. It adds a 10% tip nobody chose and can name the wrong person to pay.
2. The place gives another time. The booking page shows it; the plan, night and guest pages keep the old time, and nobody is told.
3. In a custom split, one amount that is too high removes all the amount boxes.
4. Once a table is asked for or booked, a friend has no "Can't make it" and no "Leave".
5. A place that closes after the decision still shows as "It's on", with directions and a ride.

## Done when

- **Every row has a result:** yes, 7 of 7.
- **Each row not walked has its reason:** none was left out.
- **The counts at the top agree with the table:** yes. A fault seen on two pages is counted once.
- **Every process and database I started is stopped:** yes. API, web server, local database and Docker were stopped by their own ids. The local database was thrown away.

## For the orchestrator

- The three rows of table B are marked AGAIN after pt4 (and pxagent2 for the booking page). By its own hand-over pt4 does not touch majors 2, 4 or 5. I found no hand-over for pxagent2, so check whether it covers major 2.
- No security or privacy fault was found, so nothing is held back.
- The branch this session was given has a vendor's name in it, which the repository's rules do not allow. I may push nowhere else, so rename it when it lands.
- The brief says this repository is public. The project rules file says it is private. I followed the stricter rule. Please check which is true.

## Set-up: what differed from the brief

- Making the Docker network before the first `pnpm db:start` avoids the error. No second run was needed.
- `pnpm db:start -x studio,imgproxy,logflare,vector,edge-runtime,realtime,postgres-meta` is enough for this walk.
- Both servers were also given `GUEST_GATEWAY_SECRET`, with the made-up value in `tests/journey/support/env.ts`, as the journey's own settings do.
- The rest of the set-up lines worked as written.

## Known limits

- One browser (Chromium), no real phone.
- The deletion wait, the clock, the closed place and the rating notice were set by SQL. The report lists them.
- Links to WhatsApp, maps, rides and the calendar were read, not followed.
- Not walked: event plans, "I decide" plans, parties, the booking agent, real album photos.

## What is left

- Fix the five majors, then walk table B again once pt4 and pxagent2 are in.
