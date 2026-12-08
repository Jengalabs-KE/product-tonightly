# 23. Paying for Plus by M-Pesa (design only)

Version 1, 9 Dec 2026. Plan 19, row B3: "Paying for Plus by M-Pesa: design only, no money taken until Nilay says yes (decision 40, payments rule)."

**Nothing here is live.** No till, no Daraja keys, no sandbox calls, no sign-ups. The upgrade button ends at "Payment is not open yet" until Nilay writes his yes in `DECISIONS.md` and the checks in section 12 are done.

Marks: **[S]** from a repo document, **[A]** assumed (to confirm), **[N]** Nilay decides (section 13). Every price and limit is an **example** until Nilay answers the B2 decision row (task pbb1, `docs/business/08-business-model.md`). Prices used below, all [A]: Plus KES 299 a month or KES 2,500 a year; Plus Group KES 799 a month; Plan pass KES 99 once (`docs/business/06-tiers-and-pricing.md`).

## 1. In one paragraph

A free user taps **Get Plus**. Plansy shows one pay sheet: what they get, the price, how long it lasts, the masked M-Pesa number, and that it does not renew by itself. They tap **Pay KSh 299**. M-Pesa asks for their PIN on their phone. When M-Pesa confirms the exact amount, Plus turns on until a set date. Seven days before that date Plansy reminds them; renewing is another tap and another PIN. Nothing is ever taken without a fresh tap. If they do not renew, Plus ends after a short grace period and the account goes back to free, with nothing lost.

## 2. Rules this design keeps

| Rule | Where it comes from | How this design keeps it |
| --- | --- | --- |
| No money until Nilay says yes | Payments rule; decision 40 [S] | A config switch `payments.plus.open`, off by default. While off, every entry point ends at "Payment is not open yet" (B2 design, task pdub). `PaymentService` already refuses any provider but `mock` and `daraja_sandbox` (review fix M10 in `services/payments`); going live needs a code change made only after Nilay's yes |
| D1: customer money never lands on Plansy's till | `services/payments` [S] | Plus is Plansy's own product, so its money goes to Plansy's own till. That is allowed today only for the `venue_subscription` purpose. A new purpose, `plus_subscription`, joins it. Deposits, bill shares and chip-ins stay refused on our till, so the two can never mix |
| D2: the pay sheet shows everything before the tap | [S] | A Plus pay sheet (section 5). The tap approves a hash of exactly what was shown, including the till number |
| D3: no prompt without the payer's own fresh tap | [S] | Unchanged. Every purchase and every renewal is a new tap on a new sheet. No automatic charges, no "pay later", no agent or timer can start one. Tilly can open the sheet; only the user's tap sends the PIN prompt |
| D5: one open prompt per payer per target | [S] | The target is the Plus period being bought (`subscription:<user>:<period start>`). At most 3 prompts in 15 minutes |
| D6: status checks, then `unknown` | [S] | Unchanged, same copy |
| D7: plain failure reasons | [S] | Unchanged, Plus copy in section 8 |
| D8: idempotency, exact amount, final states never flip | [S] | Plus turns on only on `succeeded` with the exact amount. A late contradicting result never flips it; it goes to ops |
| D9: store only what is needed | [S] | Same as deposits: amount, payee, state, provider references, a keyed hash of the receipt code. No phone number, no balance |
| D10: amount caps, pause after 3 failures | [S] | Plus prices sit far under the caps. The 3-failures pause applies to all payments together |
| D12: nightly reconciliation | [S] | Plus adds two checks (section 10) |
| A limit never blocks making, joining or deciding a plan | Plan 19, B2 [S] | Losing Plus never removes anyone from a plan or stops a plan going ahead (section 7) |

## 3. What can be bought

| Product | Lasts | Price (example) | Gives | When |
| --- | --- | --- | --- | --- |
| Plus, monthly | 30 days | KES 299 | Plus limits for one account | First, when payments open |
| Plus, yearly | 365 days | KES 2,500 | Same | With monthly |
| Plus Group, monthly | 30 days | KES 799 | Plus Group limits; perks for up to 10 members inside the buyer's plans | Later [N]; same flow |
| Plan pass | One plan, until 24 hours after the plan's night | KES 99 | One Plan group for one plan | Later [N]; same flow, target is the plan |

One user buys for their own account only. Gifts and paying for a friend are out of scope [N10].

## 4. Where a user starts

| Entry point | Where it is drawn | What it opens |
| --- | --- | --- |
| Upgrade screen (plan comparison) | B2 screens, task pdub, `design/prototype-v3-data/` | The pay sheet for the chosen product |
| Near or at a limit (Tilly's daily asks, group size) | B2 screens | The upgrade screen, never straight to a PIN |
| Settings, "Plansy Plus" | This document, section 8 | Status, renew, receipts, "Turn off reminders" |
| Renewal reminder (in-app card and push, 7 days and 1 day before the end) | This document | The renewal pay sheet |
| Tilly, when asked "how do I get Plus?" | This document | Tilly answers and shows a button to the upgrade screen. Tilly never sends a prompt |

While `payments.plus.open` is off, each of these ends at "Payment is not open yet" with **Tell me when it opens** (a saved wish, no contact data beyond the account).

## 5. The pay sheet

One screen, every line visible before the button:

```
Plansy Plus, monthly
KSh 299 for 30 days, until 8 Jan 2027
Does not renew by itself. We'll remind you 7 days before.

Paid to:        Jenga Labs (Plansy), paybill 000000   <- example number
M-Pesa number:  +254 7•• ••• 001   [Change]
Refunds:        Full refund if you ask within 7 days of paying.   <- [N4]
Fee:            None

[ Pay KSh 299 ]
You'll get an M-Pesa PIN prompt on this phone.
```

- The amount, period, end date, payee name and number, masked phone, refund line and fee are all in the approval hash (as D2 and fix M5 do for deposits). Changing any of them voids the tap.
- "Until" is worked out on the sheet from the current end date (section 6): renewing early adds time to the end, it never wastes days.
- Changing the number opens a field; the new number is checked for shape (`2547…` or `2541…`) and never stored in plain text (the existing phone store and `payerPhoneRef`).
- The sheet uses the account's language setting; amounts in whole shillings.

`PaySheet` in `services/payments/src/types.ts` is booking-shaped today (venue, date, party size). Plus needs a variant: product, period start and end, renews-by-itself flag (always false at first).

## 6. States

### 6.1 The payment (reuses `IntentState` in `services/payments`)

| State | What the user sees | What the system does |
| --- | --- | --- |
| `created` | The pay sheet | Intent saved with the sheet hash; no prompt yet |
| `timed_out` | Nothing new; the sheet, if reopened, is a new one | No tap within 10 minutes; the intent closes |
| `prompt_sent` | "Check your phone for the M-Pesa prompt." (first 90 seconds) | Approval spent and intent claimed in one step; STK Push sent; status checks at 30, 60, 120 seconds, then every 5 minutes for 30 minutes |
| `prompt_sent`, after 90 seconds | "We're checking with M-Pesa. Please don't pay again yet." | Checks continue; no new prompt for this period |
| `succeeded` | "You're on Plus until 8 Jan 2027." Receipt in Settings | Only with the exact amount. Turns Plus on (6.2) in the same transaction. Receipt message in the app; M-Pesa sends its own SMS |
| `failed` (cancelled, wrong PIN, not enough money, phone unreachable, timed out on M-Pesa) | The plain reason and **Try again** (a new sheet and tap) | Counts towards 3 failures in a Nairobi day |
| `unknown` | "We couldn't confirm your payment yet. Don't pay again: if money left your M-Pesa, we'll sort it out within one working day." | Ops matches it against the till statement with `settleUnknownByOps`. Plus stays off until settled. If settled as paid, Plus turns on from the settle time and the user is told |
| `refund_requested` | "Refund asked for. It goes back to your M-Pesa within 3 working days." | Plus ends at once (6.2). Reversal via Daraja (full amount only) |
| `refunded` | "Refunded KSh 299 to your M-Pesa on 3 Jan." | Receipt updated |

### 6.2 The Plus plan on the account (new: `plus_entitlements`)

| State | Plus features? | How it starts | How it ends |
| --- | --- | --- | --- |
| `free` | No | Every account starts here | A paid period begins, or staff give a comp |
| `active` | Yes | A `succeeded` Plus payment. New `paid_until` = the old `paid_until` plus the period if the account is `active`, `renewal_due` or `grace`; otherwise now plus the period | `paid_until` passes, or a refund |
| `renewal_due` | Yes | 7 days before `paid_until` (a view of `active`, used for reminders) | Renewed (back to `active` with a later date), or `paid_until` passes |
| `grace` | Yes | `paid_until` passes with no renewal | A renewal (back to `active`; the new period starts at the old `paid_until`, so grace days are not free time), or 3 days pass [N5] |
| `lapsed` | No | Grace ends | A new purchase (back to `active` from now) |
| `ended_by_refund` | No | A refund on the latest paid period | A new purchase |
| `comp` | Yes | Staff give Plus free with a reason and end date (beta testers, an apology after an outage) | Its end date; staff only, audited |
| `held` | Yes, until ops decides | A late M-Pesa result contradicts a final state (D8, fix M4), or a dispute is open | Ops clears it; no money moves by itself |

Rules:
- **Only a `succeeded` payment with the exact amount, or staff, turns Plus on.** `unknown` never does; neither does the user's word, Tilly or the app.
- **One source of truth.** Every Plus check in the app and API reads one function, `planOf(user, at)`, which returns `free`, `plus` or `plus_group` from this table. B2's plan flag (task pb2b) is this function's answer.
- `paid_until` is stored in UTC; every date shown is Nairobi time, day first ("8 Jan 2027").
- A user who turns off reminders keeps Plus until `paid_until`. There is nothing to cancel because nothing renews by itself.

## 7. When Plus ends

Going from Plus back to free never takes anything away that a plan needs:

- Plans already made keep all their members, even past the free group size. New invites to those plans follow the free limit, but joining by an invite link already sent still works (B2: a limit never blocks joining).
- Tilly's daily asks go back to the free number from the next Nairobi day.
- Saved places, Takes, history and group memory are kept. Plus-only views show again when Plus is back.
- The user sees one card: "Plus ended on 8 Jan. You're on Free. Nothing you made is lost." with **Get Plus again**.

## 8. Copy for each moment (plain, short; Swahili in the same file once written)

| Moment | Text |
| --- | --- |
| Payments closed | "Payment is not open yet. We'll tell you when Plus is ready." [Tell me when it opens] |
| Sheet | As section 5 |
| Waiting | "Check your phone for the M-Pesa prompt." |
| Slow | "We're checking with M-Pesa. Please don't pay again yet." |
| Paid | "You're on Plus until 8 Jan 2027. Thank you." |
| Cancelled on phone | "You cancelled the payment. Nothing was taken." [Try again] |
| Wrong PIN | "The M-Pesa PIN was wrong. Nothing was taken." [Try again] |
| Not enough money | "Your M-Pesa balance was too low. Nothing was taken." [Try again] |
| Phone unreachable | "We couldn't reach your phone. Check it's on and has signal." [Try again] |
| Paused after 3 failures | "Payments are paused on your account for safety. Our team will contact you within one working day." |
| Unknown | As 6.1 |
| Reminder, 7 days | "Plus ends on 8 Jan. Renew for KSh 299 to keep it." [Renew] [Remind me later] |
| Reminder, 1 day | "Plus ends tomorrow." [Renew] |
| Grace | "Plus ended yesterday. You have it for 2 more days while you renew." |
| Lapsed | As section 7 |
| Settings | "Plus, monthly. Paid until 8 Jan 2027. Doesn't renew by itself." [Renew early] [Receipts] [Turn off reminders] [Ask for a refund] (only inside the refund window) |

No copy says "subscription will auto-renew", "free trial" or "cancel anytime": none of them is true here.

## 9. Refunds and disputes

- **Refund window [N4], default:** a full refund if asked within 7 days of a Plus payment, once per account per year. Outside that, no part refunds; Plus runs to `paid_until`.
- A refund is always the **whole** payment, which fits Daraja's reversal (it returns the whole amount; README open question 2). No part refunds means no need for a part-refund API.
- A refund ends Plus at once (`ended_by_refund`). If the refunded period was paid as an early renewal, `paid_until` steps back by that period instead.
- A reversal needs the M-Pesa transaction ID, which D9 keeps only as a hash. This reuses the decision on the transaction reference vault (README open question 1) [N8]. Without the vault, ops refunds by hand from the till and records it (`recordPaidByHand`).
- Only the payer (inside the window) or staff can ask for a refund. Tilly can explain the rule and open the refund screen; it cannot ask for one.
- A user who says "I paid but have no Plus" is shown the payment state; if it is `unknown`, it goes to ops with the payment's references, never to "pay again".
- Money taken twice for the same period cannot happen through D5 (one open prompt per period). If ops ever finds a second payment with no matching period, it is refunded in full, not turned into extra time.

## 10. Reconciliation (adds to D12)

Every night, besides D12's checks:

1. Every `active`, `renewal_due` or `grace` account has a `succeeded` Plus payment (or a `comp`) covering it. If not: ops, and the account is `held` (features stay on; nobody loses what they paid for by our mistake).
2. Every `succeeded` Plus payment has its period on an account. If not: ops; the period is added once confirmed.
3. Money on Plansy's till with no intent (needs the till statement; open minor 4 in the README): listed for ops by hand until a statement feed exists.

## 11. What is stored

| Data | Where | Kept |
| --- | --- | --- |
| Payment intent: amount, product, period, payee, state, provider references, keyed hash of receipt code | `payment_intents` (existing shape, purpose `plus_subscription`, target kind `subscription`) | 7 years [A] (DPIA 6) |
| Approval: sheet hash, time, user | `user_approvals` (existing) | 7 years [A] |
| Plan on the account: state, `paid_until`, source payment, comp reason | `plus_entitlements` (new) | While the account exists |
| Phone | Existing encrypted phone store, by reference | As today |
| Transaction ID for reversals | Vault, only if [N8] keeps it | 30 days [A] |

The DPIA (`docs/legal/dpia/06-payments.md`) gets one new row for Plus payments before go-live. No card data at any point: M-Pesa only.

## 12. Before any money is taken (Nilay and outside checks)

Nothing in this list is done by an agent. Each item needs Nilay or a professional.

1. Nilay's yes, written in `DECISIONS.md`, naming the products and prices.
2. A Plansy paybill or till in Jenga Labs' name (decision 2 says Jenga Labs owns the M-Pesa accounts) and Daraja production access for it. Nilay applies; agents never sign up.
3. The lawyer's view: selling Plansy's own subscription to its own till is not holding customer money, so no payment service provider licence should be needed [A]; terms of sale and the refund rule in plain words; consumer protection rules for distance sales.
4. The accountant's view: VAT on digital services and whether eTIMS invoices are needed for each payment [A].
5. The store rules (section 14) checked for the web and both apps.
6. A recorded sandbox run of every state in section 6 (needs Nilay's Daraja sandbox login), saved in `tests/`.
7. The DPIA row and the privacy notice updated.
8. The code change that lets `PaymentService` use the live provider, reviewed until clean, then `payments.plus.open` turned on for staff accounts first, then everyone.

## 13. Decisions for Nilay

Each has a safe default that holds until he answers.

| # | Decision | Options | Recommendation | Safe default until he answers |
| --- | --- | --- | --- | --- |
| N1 | Open payments for Plus | Not yet; open after section 12 | Not yet: finish B2 limits, then decide with real usage | Closed ("Payment is not open yet") |
| N2 | Where Plus is sold | (a) Web only by M-Pesa; (b) web plus App Store and Play billing in the apps; (c) apps only | (a) at first: stores take 15–30% and card-only billing suits few Kenyan users [A] | No price or buy button inside the native apps; they show the limits and the plan a user already has |
| N3 | How renewals work | (a) A tap and PIN each period; (b) M-Pesa standing order (Ratiba) the user sets up in M-Pesa [A: check Daraja offers it to us] | (a): it keeps D3 simple and needs no new partner work; revisit (b) after 3 months of payments | (a) |
| N4 | Refund window | 7 days full; 48 hours full; none | 7 days, once a year: it builds trust at KES 299 and costs little | 7 days |
| N5 | Grace after `paid_until` | 0, 3 or 7 days | 3 days | 3 days |
| N6 | Prices and limits | From pbb1's B2 decision row | pbb1's recommendation | Shown as "example" everywhere |
| N7 | Paybill or Buy Goods till | Paybill (carries an account reference per payment); till (simpler, no reference) | Paybill: the account reference matches a payment to its user on the statement | Paybill in the design |
| N8 | Keep transaction IDs for reversals | Vault 30 days; vault for the refund window only (7 days); no vault, refunds by hand | Vault for the refund window only | Refunds by hand |
| N9 | Plus Group and Plan pass | With Plus; later | Later: launch one product first | Plus only |
| N10 | Gifts (pay for someone else) | Yes; no | No for now: it adds a second person to every state | No |

## 14. Store rules (to check before N2) [A]

- **Apple:** digital subscriptions used inside an iOS app are normally sold with Apple's in-app purchase, and apps may not steer users to other ways to pay outside some markets. Kenya is not known to have an exception [A].
- **Google Play:** digital subscriptions in an Android app normally use Play Billing; other billing is allowed only in listed markets [A].
- So the default (N2) is: buying happens on the Plansy website; the apps show the plan the account already has, and its limits, with no price, buy button or link to buy. This is checked against the current rules of both stores before the apps ship with any Plus wording.

## 15. Reuse of `services/payments`, and the build after Nilay's yes

What already exists and is kept: the approval gate (D3), STK Push, callbacks, status checks and result codes (D5 to D8), the audit log, reconciliation (D12), the reversal call and the mock provider.

Build steps, in order, each tested and reviewed until clean (none starts before N1):

1. **Purpose and sheet.** Add `plus_subscription` to `Purpose`, allowed only to `tonightly_own_till` (like `venue_subscription`); add the Plus sheet variant; tests that a Plus intent to a venue till, and a deposit to Plansy's till, are both refused.
2. **`plus_entitlements` and `planOf`.** Migration, the state table in 6.2, and one function every Plus check reads. Tests at each edge: exactly `paid_until`, end of grace, early renewal stacking, refund stepping back.
3. **Turn on in the same transaction as `succeeded`.** A test that `unknown`, a wrong amount and a late contradicting result never turn Plus on.
4. **Reminders.** Jobs at 7 days and 1 day before `paid_until`; they open the sheet and never send a prompt (extend the "every public method" test in `no-payment-without-approval.test.ts` to the reminder job).
5. **Refunds and reconciliation.** The window rule, whole-payment reversal or by-hand record, and the checks in section 10.
6. **Screens.** Settings "Plansy Plus", the sheet and every state in section 8, light and dark, web first.
7. **Recorded sandbox run** of every state (needs Nilay's sandbox login), then section 12.

## 16. Known limits of this design

- Daraja behaviour, store rules, VAT and licensing points are marked [A]; none was checked against a live source in this pass.
- Prices and limits wait on pbb1's decision row; the B2 screens (task pdub) were not drawn yet when this was written, so section 4 names their entry points by role, not screen id.
- Plan 19 names Fable for this row (repo rule 4: payments are Fable work). This pass was written with Opus; a Fable review before any build is recommended.
