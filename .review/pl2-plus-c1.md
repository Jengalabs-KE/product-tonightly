# pl2-plus, check 1 (independent, report only)

Check: `origin/claude/pl2-plus-tilly-limit-ei9lzb` (d72e020f) against `main` (dc13a409): `docs/business/08-business-model.md` ("08") and `docs/product/26-paying-for-plus-by-mpesa.md` ("26"). Line numbers are the branch's copies unless said otherwise.

Fixed:
- **Major A (Plus gives less Tilly than Free): closed in 08.** The Plus cell shows Tilly turns, live searches and nudge reach as "Open: Nilay decides" (08:318). The rule that Plus gives more than Free on all three, in the same unit and period and against the app's daily cap, is written (08:327). No new limit number was added. The KES 1.94 and 2.58 per search in 08:143 come from prices already on main.
- **Major B (reconciliation and grace): closed in 26.** Check 1 covers every account where `planOf` says Plus, grace included (26:200), and its first way to pass is payment period plus grace (26:202 onward). Main's check 1 already counted grace; the branch adds the plain statement and examples (26:214-226). Example 2 (26:216) agrees with the 30-day month (26:34) and 3 days' grace (26:115).
- **Deciding votes on a free plan: correct** (26:143). It matches `tiers.ts:11-12` (a limit never stops voting or deciding) and 08:329. The API's "over 12 vote privately" is a privacy mode, not a limit on voting. See finding 5.
- **7 Feb: correct** (26:327, 26:216). 8 Jan 2027 plus 30 days is 7 Feb. No "8 Feb" is left in 26.
- **Staff refunds: consistent, but only partly written** (26:134). See finding 2.
- **Who sends back a wrong amount: correct** (26:226, copy 26:158). Plus money goes to Plansy's own till, so Plansy sends it back by hand (26:189). `settleUnknownByOps` does refuse to settle a different amount as paid (`services/payments/src/intents.ts:650`). See findings 3 and 4.
- **Dependent figures: marked open**, apart from the two in finding 1. Gross revenue rows are rightly unmarked, as they do not depend on the limits. "Nobody pays" (08 section 6.4) is rightly unmarked too.

Still open: the findings below. None stops landing.

Blockers: 0

Majors: 0

Findings:
1. [minor] Two figures that rest on the limits carry no [open] mark: "Plus at 1% of users from Apr 2027 adds about KES 0.25M net in 2027" (08:323, option D) and "about KES 2.5M better than file 03" (08:265).
2. [minor] 26:134 exempts only "a staff refund like this" (a late "paid" result) from the once-a-year window. Section 9 (26:186) is unchanged and lets staff raise the same `plus_window` refund as the payer. So a build could count the other staff send-backs (second payment, 26:194) against the user. It is also a new refund rule with no [A] or [N] mark.
3. [minor] 26:226 and 26:220-224 say ops sends money back by hand but name no record of it. `recordPaidByHand` needs an existing refund row (`services/payments/src/refunds.ts:387`), and the design does not say how one is made for an `unknown` or `failed` payment, or whether the 72-hour limit applies.
4. [minor] 26:226 "sends back whatever arrived" and the copy "We've sent it back" (26:158) do not cover a mismatch where nothing arrived (a forged result). Also, the code's ops texts still say "the venue or partner must send it back" (`intents.ts:469` and `:650`); build step 1 should name the Plus wording.
5. [minor, already on main] 08:317 says Free reminders reach everyone and only personal nudges stop at 15. `tiers.ts:12` and `:120` say Tilly reminds only the first 15. 26:143 now points to 08, so Nilay should settle this with the Plus limits.
6. [minor, already on main] 08:327 refers to "the daily cap the app really runs" without giving it. It is 20 asks a day (`tiers.ts:51`), while 08:317 offers Free 40 turns a month. Nilay needs both numbers to decide.
7. [minor, outside the two documents] `docs/business/06-tiers-and-pricing.md` (table, rows "AI concierge turns" and "Live searches"), `docs/product/03-feature-catalogue.md:362` and `07-ai-concierge-and-agents.md:47,163` still give Plus 200 turns and 60 searches. 06 also keeps Free at 5 searches a day, so the old fault still reads as fact there. 08:363 says those Plus figures no longer stand. The builder declared this.

## "oracle/pbb1 and oracle/pbb3 are already on main in newer form"

**True for what the reviews asked for. Not true literally: both branches hold things main lacks.** Each is 16 commits ahead of main (tips fe8dc296 and 393e10fe). Their last fixes (16 Dec) are later than main's copies (d7d8f568 and f10aa8d7, 10 Dec), so they are not simply older. Main's 08 and 26 are later versions in content (version 3 against version 2) and answer the round 2 findings of both, including the two majors and pbb3's minors 2 to 8.

What the branches have that main lacks:
- `.handover/pbb1-{build,fix1,fix2,rev1,rev2}.md` and `.review/pbb1-r{1,2}.md`.
- `.handover/pbb3-{design,fix1,fix2,rev1,rev2}.md` and `.review/pbb3-r{1,2}.md`.
- `docs/product/23-paying-for-plus-by-mpesa.md` and its index row. Main has the same design as file 26.
- In pbb1's 08: a "Readable copy" link to a private page; a proposed Free cap of 30 live searches a month (main says 10); its own "heaviest Free user" costing (main has a different one).
- In pbb3's design: two edge-table rows ("One day into grace" and "Switch off for more than 7 days"); "a refunded period covers nothing" in check 1; a switch-off extension written one day at a time by a nightly job (main keeps one from/to row).
- `docs/business/00-INDEX.md` is identical on pbb1 and main.

No change to 08 or 26 is needed from this list. Keep the branches, or copy the review records across, if the review trail matters. The builder's hand-over line "Both branches can be treated as landed" holds for the two documents' review findings only.

Tests: documents only, so no unit tests, lint or type checks.
- `git diff --check origin/main...<branch>`: clean.
- `git merge-tree --write-tree origin/main <branch>`: clean.
- Files changed by the branch: 3 (its hand-over, 08, 26).
- AI vendor or tool names in commit messages and added lines: 1 hit, the branch's own name quoted in `.handover/pl2-plus.md`. Remove or reword it when landing.
