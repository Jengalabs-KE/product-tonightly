# pvplusdoc, review 1 (independent, report only)

Blockers: 0. Majors: 1. Minors: 7.

Checked: the PVPLUSDOC build branch (tip 4c2fa60b1) against `main` (098a9d0b7), for minors 1, 2, 3, 6 and 7 of `.review/pl2-plus-c1.md`. "08", "26", "06", "03", "07" and "17" are the numbered files in `docs/business/` and `docs/product/`. Line numbers are the build branch's copies.

**Verdict: one small fix round.** The major is one sentence in 08. No price, limit or code changed.

## Major

**M1. 08:327 marks a founder decision as open, and leaves out a cap the app runs.** The new sentence says: "Live searches have no daily cap in `tiers.ts`; file 06's '5 a day' is the beta figure for Free [open]."
- 5 a day is decided: DECISIONS #18 ("5 a day at beta; review cost after 4 weeks"). The same file marks it "[confirmed, DECISIONS #18]" at 08:317.
- 08:11 defines [open] as "rests on Plus's Tilly limits". The Free cap does not.
- The code has this cap, only not in `tiers.ts`: `services/agents/src/finder/limits.ts:33` (`liveWebPerDay: 5, // founder decision #18`), enforced at `services/agents/src/finder/router.ts:378` and `:383` when live search is on. A reader of 08 would think no daily live cap exists.
- Why it matters: this is the paragraph Nilay uses to set Plus's limits. It tells him to compare Plus with "the daily cap the app really runs", then gives one of the two caps and calls the other undecided.
- Fix: "Live searches on Free are capped at 5 a day at beta [confirmed, DECISIONS #18] (`services/agents/src/finder/limits.ts:33`)." Drop the [open].

## Minors

1. **26:187, a new refund rule with no mark.** "Until Nilay settles N4, a build should not count (b) or (c) against the user" is a new default, but only the open question before it is marked. This is the fault c1 minor 2 raised. For (c) it also loosens the once-a-year limit, which 26:186 relies on to stop abuse: a refund asked for through staff would never count. Fix: mark it [A, under N4], or drop it for (c).
2. **26:187, the list is not complete, and one pointer is wrong.** It leaves out the wrong-amount send-back (section 10, example 6) and a staff refund of an earlier period (26:191). (c) says "the path in the next bullet", but that path is two bullets down (26:189).
3. **26:285, N4 does not ask the question.** 26:134 and 26:187 leave the staff refund rule to N4. The N4 row still asks only about the length of the window, so Nilay could answer it and leave this open. Fix: add "do staff refunds use up the once-a-year refund?" to the row.
4. **[open] is not explained in four of the five files.** Only 08 defines it. The mark lists in 06:3 and 26:7 do not have it, and 03 and 06 never say who decides. 26 uses it for "the design does not say", which is not 08's meaning. 07:47 does explain it. Fix: one line in each mark list, and "Open: Nilay decides" once in 03 and 06.
5. **08:265, the added sentence misleads.** "The gap rests on Plus's limits" reads as the cause of the KES 2.5M. The next sentence gives the real causes: savings and method changes. Both files use the same Plus cost (KES 40, 03-financial-projection:74), so the limits only move 08's side. The [open] also sits just before "(KES −29.8M)", which is file 03's own fixed figure. Fix: "about KES 2.5M better [open] than file 03 (KES −29.8M). The gap will move when Plus's limits are set."
6. **08:350 is no longer true.** It says "Files 01 to 07 were not edited." This branch edits 06. Fix: "apart from [open] marks in 06".
7. **17:55 still gives the old Plus figures as fact:** "Plus 60 and Plus Group 120 a month, from 2028". It is the same fault as c1 minor 7, in a file c1 did not name. 07 sends readers there for live-search limits. Fix: mark both [open] in the same round.

## The five c1 minors

| c1 minor | Result |
| --- | --- |
| 1. Two unmarked figures in 08 | **Closed.** Both carry [open] (08:265, 08:323). Wording: minor 5 |
| 2. Staff refunds and the yearly window | **Partly closed.** The late "paid" rule is marked at 26:134 and 26:187. Left: minors 1, 2 and 3 |
| 3. No record of a refund by hand | **Closed.** 26:190 names the gap and marks it [open]; nothing is invented |
| 6. The daily cap is not given | **Partly closed.** 20 asks a day is right. The live-search half is wrong: M1 |
| 7. Old Plus figures in 06, 03 and 07 | **Closed** in those files (06:22-23, 03:362-363, 07:47 and :163). Left: minors 4 and 7 |

## Every changed figure and reference

| Claim | Source | Result |
| --- | --- | --- |
| 20 Tilly asks a day on Free, `tiers.ts:51` | `asksPerDay: 20`. The server reads it (`apps/api/src/modules/ask/runtime.ts:48`) | Right, for signed-in users. Signed-out visitors get 10 (`stream.ts:32`) |
| The comment at `tiers.ts:43-44` says the server keeps it | Lines 43-46 | Right |
| Plus's 60 a day is an Example, `tiers.ts:52`, `:49` | `asksPerDay: 60`; `decided: false` | Right |
| No daily live-search cap in `tiers.ts` | None in that file | True, but misleading: M1 |
| "5 a day" for Free is [open] | DECISIONS #18; `limits.ts:33` | **Wrong: M1** |
| `recordPaidByHand`, `refunds.ts:387` | Takes an existing refund id and a partner reference; the comment at 386 says "the venue or partner paid" | Right. `refunds.ts:109-110` also refuses to raise a refund on an unpaid payment, which supports the open point |
| "The 72-hour limit below" | 26:192; `refund-policy.ts:41` | Right |
| KES 2.5M better than file 03's −29.8M | 08 table: −27,261 thousand; 03-financial-projection:175: −29.8M | Right |
| KES 0.25M net in 2027 | Unchanged figure, mark added | Right |
| Plus 200 and 60, Plus Group 400 and 120 | Unchanged figures, marks added. DECISIONS #54: "Plus limits: decide later" | Right |

Nothing about Plus's own limits reads as decided.

## For the orchestrator

- `STATUS.md:204` and the minors above it need closing when this lands. The builder left STATUS alone and said so.
- c1 minors 4 and 5 stay open. They were not in this task.
- Already on main, not caused by this branch: 03:361 says Free gets 10 live searches (a month), against 5 a day in DECISIONS #18.
- GitHub shows this repository as public. as the brief says; `CLAUDE.md` still says "(private)". The changed files add no personal data or secrets.

## Tests

Documents only, so no unit tests, lint or type checks were run.
- `git diff --check origin/main...<branch>`: clean, exit 0.
- `git merge-tree --write-tree origin/main <branch>`: clean, exit 0.
- Files changed: 6 (the hand-over and five documents). The five documents: 12 lines added, 11 removed, as the hand-over says. No code file changed.
- AI vendor or tool names in added lines and commit messages: 0.
