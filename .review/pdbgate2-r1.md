# Review: pdbgate2, round 1

Reviewed: `oracle/pdbgate2` at 53b60444 against `main` (merge base 24bdd68d). Draft: review still running.

Round: 1
Findings: 3
Blockers: 0
Majors: 0
1. [minor] .handover/pdbgate2-results.md:8-23 The merge advice misses that pltrend and pladmin conflict with each other: both change `apps/admin/test/db/rights.test.ts`, and `git merge-tree --write-tree a1a0b673 65bdb0f5` reports a content conflict there (each merges cleanly onto main 5f50a40d alone). Each was tested alone, and note 7 lists plb43, plself2, pguest and pladmin as "tested alone" but not pltrend. Fix: say in the summary that pltrend was also tested alone (not merged with main), and that whichever of pltrend and pladmin lands second needs the rights.test conflict resolved and apps/admin `--project db` rerun.
2. [minor] .handover/pdbgate2-results.md:15,60 "pladmin: passed" says more than the run shows. pladmin's only database-test change is a new branch in `apps/admin/test/db/rights.test.ts` that runs only when the collections SQL (`apps/admin/src/collections/sql/b21_02_collections.sql`) is loaded. The `--project db` harness loads only the `_b21_` migrations, so that branch never ran: 99 / 0 / 0 in 4 files is the same count as plain main. Its other change (`e2e/collections-publish.spec.ts`) and the collections database tests were left out. Fix: say that pladmin's own change was not exercised by this run, and name the command that would (the collections vitest config, or the e2e spec).
3. [minor] .handover/pdbgate2-results.md:155-158 The "other duplicate numbers" list misses `20261205150000`: on 4 Dec `oracle/plsblock` (126db3e2, 03:13) held `20261205150000_plsblock_02_plan_messages.sql`, the same number as main's `20261205150000_g2_04_review_fixes.sql`, and the table at line 136 only says plsblock_01 needs a new number. Fix: add the row and say both plsblock files need new numbers.

Tests: pending
Verdict: minors only
