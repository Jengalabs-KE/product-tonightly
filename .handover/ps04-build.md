Status: finished
Model and effort I ran as: claude-haiku-5-5 (configured model; the serving model may differ), medium
What I did: Recorded Nilay's 8 Dec free-first data decision in the data plan, marked the 29 Nov paid vendor fill as replaced in part (kept as history), and added the T32 rule (paid placement never changes Takes or reviews; photo consent). Added DECISIONS.md row 45, pointers from rows 24 and 35, and an on-hold note in Founder to-do item 6. B27 is stated as off throughout.
Files changed: DECISIONS.md, docs/product/08-places-data-plan.md, .handover/ps04-build.md
Wiring files touched: none
Tests run and result:
- `git diff --name-only origin/main...HEAD` (after `git fetch origin main`): PASS. Output:
  .handover/ps04-build.md
  DECISIONS.md
  docs/product/08-places-data-plan.md
- `grep -n "8 Dec" DECISIONS.md docs/product/08-places-data-plan.md`: PASS. Both files show hits (for example 08-places-data-plan.md:7 "## Founder decision (8 Dec 2026): free first"; DECISIONS.md:51 row 45).
- `grep -n "rule 1" DECISIONS.md docs/product/08-places-data-plan.md`: PASS. The reminder is in both: 08-places-data-plan.md:23 "**Reminder for Nilay: repo rule 1 in CLAUDE.md is unchanged until you edit it.**" and DECISIONS.md:51 "**Reminder for Nilay: repo rule 1 in `CLAUDE.md` is unchanged until you edit it.**" Other hits are the existing rule 1 references.
- `grep -n -i -E "vendor|B27"` on both files: read hit by hit (about 60 lines). Vendor text is either history (the 29 Nov section, row 24/35 text), a rule that applies to any imported source, or a row marked "B27, off" or "Not spent while B27 is off". None presents the paid fill as the current plan. I read this grep before my last two wording fixes (the data model note and the "if vendor data were switched on" cost note); those two fixes were checked by reading them.
- `grep -n -i "paid placement" docs/product/08-places-data-plan.md`: PASS. Line 29: "**Paid placement never changes which Takes or reviews show.** ..."
- `grep -n "10 Jan" docs/product/08-places-data-plan.md`: PASS. Lines 25 and 167 list the fallback as an open point, not decided.
- `grep -n "#45" DECISIONS.md`: PASS. Row 24 (line 30), row 35 (line 41), row 45 (line 51), to-do item 6 (line 60).
- Commit trailer check `git log --format='%h %(trailers:key=Part-Token,valueonly,separator=%x2C)' cee1baedf65599ede387cf821786a7c31bc33c7e..HEAD | awk 'NF<2'`: PASS (no output).
- No build, lint or test suite run (documents-only brief). No GitHub Actions command run.

Self-check against the brief:
- The data plan opens with the 8 Dec decision and marks 29 Nov as replaced: the "8 Dec" grep shows the section as the first section; the 29 Nov section starts with "Status: **replaced in part**".
- No line presents the paid vendor fill as the current plan, and B27 is stated as off: checked by reading the vendor grep (see above). Vendor cost rows are labelled "Not spent while B27 is off" and the total row says it is not recalculated.
- DECISIONS.md row 45 added after row 44 in the same four-column format; rows 24 and 35 say "Replaced in part by #45 (8 Dec 2026)" without rewriting their text; to-do item 6 notes the on-hold status.
- The rule 1 reminder is in both files; CLAUDE.md unchanged (name-only diff shows no CLAUDE.md).
- T32 rule written under its own heading in 08 (grep "paid placement").
- The 10 Jan fallback is an open point, not decided (grep "10 Jan").
- This hand-over: Status finished, pushed.

Known limits:
- Vendor cost figures are old 29 Nov list prices, left as they were (not recalculated, per the brief). The total row says so.
- plan/18 (Google terms check) is not written; the document says so and does not decide it.
- The import route is described as planned, not built. No code.
- The text of plan/19 and plan/17 was checked against the brief for items 0.4 and N8 to N12 only. I did not re-read all of plan/17.
- I added a short "Status" paragraph and a "Vendor entries apply only if B27 is switched on" note beyond the brief's minimum, to keep vendor rows from reading as current. Nothing else was changed in the existing rules.

What is left or risky: Nilay to decide the 10 Jan paid-vendor fallback (DECISIONS #24 and #35 versus the 8 Dec decision). Repo rule 1 in CLAUDE.md still forbids bypassing bot protection and logins; the build does not change it.

## Founder said
nothing
