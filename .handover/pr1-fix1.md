Status: finished
Model and effort I ran as: sonnet, medium
What I did: Wrote `plan/21-p3b-architecture.md` (areas 1 to 9, source policy table, custody and library rules, pdig check, findings 1 to 18 table, three open questions, lines for build briefs). Edited 13 rows of plan/19 to point at it. Added a 2.14 section (5A) to the DPIA. No product code, DECISIONS.md or CLAUDE.md changed.
Files changed: plan/21-p3b-architecture.md (new); plan/19-sprint-plan-2026-12-08.md (rows 1.3, 1.11, 1.14, 2.2, 2.5, 2.8, 2.9, 2.12, 2.14, 3b.2, 3b.3, P4 step 5, Nilay's own items); docs/legal/dpia/03-discovery-and-vendor-data.md (new section 5A); .handover/pr1-fix1.md
Wiring files touched: none
Tests run and result:
- `git diff --check HEAD~1`: printed nothing.
- `git diff --stat origin/oracle/pr1...HEAD`: only the four files above (279 insertions, 13 deletions).
- `grep -c "plan/21" plan/19-...md`: 14 hits; every edited row has one (the new Nilay row is a second row under the same item and names plan/21 too).
- `grep -niE "business session"` on plan/19 and plan/21: no output.
- `grep -n "^## " plan/21...`: sections 1 to 9, then 10 (custody, library rule, pdig check), 11 (findings table), "Open questions for Nilay", "Lines for the build briefs".

Self-check against the brief:
- plan/21 sections for areas 1 to 9: yes (headings 1 to 9).
- Findings 1 to 18 each have a row with rule, owner, test, state: yes (section 11, 18 rows).
- Source policy table: 22 rows, one per job in the review's table (pdovt, pdgeo, pdwkd, pdgpl, pdgmp, pdven, pdvev, pdnls, pdall, pdmtp, pdebr, pdmap, pdwmc, pdig, pdttc, pdmeta, pdrdt, pdytb, pdgtr, pdwpv, pdmus, pdswp). pdswp is "not judged in the review", as the review said. Unknown is "not checked".
- Custody rule has a to d; plan/19 2.14 says Nilay's own personal account; the "business session" grep is empty.
- pdig checked against findings 1 and 2 with file and line (section 10), read from `origin/oracle/pdig` by `git show`, nothing merged or copied.
- Findings 4, 5, 6 are open questions with options, a recommendation and a safe state; none is worded as decided.
- Findings 15 and 16: "Fable pass still owed" in sections 6 and 7 and in the table.
- DPIA 2.14 section added (5A).
- Hand-over written and pushed.

Findings:
1 rule written (plan/21 s10); code still to build (2.14); Nilay's login waits for custody
2 rule written (s10); pdig partly meets it
3 rule written (s2 table; plan/19 2.5); code still to build
4 waits for Nilay (Q1)
5 waits for Nilay (Q2)
6 waits for Nilay (Q3)
7 rule written (s1, plan/19 2.12); code still to build
8 rule written (s1, 2.12); code still to build
9 rule written (s1, plan/19 2.2); code still to build
10 rule written (s4, 2.12); code still to build; cron waits for Nilay's yes
11 rule written (s3, plan/19 2.9); code still to build; plan/20 must change
12 rule written (s5, plan/19 2.8); code still to build
13 rule written (s5, plan/19 3b.2); code still to build
14 rule written (s5, plan/19 1.3); code still to build (check main)
15 rule written, first pass (s6, 3b.3); Fable pass owed
16 rule written, first pass (s7, P4 step 5); Fable pass owed
17 rule written (s9, plan/19 1.11); code still to build (check main)
18 rule written (s9, plan/19 1.14); code still to build (check main)

For the orchestrator:
- pdig gaps (from `origin/oracle/pdig`, services/discovery/src/discovery/trends/): (1b) NOT met: session read from the running user's home, `client.py:68-69`, no owner or mode check, no separate user. (1a) cannot be told from code. (1c) partly: safe unpickler (`client.py:77-108`) but nothing stops an agent user reading the file. (1d) stop and alert met (`job.py:184-185`, `guard.py:160-165`); pausing `public.sources` cannot be told. (2) library flags met (`client.py:176-180`). Distinct posters: only a count is stored, `voice_key` is the fixed "*" (`store.py:148`, `:175`), so no keyed hash. Empty working folder test: not met as worded (`tests/test_trends.py:364-392` checks files under the test folder, skipping session and config folders).
- Lines for briefs: all in plan/21, "Lines for the build briefs" (pdig custody and library lines, pdgeo/pdwkd/pdmap paused, pdgpl/pdgmp one route, pdall/pdgtr/pdrdt/pdmtp off, pdttc Kenya check, pdebr/pdytb/pdmus account, pdwmc curator approval, every job: `sourcekit.gate`, registry, no redefining `recompute_place_fields`, no heredocs; 2.12 part owns sourcekit).
- plan/18 (on `origin/oracle/ps01`) must mirror the source policy table and say Q1 to Q3 are open. plan/20 (on `origin/oracle/ps03`) must add a "server-run own source" mode, fix the 9 open majors, and replace the S12 Google check with the shared gate.
- Check on `main` before building: P1 rows 1.3, 1.11, 1.14 may already be built; I worded them as what must be true.
- `main` has moved (new plan/19 section with U1, U2, B1 to B3). I edited only the named rows, so the merge should be clean; not tested.

Known limits: Code facts come from the review plus my read of the pdig files; I did not run any code. Rate and host fields in the policy table are "not checked" for sources nobody has read. The Fable pass for areas 6 and 7 is still owed. Minor findings 19 to 33 have no rows (outside this fix).
What is left or risky: Round 2 review. Nilay's answers to Q1 to Q3. Edits to plan/18 and plan/20 on their branches. Local `oracle/pr1` differs from the remote tip only in naming; diff checks used `origin/oracle/pr1` (9917ca5).

## Founder said
nothing
