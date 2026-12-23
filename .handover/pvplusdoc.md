# pvplusdoc hand-over

Status: finished

Brief: `.review/pl2-plus-c1.md`, minors 1, 2, 3, 6 and 7. Documents only. Plus figures are marked open; nothing is decided, no price, limit or code changed.

Model and effort: small model tier as briefed; effort medium. (The identifier is not written in the repo.)

## Founder said

(Nothing typed by Nilay in this session.)

## What changed

Five documents, 12 lines added and 11 changed. No other file touched. STATUS.md not edited.

| # | Place | Old words | New words | Mark |
| --- | --- | --- | --- | --- |
| 1 | `docs/business/08-business-model.md`, section 5 (deepest cash point) | "This file ends 2029 about KES 2.5M better than file 03 (KES −29.8M)." | "...about KES 2.5M better than file 03 [open] (KES −29.8M). The gap rests on Plus's limits, which are Open: Nilay decides." | [open] added (review finding 1) |
| 2 | `docs/business/08-business-model.md`, option table, "Three-year result" row | "Plus at 1% of users from Apr 2027 adds about KES 0.25M net in 2027" | "...adds about KES 0.25M net in 2027 [open] (it rests on Plus's limits, which are Open: Nilay decides)" | [open] added (review finding 1) |
| 3 | `docs/business/08-business-model.md`, section 7, "Plus's Tilly limits" paragraph | "...against the daily cap the app really runs." (no figure given) | Adds: the cap is 20 Tilly asks a day on Free (`packages/contracts/src/tiers.ts:51`; comment at lines 43–44). Plus's 60 a day (`tiers.ts:52`) is an Example, because `decided: false` (`tiers.ts:49`). `tiers.ts` has no daily live-search cap; file 06's "5 a day" is the beta figure for Free [open]. | Figure given from code (review finding 6); Plus 60 not decided |
| 4 | `docs/product/26-paying-for-plus-by-mpesa.md`, section 6.3 table, late "paid" row | "A staff refund like this does not use up the user's once-a-year window" | "...does not use up the user's once-a-year window [A, under N4]" | [A] added (review finding 2) |
| 5 | `docs/product/26-paying-for-plus-by-mpesa.md`, section 9, new first bullet after the window bullet | (no list of staff refunds) | Which staff refunds sit outside the window: (a) late "paid" refund, not counted, [A, under N4]; (b) second-payment refund, and (c) staff-raised `plus_window` refund: the design does not say whether they use the window [open]. Until N4 is settled, a build should not count (b) or (c) against the user. | (a) [A]; (b) and (c) [open] (review finding 2) |
| 6 | `docs/product/26-paying-for-plus-by-mpesa.md`, section 9, "How the money goes back" | "...ops reverses the payment ... and records it (`recordPaidByHand`) [A: ...]." | Adds: [open] on which refund row ops creates for an `unknown` or `failed` payment, the reference it records, and whether the 72-hour limit applies. Cites `services/payments/src/refunds.ts:387`, which takes an existing refund and was written for a refund the venue or partner paid. | [open] (review finding 3) |
| 7 | `docs/business/06-tiers-and-pricing.md`, table, "AI concierge turns" row | "Up to 200" / "Up to 400, shared..." | "Up to 200 [open]" / "Up to 400 [open], shared..." | [open]. Plus Group figure included |
| 8 | `docs/business/06-tiers-and-pricing.md`, table, "Live searches" row | "60 a month" / "120 a month" | "60 a month [open]" / "120 a month [open]" | [open]. Plus Group figure included. Free "5 a day at beta" left as is (not a Plus figure) |
| 9 | `docs/product/03-feature-catalogue.md`, R2 | "More concierge turns (200) and live searches (60) a month" | "(200 [open]) ... (60 [open])" | [open] |
| 10 | `docs/product/03-feature-catalogue.md`, R3 | "shared 400 turns and 120 live searches." | "... [open, Plus Group limits]." | [open] |
| 11 | `docs/product/07-ai-concierge-and-agents.md`, line 47 (cost guardrails) | "Plus 200, Crew 400 (paid tiers from 2028)" | "Plus 200 [open], Crew 400 [open] (...; Plus and Plus Group limits are Open: Nilay decides)" | [open] |
| 12 | `docs/product/07-ai-concierge-and-agents.md`, line 163 (metrics table) | "Free 40 (soft cap), Plus 200, Crew 400" | "Free 40 (soft cap), Plus 200 [open], Crew 400 [open]" | [open] |

## Tests run

No test covers Markdown. Nothing was run beyond the check below.

- `git diff --check`: clean (no output, exit 0).
- Vendor-name check on added lines: 0 hits.
- Stat: `5 files changed, 12 insertions(+), 11 deletions(-)`.

## Done when

- Two figures that rest on Plus limits carry [open] (08 section 5 and option table): **done** (rows 1 and 2).
- Staff refunds outside the once-a-year window are named, and the rule has its mark: **done** (rows 4 and 5). Only (a) is stated as outside the window, marked [A, under N4]. (b) and (c) are marked [open].
- Refund by hand: where it is recorded is stated (`recordPaidByHand`); the open point is marked (row 6).
- Daily cap the app runs, from `tiers.ts` with file and line: **done** (row 3): 20 asks a day on Free, `packages/contracts/src/tiers.ts:51`.
- Old Plus numbers in 06, 03 and 07 marked open: **done** (rows 7 to 12).
- Table lists each place, old words and new: **done** (above).
- Nothing reads as decided that is not: checked. Plus and Plus Group figures are marked [open] wherever they appear in these five files. No price, limit, or code changed. STATUS.md untouched.

## Known limits

- The review file reads the pl2-plus branch (d72e020f) against main (dc13a409). Main has moved (now f4032ee60), and its 08 is version 4. Line numbers differ, so the table gives main's text, not the review's line numbers. The table's "old words" are main's words before this change.
- Not in the brief and left alone: review finding 4 (a wrong amount where nothing arrived, and the ops send-back wording in `services/payments/src/intents.ts:469` and `:650`); finding 5 (08's reminder wording against `tiers.ts:12` and `:120`).
- The file 06 Free figures (40 turns a month, 5 live searches a day) are not Plus figures, so they are unchanged. They still read as fact in 06. The review flagged this.
- The "Crew" name is still in 07. It was renamed Plus Group under decision #19; the 07 text was not touched beyond the marks.
- I did not check the `MVP_LIMITS` server cap that `tiers.ts:43–44` names. I cite the comment as the file's own claim.
- Branch: the session's assigned branch was used. Its name is in the session setup, not repeated here, because the repo rule on branch names bars the vendor name. The orchestrator should confirm that name is the one it expects before landing.

## What is left

- Nilay decides: Plus and Plus Group limits (the open figures above), N4 (the refund window and whether staff refunds count), and the ops refund row for `unknown` or `failed` payments (row 6).
- Other review items not in this brief (findings 4 and 5), and the Free figures in 06 if Nilay wants them checked.
- Nothing is bought, deployed or sent. No messages sent.
