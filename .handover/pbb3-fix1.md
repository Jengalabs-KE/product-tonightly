Status: finished
Model and effort I ran as: opus, high (Mac seat mac-plansy-a, the design's builder)
What I did: version 2 of docs/product/23-paying-for-plus-by-mpesa.md, fixing all 17 findings of .review/pbb3-r1.md, and a new
section 16 "Money-path edges" (finding 3): every edge with its state, the user's copy and the outcome.
Files changed: docs/product/23-paying-for-plus-by-mpesa.md, .handover/pbb3-fix1.md
Wiring files touched: none
Findings and fixes:
1. [major] Target from the clock: now `subscription:<user>:after:<paid_until|none>` for every product, one open Plus intent per user, out-of-date sheets refused at the tap (5.1); build step 2 tests it.
2. [major] Store rules: section 12 restates Apple 3.1.1, 3.1.1(a), 3.1.3(a), 3.1.3(b) and Google Play's policy as the review read them (marked to confirm); N2 now has options (a), (b), (c) with cost and price effect; section 4 marks every entry point web or app; the safe default is no price, button, link or call to action in either native app; reminders in the apps carry no [Renew].
3. [major] Definition of done: section 16 lists the 15 money-path edges from the finding, each with state, copy and outcome; build step tests reference them; section 13 item 6 asks for a sandbox run of every edge.
4. `held` never turns Plus on or off, freezes the account, has ways in and out, a 7-day limit and copy (6.3); reconciliation check 1 now means "a payment whose granted period covers now, or a comp".
5. Period stored on the intent at prepare, in the hash, granted exactly; grace never ends while a Plus intent is prompt_sent or unknown (5, 6.2).
6. Refunds: says RefundService does not fit; a small `plus_window` path, whoMustAct plansy; by hand from the business portal under N8's default (9).
7. Section 5.2 lists every type and check that needs a Plus variant.
8. D1 row and section 13 item 2: the Plus paybill goes into `tonightlyShortcodes` before credentials, with a test (build step 1).
9. Section 15 "The switch": server-side in prepare and startPayment, fails closed, sandbox never grants in production, switch-off after go-live pauses grace and extends paid_until, with copy.
10. N3 (b) now says it needs Nilay to change D3 for Plus and what replaces the tap.
11. Added `cancelled`, refund failed; `timed_out` set at the nightly run with the approval expiring at 10 minutes; copy for comp, held, ended_by_refund, refund failed (6.1, 6.2, 8).
12. Section 13 item 8 and section 15: a Fable review gates build step 1.
13. "We'll send an M-Pesa PIN prompt to the phone ending 001."
14. Another number: stored by reference for that payment only, deleted 30 days after it is final [A]; DPIA row named; the phone reference is in the hash (5, 11).
15. pbb1 and pdub files marked "on its branch until merged" (both now exist on oracle/pbb1 and the pdub branch).
16. Vault retention now the refund window, 7 days, matching N8.
17. Grace copy: "Your paid time ended on 8 Jan. Plus stays on until 11 Jan so you can renew."
Tests run and result:
- `git diff --name-only origin/oracle/pbb3...HEAD`: docs/product/23-paying-for-plus-by-mpesa.md, .handover/pbb3-fix1.md
- `grep -ril claude docs/product/23-paying-for-plus-by-mpesa.md`: no output
Known limits: store facts taken from the reviewer's reading (8 Dec 2026), not re-checked live by this seat; [A] items unchanged.
What is left or risky: a Fable review of version 2 (rule 4) before any build.

## Founder said
nothing
