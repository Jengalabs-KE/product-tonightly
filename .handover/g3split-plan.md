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
