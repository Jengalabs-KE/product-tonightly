# Hand-over: ps04 rev1 (review round 1)

Status: finished
Model: opus (configured; the serving model may differ), effort: high
Branch: claude/ps04-rev1-a1-nlf2b3, started from origin/oracle/ps04 (95db55b)
Report: `.review/ps04-r1.md`. 7 findings: 0 blockers, 0 majors, 5 minor, 2 low. Verdict: minors only.

## Round 1 earned (decision 144 (6))
All present. The build brief had "Done when" lines with a test each (given in this brief's context pack). `.handover/ps04-build.md` pastes the output of its checks (name-only diff, greps for 8 Dec, rule 1, paid placement, 10 Jan, #45, trailer check). It has a self-check against the brief and a "Known limits" list. No missing item, so no major for this.

## Look for: one line per point
1. Facts recorded and nothing invented: I checked each fact in the context pack against 08 lines 7-30 and DECISIONS row 45. All are present and correct. The facts are: free first; accepted risk; built here / not built; rule 1 still forbids bypass and only Nilay can change it; 29 Nov replaced; B27 off; decision 40; import route planned, not built; venue claims and partner feeds; reviews; Google free allowance only if plan/18 clears it; TikTok; T32; the 10 Jan open point. I checked the builder's extras against the repo. "B27 is built" matches STATUS.md:21 and plan/13. "plan/18 not written yet" matches the plan/ listing. "Promoted placements start in V2 (decision 20)" matches row 20. "Nilay's own lane, or a named gap" matches plan/17 N5. The extra "Status" paragraph (08:34) and the data-model note (08:83) add no new decisions. One invention: the "Quote:" at 08:9 shows a paraphrase as his own words (finding 1).
2. Both files read whole. No line weakens a safety, takedown or personal-data rule: option B safety rules now apply to any imported source (08:34, 08:65), and the 24-hour takedown, identity strip and kill switch are unchanged. Remaining vendor-as-current wording: 08:162 "the MVP recommendation" (finding 2). Remaining paid Google live in the recommendation and total (finding 3). "Built here" reads as a go-ahead before approval (finding 4). "Not built" covers only building, not running (finding 5). None gives agents permission to bypass blocks or logins: 08:14 and row 45 restate rule 1.
3. DECISIONS.md: every table row has 4 columns (awk field count 6 on every line 5-51). Row 45 is in sequence after 44. Rows 24 and 35 only had "Replaced in part by #45 (8 Dec 2026)." appended to the last column; their text is not rewritten. To-do item 6 is reworded to "on hold" (finding 6 on its lean). 08 tables have consistent column counts. Internal references (section name in row 45, "Open points" below) resolve. CLAUDE.md is unchanged.
4. Vendor grep re-run on the final text (output below). Every hit is history, a rule for any import, or marked "B27, off" / "Not spent while B27 is off". Two exceptions: 08:162 (finding 2) and 08:54/158 through option A's paid Google live (finding 3). The builder's two late wording fixes (08:83 and 08:162) were re-read: 08:83 is fine; 08:162 is finding 2.

## Tests run (all pass)
- `git diff --name-only cee1baed...origin/oracle/ps04`: `.handover/ps04-build.md`, `DECISIONS.md`, `docs/product/08-places-data-plan.md`. Only the three files; no CLAUDE.md.
- `git grep -n -E "8 Dec|rule 1|#45|10 Jan" origin/oracle/ps04 -- DECISIONS.md docs/product/08-places-data-plan.md`: DECISIONS 30, 41, 51, 60; 08 lines 7, 9, 14, 23, 25, 32, 34, 40, 44, 54, 158, 166, 167, 170. The rule 1 reminder is in both files (08:23, DECISIONS:51).
- `git grep -n -i -E "vendor|B27|paid placement" ...`: about 45 hits, read one by one (see point 4). Paid placement is at 08:29 (T32) and in row 45.
- Table column count with awk on both files: consistent.
- No code changed: no suite, lint, typecheck or GitHub Actions run (repo rule 11).

## Notes for the orchestrator
- plan/16:20 (F8) still says "switch on B27 vendor import". It is outside this part's files and logged as finding 7 (low).
- Still open for Nilay, as the build recorded: whether the 10 Jan paid-vendor fallback stands; repo rule 1 is unchanged until he edits it.

## Founder said

Nothing. Nilay typed nothing in this session.
