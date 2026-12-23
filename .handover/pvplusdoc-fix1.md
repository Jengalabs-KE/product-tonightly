# pvplusdoc-fix1 hand-over

Status: finished

The one fix round for PVPLUSDOC. Documents only. Built from the audit branch with `origin/main` (`01594096b`) merged in; the merge was clean.

Model and effort: the small model tier named in the brief; effort medium. (No identifier is written in the repo.)

## Founder said

(Nothing typed by Nilay in this session.)

## What changed

"08" is `docs/business/08-business-model.md`, "26" is `docs/product/26-paying-for-plus-by-mpesa.md`. "r1" and "r1b" are the two reviews in `.review/`.

| # | Place | Old words | New words | Point |
| --- | --- | --- | --- | --- |
| 1 | 08, section 7, "Plus's Tilly limits" | "Live searches have no daily cap in `tiers.ts`; file 06's "5 a day" is the beta figure for Free [open]." | "Live searches on Free are capped at **5 a day** at beta [confirmed, DECISIONS #18] (`services/agents/src/finder/limits.ts:33`)." | Major (both M1) |
| 2 | 08, section 6.2, deepest cash point | "...about KES 2.5M better than file 03 [open] (KES −29.8M). The gap rests on Plus's limits, which are Open: Nilay decides." | "...about KES 2.5M better [open] than file 03 (KES −29.8M). The gap will move when Plus's limits are set, which is Open: Nilay decides." | r1 5, r1b 5 |
| 3 | 08, last line of section 7 | "Files 01 to 07 were not edited." | "Files 01 to 07 were not edited, apart from [open] marks in 03, 06 and 07." | r1 5, r1b 6 |
| 4 | 26, "Marks" line | "...**[N]** Nilay decides (section 14)." | adds "**[open]** not settled yet, by the design or by Nilay." | r1 4, r1b 4 |
| 5 | 26, section 9, staff refunds, (c) | "(the path in the next bullet)" | "(the `RefundService` bullet below)" | r1b 2 |
| 6 | 26, same bullet, last sentence | "...a build should not count (b) or (c) against the user." | adds "[A, under N4]. This list may not be complete: see also the wrong amount sent back (section 10, example 6), an earlier period refunded by staff (below) and money on the till with no intent (section 10, check 3) [open]." | r1 1 and 3, r1b 1 and 2 |
| 7 | 26, section 9, "How the money goes back" | "for an `unknown` or `failed` payment" | "for an `unknown`, `failed` or `cancelled` payment" | r1 3 |
| 8 | 26, section 14, row N4 | "Refund window" | "Refund window. Also open: do staff refunds use up the once-a-year refund, and how is a refund by hand recorded (section 9)?" Options, recommendation and default unchanged | r1 2, r1b 3 |
| 9 | 06, "Marks" line | "**[C]** calculated." | adds "**[open]** Nilay decides (08, section 7, path written in full)." | r1 4, r1b 4 |
| 10 | 03, keys above the table | (no [open] key) | "**[open]:** Nilay decides (08, section 7, path written in full)." | r1 4, r1b 4 |
| 11 | 17, "Live searches" row | "Plus 60 and Plus Group 120 a month, from 2028" | "Plus 60 [open] and Plus Group 120 [open] a month, from 2028 ([open]: Nilay decides)" | r1 6, r1b 7 |
| 12 | `STATUS.md` | (no entry) | A short entry at the top for this round (repo rule 10) | |

The two reviews are copied unchanged: `.review/pvplusdoc-r1.md` (from the first review branch) and `.review/pvplusdoc-r1b.md` (from the second).

## Tests run

No test was run, so there are no count lines. Only Markdown changed, and a search of test files, `scripts` and `tools` for the five document names found none that reads them.

- `git diff --check`: clean, exit 0.
- AI vendor or tool names in added document lines: 0.

## Done when

- Start from the audit branch and merge current `origin/main`: **done**.
- Both reviews copied in as `.review/pvplusdoc-r1.md` and `r1b.md`: **done**.
- Major: 08 gives the Free cap of 5 a day with DECISIONS #18, file and line, and the [open] there is gone: **done** (row 1; the decision itself is at `DECISIONS.md:24`).
- Small minors that only mark or point: **done** (rows 2 to 11).
- No new rule, price, limit or code change: **done**. The [A, under N4] in row 6 marks a sentence already there. Row 8 adds two questions to N4, not an answer.
- Table of old and new words: **done**.

## Known limits

- The merge commit (`f73a11d93`) has git's default message, which repeats the session's branch name, and that name holds a vendor name. It was already pushed, and history is not rewritten here. The orchestrator may want to reword it when landing (for example with a squash).
- `.review/pl2-plus-c1.md` minors 4 and 5 were not in this task and stay open. So does the open-minor list under pl2-plus in `STATUS.md`, which was not edited.
- Already on `main`, not changed here: 03 (feature R1) gives Free 10 live searches a month beside a decided 5 a day.
- Not marked: DECISIONS #54 ("Plus limits: decide later") is not cited beside the marks.

## What is left

- Nilay decides: what Plus and Plus Group give, whether staff refunds use up the yearly refund, and how a refund by hand is recorded.
- For Nilay to check: GitHub shows this repository as **public** (checked on 23 Dec), while `CLAUDE.md` calls it private. The business plan, costs and payment design can be read by anyone.
