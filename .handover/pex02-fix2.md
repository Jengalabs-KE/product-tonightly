Status: finished
Model and effort I ran as: fable, medium
What I did: Copied `docs/product/20-explore-and-things-to-do.md` from `origin/oracle/pex02-fix1-mac` (tip 6a15ea09, not moved) in commit 681e28c2.
  Then changed two rows of the `### Routes` table in part 7 (commit 45bc920f): `POST /explore` on `pex44` is now `GET /explore` on `pex35`; the `GET /feeds/:feed` row is now on `pex30`.
  The `POST /ask` and `tilly-picks` rows stay on `pex44`. Nothing else changed. Not pushed: the session rules say commit only, the orchestrator reads the folder.
Files changed: docs/product/20-explore-and-things-to-do.md (new, copied, then two lines), .handover/pex02-fix2.md (new)
Wiring files touched: none
Tests run and result:
  `git diff 681e28c2 -- docs/product/20-explore-and-things-to-do.md`: exactly two changed lines.
    -| `POST /explore` | **New.** The Explore request in, the Explore reply out (part 3) | Anyone; personal parts for members with consent | `pex44` |
    +| `GET /explore` | **New.** The Explore request in, the Explore reply out (part 3) | Anyone; personal parts for members with consent | `pex35` |
    -| `GET /feeds/:feed` | **Changed.** Windows from `ranking.window()` | Anyone | `pex44` |
    +| `GET /feeds/:feed` | **Changed.** Windows from `ranking.window()` | Anyone | `pex30` |
  `git diff --stat origin/oracle/pex02-fix1-mac HEAD -- docs/`:
    docs/product/20-explore-and-things-to-do.md | 4 ++--
    1 file changed, 2 insertions(+), 2 deletions(-)
  No code tests: the change is two cells of one table.
Self-check against the brief:
  - The table gives `GET /explore` to `pex35`: yes. `git grep -n "GET /explore"` shows line 608, the table row.
  - The `GET /feeds/:feed` row names `pex30`: yes, line 620.
  - No other line differs from 6a15ea0: yes, 2 insertions and 2 deletions under `docs/`.
  - The hand-over says `Status: finished`: yes, committed. Not pushed (session rule: never push).
Known limits: Step 0's early test push was not done, for the same reason: this session commits and never pushes.
What is left or risky (none of these were changed):
  - Line 215 still says "The route is `POST /explore` (new, part 7)". It now disagrees with the table at line 608. It is the only other place in the spec that names the method.
  - No line outside the table says which row owns the route; the table is the only place.
  - The check's six minors are still open:
    - N2: `ranking.explore()` lands in `pex30` before the tables it scores with (`pex31`, `pex32`, `pex33`); the spec does not say which rows extend the function.
    - N3: `pex30` applies the holiday and weekend rule, but `pex25` (holidays, weekend) is not a dependency of `pex30` in the plan.
    - N4: line 431 says `check_fresh` writes `discovery_rechecks`; part 7 says live re-checks go to `item_rechecks`.
    - N5: `open_knowledge` caches 30 days in the spec (444, 582); the plan's `pex46` says a day.
    - N6: the plan of record the spec cites (527) is on a branch, not on `main`; the spec does not name the branch.
    - N7: the open point at 781 lists only docs `09` and `17` to update; `08` and `16` still describe logged-out discovery of Instagram and Facebook pages. Line 117 could also be read as banning the `08` vendor bulk fill.
Blocked on (only if blocked): n/a

## Founder said
2026-12-03 17:32 EAT: "Also fix line 215 (it still says POST /explore; the plan has GET /explore on pex35) so the doc agrees with the table, then commit, update the hand-over with Status: finished, and end."
