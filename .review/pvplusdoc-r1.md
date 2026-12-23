# pvplusdoc, review 1 (independent, report only)

**Blockers: 0. Majors: 1. Minors: 6.**

Reviewed: the builder's PVPLUSDOC branch, tip `4c2fa60b1`, against `main` (`01594096b`). Task: minors 1, 2, 3, 6 and 7 of `.review/pl2-plus-c1.md`. Line numbers are the branch's copies. "08" is `docs/business/08-business-model.md`, "26" is `docs/product/26-paying-for-plus-by-mpesa.md`, "06", "03", "07" and "17" are the files the task or this report names.

**Verdict: fix the major, then land.** It is a change to one sentence. No price, limit or code changed.

## Major

**M1. 08:327 marks a founder decision as open, and leaves out a cap the app runs.** The new words are: "Live searches have no daily cap in `tiers.ts`; file 06's "5 a day" is the beta figure for Free [open]."
- 5 live searches a day on Free is decided: DECISIONS #18 (`DECISIONS.md:24`, "5 a day at beta; review cost after 4 weeks"). The same page marks it [confirmed, DECISIONS #18] at 08:317 and relies on it at 08:342.
- 08 defines [open] as "rests on Plus's Tilly limits" (08:11). This figure does not.
- The sentence is true of `tiers.ts` but misleads. The app does run a daily live-search cap of 5: `services/agents/src/finder/limits.ts:33`, enforced at `services/agents/src/finder/router.ts:378-383`. This paragraph tells Nilay to compare Plus with "the daily cap the app really runs", so he needs that number too.
- Suggested words: "Live searches are capped at **5 a day on Free** [confirmed, DECISIONS #18] (`services/agents/src/finder/limits.ts:33`)."

## Minors

1. **26:187, last sentence, is a new refund rule with no mark.** "Until Nilay settles N4, a build should not count (b) or (c) against the user" is an instruction to the build, straight after the text calls both [open]. This is the fault old minor 2 raised. For (c) it also weakens the limit: a refund inside the window that staff raise would never count, while 26:186 says once a year "stops abuse". Mark it [A], or drop it.
2. **The new open points are not in Nilay's decision list.** 26:134 and 26:187 say "under N4", but N4 (26:285) asks only 7 days, 48 hours or none. If he answers it, staff refunds are still unsettled. The refund-record question (26:190) has no row in section 14 either. Add both there.
3. **The list of staff refunds (26:187) is not complete, and its heading is wrong for two of three.** It is headed "Which staff refunds sit outside the once-a-year window", but (b) and (c) are open. It leaves out a wrong amount sent back (26:227), an earlier period refunded by staff (26:191) and money on the till with no intent (26:209). In 26:190, "`unknown` or `failed`" should also say `cancelled`, as 26:134 does.
4. **[open] is not explained in 26, 03 or 06.** 26:7 lists only [S], [A] and [N]; 06:3 lists only [S], [A] and [C]; 03 has no key for it. 07:47 and 08:11 do explain it. 03:363 uses a third form, "[open, Plus Group limits]". Use [N] in 26, and add one line to 06 and 03: "[open]: Nilay decides (08, section 7)".
5. **Two sentences in 08 are now wrong or misleading.**
   - 08:350 says "Files 01 to 07 were not edited". This branch edits 06.
   - 08:265 says the KES 2.5M gap "rests on Plus's limits". The [open] mark is right, because 08's side will move when the limits are set. The reason is not: 08 and file 03 use the same Plus cost to serve (KES 40 and KES 120, file 03 line 74), so the limits do not cause the gap. The next sentence gives the real causes. Suggested: "It will move when Plus's limits are set."
6. **One more file still gives Plus limits as fact.** 17:55 says "Plus 60 and Plus Group 120 a month, from 2028" with no mark. Old minor 7 did not name this file, so the builder did not miss a listed place, but the same fault remains.

## The five old minors

| Old minor | Result |
| --- | --- |
| 1. Two figures with no [open] mark | **Closed.** 08:265 and 08:323 are marked. Wording: minor 5 |
| 2. Staff refunds and the window; no mark on the rule | **Partly closed.** The late "paid" rule has [A] (26:134). A new unmarked rule came in: minors 1 to 3 |
| 3. No record named for a refund by hand | **Closed as an open point.** 26:190 names the gap and the 72-hour question. It is not in Nilay's list: minor 2 |
| 6. The daily cap not given | **Closed for asks** (20 a day, beside Free's 40 a month at 08:317). **Wrong for live searches:** M1 |
| 7. Old Plus figures in 06, 03 and 07 | **Closed for the places named:** 06:22-23, 03:362-363, 07:47 and 07:163. One more file: minor 6 |

## Every figure and reference checked

| Claim on the branch | Checked against | Result |
| --- | --- | --- |
| Free 20 asks a day, `tiers.ts:51` | `packages/contracts/src/tiers.ts:51` | Correct |
| "The server already keeps it", comment at lines 43-44 | `apps/api/src/modules/ask/runtime.ts:48` reads the cap from `tiers.ts`; `router.ts:233` enforces it | Correct. It covers signed-in people; visitors get 10 (`apps/api/src/modules/ask/stream.ts:32`) |
| Plus 60 a day is an Example, `tiers.ts:52` and `:49` | Same file, `decided: false` | Correct |
| No daily live-search cap in `tiers.ts` | Same file | True, but see M1 |
| "5 a day" for Free is [open] | DECISIONS #18 | **Wrong** (M1) |
| `recordPaidByHand`, `refunds.ts:387`: needs an existing refund and a partner reference; written for venue or partner refunds | `services/payments/src/refunds.ts:386-394` | Correct |
| 72-hour limit "below" | 26:192 | Correct |
| KES 2.5M better than file 03 | −27.261M (08:261) against −29.8M (file 03 line 175) = 2.54M | Correct |
| KES 0.25M net in 2027 | 109,300 user-months × 1% × KES 229 = KES 250,297 | Correct |
| Plus 200 and 60, Plus Group 400 and 120 | Unchanged from `main`, now marked | Correct |
| Plus limits are open | DECISIONS #54 (`DECISIONS.md:60`): "Plus limits: decide later" | Correct. Worth citing beside the marks |

Price, limit and code changes: none. A word-by-word diff of the five documents shows only added words and marks.

## The builder's hand-over

- Row 1 says 08 "section 5"; the sentence is in section 6.2.
- "Nothing reads as decided that is not" does not hold for 26:187 (minor 1).
- The other rows match the diff. The counts (5 documents, 12 lines added, 11 removed) are right.

## Public repository

- The added lines hold no personal data, secrets, phone numbers or email addresses, and no AI vendor or tool names. Commit messages and author are clean.
- For the orchestrator, not a finding on this branch: GitHub reports this repository as **public**, while `CLAUDE.md` calls it private. The business plan, costs and payment design are therefore readable by anyone. Nilay should confirm that is intended.

## Checks run

Documents only, so no unit tests, lint or type checks.
- `git diff --check origin/main...<branch>`: clean.
- `git merge-tree --write-tree origin/main <branch>`: clean, no conflicts. `main` has moved since the branch started, but not in these five documents, `tiers.ts`, `refunds.ts` or `DECISIONS.md`.
- Search of all Markdown, code and HTML for the old Plus figures: one unmarked statement of fact left in the current product documents (17:55). `design/prototype-v3-data/README.md:108` describes an option and carries its own "Example" note.
