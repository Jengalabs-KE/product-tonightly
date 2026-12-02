# Hand-over: plself rev1 (review round 1)

Status: finished
Model: opus, effort: high
Reviewer: a fresh cloud session; it did not write this code.

## What I reviewed

`origin/oracle/plself` (c062117) against main at 3b27c1240: 16 files, about 2,100 lines (G4 self booking
routes, booking log, standing approvals with limits, check-in, desk queue, the g4 migration, contract and
tests). Read against the review brief's Done when, plan/12 sections 1.2, 1.3, 2.4, 2.5 and 3, and the
builder's hand-over `.handover/plself-api.md`. I did not have the build brief's own Rule lines; I checked
the rules the review brief and plan/12 state.

Round 1 was earned (decision 144 (6)): the review brief has a Done when with a test per line; the builder
pasted the full API suite, lint, typecheck and SQL test results; the self-check and known limits are there.

## Result

See `.review/plself-r1.md`: 9 findings, 0 blockers, 1 major, 6 minors, 2 lows. Verdict: fix needed.

The major: check-in is refused for a self booking nobody answered, against plan/12 T11 and row 40.

## Checks I ran (cloud container, branch as it is)

Set-up: a local `supabase/postgres:17.6.1.054` container with stubs for realtime.messages,
realtime.send, auth.jwt() and four storage.buckets columns (environment only). G2's two migrations and
two SQL tests copied untracked from `oracle/p11schema` (the g4 migration needs them). The container had a
stray `TEST_DATABASE_URL` for another project; I set it to the test database.

- `pnpm --filter @tonightly/api typecheck` and `lint`: pass. `@tonightly/contracts` typecheck, lint: pass;
  test: 8 passed.
- Full API suite (`pnpm test`, fresh database, 46 migrations): `Test Files 2 failed | 19 passed (21)`,
  `Tests 2 failed | 232 passed (234)`. The 2 failures (`sign-in.test.ts` "accepts a local Kenyan
  number...": `column a.phone does not exist`; `privacy.test.ts` "the address and the guest list never
  leak...") fail the same way on main alone (`tonightly_base`, 43 migrations: 2 failed, 31 passed). They
  come from the bare Postgres image, not this branch, so I wrote `Tests: pass`.
- G4 tests alone: bookings-self 21 passed; approvals-standing plus plan-rules 38 passed.
- SQL: `g4_self_booking_test` 42 ok of 42; `g2_group_loop_test` 132 ok; `g2_holds_approvals_test` 81 ok;
  `001_coverage_test` 1463 ok, 1 not ok (test 11, extra `plan_night` and `upload_links`: base tables, not G4).
- Reviewer probes (not committed), each confirming a finding: P1 unanswered booking check-in gives 409
  (finding 1); P2 check-in 5 days early closes the plan, then cancel gives 409, and P7 a member who is
  Out checks in (finding 2); P4 after the window ends, 30 people go through with no ask (finding 3); P6 a
  USD 500 quote passes a KES 1,000 limit (finding 4); P5 a `held` hold is withdrawn with no message and no
  desk request (finding 5).

Done when, line by line: recorded booking shows Booked (yes, tested); "Did they say yes?" yes, no,
another time, and no back to `locked` (yes, tested); one log row per change, rows cannot change (yes,
tested in API and SQL); inside limits go through, outside asks, a test per limit (yes, but see findings
3 and 4); guest, non-organiser member and outsider refused on approve and book (yes, tested each);
check-in once, second refused (yes, tested; but see finding 1); hold or change request in the desk queue
with its alarm, nothing sent (yes, tested).

## What happens next

A major is open, so round 2 follows (normal build cap: 2 rounds). The minors and lows can be fixed in
the same pass or go to OPEN-ITEMS.md.

## Founder said

(nothing yet)
