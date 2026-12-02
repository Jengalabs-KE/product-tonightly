# Hand-over: pllo rev1 (review round 1 of link-out tracking)

Status: finished
Model and effort I ran as: opus, high

What I did: reviewed branch oracle/pllo (head 2a057f4) against main at 59b2c2153, to the goal "Plansy link-out tracking (LO)" and the part hand-over .handover/pllo-lo.md. Report only, no fixes.

Result: round 1, 9 findings, 0 blockers, 2 majors, 7 minors. Verdict: fix needed. Report: .review/pllo-r1.md.
- Major 1: taps without a token or device id fall back to IP, so different people on one network (carrier NAT, shared Wi-Fi) count as one. Plain link taps never carry those headers.
- Major 2: counts live only in memory; every restart wipes them and several API processes split them.
- Minors: prototype keys in ?map= (junk redirect, a 500, a counted tap); forged x-device-id inflates counts; events with only their own venue_location get no directions; every place counts days in Nairobi time; the count routes are public; not wired into app.ts or the contracts; no ride target.

Tests: apps/api full suite 161 of 161 pass (including both link-out files) and typecheck and lint pass. packages/analytics: typecheck and lint pass; full tests have 1 failure (buzz_label_shown) that fails the same way on main, so the report says `Tests: fail` with that note. To run the database tests in a cloud container I started dockerd and the local Supabase stack, and unset this container's TEST_DATABASE_URL (it points at another project's database).

Could not check: the part's build brief ("Done when") is not in this repo; please confirm it on the server.

## Founder said

(nothing)
