Status: finished
Model and effort I ran as: mac planning, high
What I did: Read plan/12 (1.0 to 1.10, 5.3, 6, 7.1 to 7.3, 11), the round 3 audit, the build plan, plan/13, the G3 code on main and the branches oracle/plg3c, oracle/plg3g, oracle/plg3e and oracle/g2schema-mac.
Wrote plan/G3-PARTS.md: a status table of every G3 scope item and acceptance test, 27 parts (22 days) in launch order with files, tests, G2 dependency and run-beside limits, a start-now list (15 parts, 12.5 days), 17 code-versus-spec items and 8 decisions for Nilay.
No code, migrations or tests were written or changed.
Files changed: plan/G3-PARTS.md (new), .handover/g3split-plan.md (new)
Checks run and result:
- Gate: `git diff --name-only 85061070...HEAD`
  ```
  .handover/g3split-plan.md
  plan/G3-PARTS.md
  ```
- Every backticked path in plan/G3-PARTS.md checked with `git cat-file -e <ref>:<path>` (HEAD first, then origin/main, origin/oracle/plg3c, origin/oracle/g2schema-mac, origin/oracle/plg3g; short names matched to a full path):
  ```
  40 found at HEAD
   1 found on origin/main only (apps/api/test/guests/guest-rules.test.ts, merged as e3e848f4 after this branch was cut)
   6 found on origin/oracle/plg3c only (crews/link.ts, crews-link.test.ts, crewlink_01 migration, crewlink_01/02 tests, .handover/plg3c-fixo.md)
   1 found on origin/oracle/g2schema-mac only (.handover/g2schema-mac.md)
   1 found on origin/oracle/plg3g only (.handover/plg3g-fixm.md)
  18 short names, each the tail of a full path found above (for example plans/loop.ts)
  42 not found, and every one is marked (new) in the document
   0 not found and not marked (new)
  ```
- No GitHub Actions run (repo rule 11). Nothing installed or run beyond git.
Self-check against the brief:
- Every G3 scope item and acceptance test of 7.2 is in the status table or a part: yes, section 5 maps each item (T1 to T25, 1.4, 1.5, 1.7, 1.10, R9, R10, R12, pilot events, Simple mode preset, all 8 acceptance tests) to a part id or "built".
- Every part is 0.5 to 1 day with files, tests, G2 dependency and run-beside limits: yes, 27 parts, each with all six fields filled; sizes are 0.5 or 1.
- Parts needing no G2 change are marked and listed first: yes, section 3 "Start now", 15 parts, each G2 column "none".
- Every existing path named exists: yes, output above.
- Only the two files changed: yes, gate output above.
- Hand-over says Status: finished and is pushed: this commit.
Known limits:
- The caller said main moved only by pbp09. It also has e3e848f4 (oracle/plg3g's guest rules merged), 5849cb8e (pbp11) and ad6fffae (pui29). The plan uses that: plg3g is treated as merged, so no part waits for it. The branch was not rebased (not needed; the gate is against 85061070).
- Sizes are estimates. The total (22 days) is about three times plan/12's 7.5 for all of G3 (decision D8).
- oracle/plg3e has no commits pushed, so nothing of it was read beyond that.
What is left or risky:
- Two silent faults on main, worth fixing early: the K4 timer `plan_rsvp_by` has no worker handler and stays pending (U1, part plg3t); the lock prompt and "place changed" notifications use types notify does not know and end as failed (U2, part plg3n1).
- oracle/plg3c's migration 20261204130000_crewlink_01_invite_link.sql has the same number as main's g2_01, and plg3c's crew link table duplicates G2's crews.link_code columns (U11, D2).
- Decisions D1 to D8 in section 4.2 are Nilay's.

## Founder said
nothing

## Fix round 1

Review: `.review/g3split-r1.md` (0 blockers, 5 majors, 11 minors). All 16 fixed in `plan/G3-PARTS.md`. The caller also relayed D9 (settled under sprint decision D20) and Nilay's 4 Dec answers to D3, D6 and D8; those are recorded too.

| Finding | What changed |
| --- | --- |
| M1 plg3f clashes with `oracle/plg3e` | 1.6 row: plg3e built (`4fc15def`), its `sc-19.test.ts` holds an `it.fails` for row 19, plg3f waits for its merge. plg3f moved from "Start now" to "Next", names `apps/api/test/scenarios/sc-19.test.ts` in Files and Tests, waits for `oracle/plg3e` merged |
| M2 parts would invent notification type names | plg3n1 now holds a fixed table of 19 type ids (producer part, cap, live states), one shared list in `packages/contracts/src/notify.ts`, a catalogue test and an API test that no written row ends `failed`. Every part has a "Notifications" line; producers write only ids from the table |
| M3 two builds of "We're here ends the plan" | The guest's "We're here" moved from plg3g2 to plg3i (adds `guests/routes.ts` and a `guest-rules.test.ts` line); run-beside lists updated both ways; T11, n11 and section 5 point to plg3i |
| M4 move does not move plg3t's timers | plg3t: every loop timer, K4, K13 and K22 included, is set by `scheduleLoopTimers`. plg3m1 runs after plg3t, calls `scheduleLoopTimers`, and tests that K13 and K22 (and K4) move; out of the first wave |
| M5 K20 missing | K20 row added to 1.2 and section 5; plg3n2 owns the table-time "We're here" reminder (type `plan_checkin`) with a test |
| Minor 1 U1, U2 line numbers | Added file:line for both |
| Minor 2 plg3t and `bookings/self/routes.ts` | Dropped from plg3t (`changeBooking` is already exported); G4 export and the plg3t/plg3i pair removed; D7 updated |
| Minor 3 U15 blocks plg3d | D9 added: settled under D20 (store nothing until the tap; signed proposal token about 15 minutes; one transaction creates, picks and locks as `concierge_pick`; expired or reused token gets a fresh proposal). plg3d waits for nothing and stays in the first wave (caller's instruction overrides the review's "take it out until answered") |
| Minor 4 D5 | Reworded as a confirm; plg3g2b builds to the spec |
| Minor 5 D6 | Reworded to the order question with `plan/13` lines 33, 38, 71, 151; then answered: build now |
| Minor 6 Waits-for | plg3i: plg3t. plg3x2 (the table-lost half of plg3x): plg3n1. plg3l: plg3t, plg3n1 |
| Minor 7 run-beside symmetry | plg3m2 added to plg3x1's list; every list checked both ways by script |
| Minor 8 T10 from `booked` | plg3r: re-open from a `booked` self-route plan gives the cancel text first; agent booking refuses until G8; one test line |
| Minor 9 plg3g2 and plg3x over a day | Split: plg3g2a (organiser tools, 1), plg3g2b (chips, late guest, 0.5), plg3x1 (hold offer, K8, head count, 1), plg3x2 (table lost, own file, 0.5) |
| Minor 10 "asked" | plg3m1 now says "set back to `invited`" |
| Minor 11 branch states | plg3c check done (`b7f709cd`, fix needed, its major is plg3c-m's step); plg3e built at `4fc15def`; g2schema-mac CLEAN plus `6bb9afc3`, added to plg3m4's G2 dependency; plg3g merged as `e3e848f4` |

Decisions recorded from the caller (4 Dec): D3 answered, wait for the organiser (K2 does nothing on its own; written into plg3f, which no longer waits on D3). D6 answered, build now (plg3s1 and plg3l no longer wait). D8 answered, 22 days accepted (23 after this round's splits). D9 settled under D20.

New totals: 29 parts, 23 days. Start now: 16 parts, 13 days, in order plg3n1, plg3t, plg3r, plg3g2a, plg3g2b, plg3x1, plg3d, plg3p1, plg3i, plg3m1, plg3x2, plg3v2, plg3m2, plg3m3, plg3s1, plg3l. Next: plg3f, plg3n2, plg3p2. Waits for G2: 9 parts. Last: plg3z.

Checks: sizes summed by script (29 parts, 23 days; start now 16, 13 days; the eight Phase 2 parts 7.5); "Must not run beside" checked symmetric by script; every backticked path checked with `git cat-file -e` on HEAD, `origin/main`, `origin/oracle/plg3c`, `origin/oracle/g2schema-mac`, `origin/oracle/plg3g`, `origin/oracle/plg3e`: every full path found or marked (new); the rest are short names of found paths, branch names or the package name `@tonightly/analytics`. No GitHub Actions run.
