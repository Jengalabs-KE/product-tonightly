Status: finished
Model and effort I ran as: Sonnet 5.5, medium
What I did: Reworded reconciliation check 1 (section 10) to count payment period plus grace, grace held open by an open payment, comp, and a recorded switch-off extension.
Added the `plus_extensions` table (storage table, switch section) and made `held` (6.2 row, 6.3) say it does not stop grace and never turns Plus on.
Added edge-table rows and build step 3 test lines for each case.
Files changed: docs/product/23-paying-for-plus-by-mpesa.md, .handover/pbb3-fix2.md
Wiring files touched: none
Tests run and result:
- `git grep -n -i -E "check 1|covering|held|extension|grace" -- docs/product/23-paying-for-plus-by-mpesa.md`: pass; every hit read, none contradicts the new check 1 (hits at :115, :119, :130, :136, :193-:198, :209, :272, :284, :293-:302).
- `git diff --name-only origin/oracle/pbb3...HEAD`: pass. Output: `.handover/pbb3-fix2.md` and `docs/product/23-paying-for-plus-by-mpesa.md`.
Self-check against the brief:
- Grace passes: check 1 (:193 "plus grace (N5), covers now"); test line in build step 3 (:272) and edge row "One day into grace" (:299).
- Grace held open by an open payment passes: check 1 bullet 2 (:194); build step 3 test; edge row :302.
- Switch-off extension, more than 7 days: switch section (:284) writes one `plus_extensions` row per night; storage row (:209); check 1 bullet 4; edge row :300.
- `held` does not keep Plus on past grace: 6.3 (:130) and the 6.2 row (:119); test line "an account only in grace that is held still lapses".
- Plus on with no cover goes to `held`, and `held` never turns Plus on: check 1 (:198), 6.3 first sentence, edge row :298, test line in step 3.
- Status finished, committed (not pushed, as the session rules say).
Known limits: The extension is one row per night. Whether to store one row per day or one row per run of days is left to build. No code was run; this is design text only.
What is left or risky: Round 2's minors 2 to 8 are untouched (not this part's work). The stronger-model review stays the gate before build step 1.
Blocked on: n/a

## Founder said
nothing
