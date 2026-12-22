# pl2-plus

Status: finished
Model and effort: sonnet, medium

## Read this first

- Both documents were already on main, newer than the two branches: `docs/business/08-business-model.md` (version 3, commit d7d8f5683) and the M-Pesa design, renumbered to `docs/product/26-paying-for-plus-by-mpesa.md` (version 3, commit f10aa8d75). I edited main's copies.
- I did **not** merge `oracle/pbb1` or `oracle/pbb3`. Nothing from them was added: main's 08 already answers the branch's review findings (the branch never got an approving review), and main already has both index entries in `docs/product/00-INDEX.md`. Merging pbb3 would bring back a second, older copy of the design as file 23. Both branches can be treated as landed.
- Branch: the session was assigned `claude/pl2-plus-tilly-limit-ei9lzb`. Its name goes against the repo rule that branch names never name the AI vendor (CLAUDE.md, decision 146). I pushed only there, as told. Please rename it or squash it when landing.

## What changed

A. `docs/business/08-business-model.md` (version 4)
- Plus's Tilly limits (turns, live searches, people Tilly nudges) now read "Open: Nilay decides". No new number.
- One rule written down: Plus gives more Tilly than Free on all three, in the same unit and period, also against the cap the app really runs.
- Heaviest-Plus-user worst case removed; the formula per search and per turn is given instead.
- New mark [open] on figures that rest on the limits: cost to serve, paid-tier net income, 2028 and 2029 contribution, break-even users and payers, 2028 and 2029 costs and results, deepest point, venue scenario, sensitivities (except "nobody pays"), option results. The old values are still shown, not re-modelled.

B. `docs/product/26-paying-for-plus-by-mpesa.md` (version 4)
- Main's check 1 already counted grace. It now also says plainly that it looks at every account in grace, and why.
- Six made-up examples: paid, in grace, lapsed, paid late, paid twice, wrong amount.
- Wrong amount: the design now says who sends the money back (Plansy, by hand, before settling as not paid). New user copy for it.
- Also fixed, not asked for: section 7 said only the first 12 people vote on a free plan, against the document's own rule that a limit never blocks deciding (and against `tiers.ts`). Early renewal date 8 Feb corrected to 7 Feb (30 days). A staff refund does not use up the user's once-a-year refund.

## Tests

Words only, so no unit tests, lint or type checks apply (no code or package file changed). Checks run:
- `git diff --check`: clean.
- Table column check: 08: 153 table rows, 0 bad. 26: 130 table rows, 0 bad.
- `git merge-tree --write-tree origin/main HEAD`: clean.
- Search of commit messages and diff for AI vendor names: 0 hits.
- One review pass was not run; the figures were not re-modelled.

## Done when

- Major A answered in the text: yes (08 section 7).
- Major B answered in the text: yes (26 section 10).
- No Plus limit for Tilly remains as a fact: yes in 08. **No in other files**, which the brief did not name: `docs/business/06-tiers-and-pricing.md`, `docs/product/03-feature-catalogue.md` (R2: 200 turns, 60 searches), `docs/product/07-ai-concierge-and-agents.md`, and `packages/contracts/src/tiers.ts` (Plus 60 asks a day, remind 40, tagged "Example"). 08 section 8 says 06's Plus figures no longer stand.
- Merges cleanly into main: yes, at the time of the push.

## Known limits and what is left

- Nilay decides the three Plus limits; then re-model the [open] figures and update the files above and `tiers.ts`.
- `tiers.ts` runs Free at 20 asks a day today (STATUS.md, pb2b). Any Plus number must beat that or the cap must change.
- The extra payments review the design asks for before any build (26, section 13 item 8) has still not happened.
- The wrong-amount copy and the manual send-back are new design; the build must replace the general failure text there.

## STATUS.md line (not edited here)

pl2-plus (22 Dec): Plus's Tilly limits are now Open for Nilay in the business model (08 v4), figures that rest on them are marked [open]; the M-Pesa design (26 v4) covers grace accounts in reconciliation with worked examples. Docs only.

## Founder said
nothing
