Status: finished
Model and effort I ran as: opus, high (Mac seat mac-plansy-a)
What I did: wrote the plan 19 B3 design, `docs/product/23-paying-for-plus-by-mpesa.md`: entry points, the Plus pay sheet,
payment states (reusing `services/payments` IntentState) and new Plus-on-the-account states, renewals by tap, grace and
lapse, refunds, reconciliation, storage, store rules, go-live checklist, build steps and 10 decisions for Nilay. Index row added.
Files changed: docs/product/23-paying-for-plus-by-mpesa.md (new), docs/product/00-INDEX.md, .handover/pbb3-design.md
Wiring files touched: none
Tests run and result:
- `git diff --name-only origin/main...HEAD`: only the three files above
- `grep -ril claude docs/product/23-paying-for-plus-by-mpesa.md`: no output
Self-check against the brief:
- Every state written with what the user sees and what the system does: section 6.1 (payment, 9 states) and 6.2 (Plus on
  the account, 8 states), copy in section 8.
- Starts from the upgrade screen and never takes money: section 4 entry points; `payments.plus.open` off by default ends at
  "Payment is not open yet"; going live needs Nilay's yes in DECISIONS.md plus section 12 (named in section 2 and 12).
- D1, D3, D8, D9 kept: section 2 table says how for each (new purpose `plus_subscription` only to Plansy's own till; a new
  tap per purchase and renewal; Plus on only on `succeeded` with the exact amount; same stored fields).
- Decisions for Nilay with options, recommendation and safe default: section 13 (N1 to N10).
- Hand-over finished and pushed: this file.
Known limits: Daraja behaviour (Ratiba standing orders), App Store and Play rules, VAT/eTIMS and licensing are marked [A],
not checked against live sources. B2 screens (pdub) not drawn yet, so entry points are named by role, not screen id.
Prices are examples pending pbb1's B2 decision row.
What is left or risky: plan 19 and repo rule 4 name Fable for payments; this pass ran on Opus, so a Fable review before any
build is recommended. No readable Claude Doc copy made (the brief did not ask; the server can add one with the merge).
Default applied without asking: doc number 23 (no other branch uses docs/product/23+).

## Founder said
nothing
