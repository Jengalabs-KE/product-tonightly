# 23. Paying for Plus by M-Pesa (design only)

Version 2, 9 Dec 2026 (version 1 the same day; version 2 fixes review round 1, `.review/pbb3-r1.md`). Plan 19, row B3: "Paying for Plus by M-Pesa: design only, no money taken until Nilay says yes (decision 40, payments rule)."

**Nothing here is live.** No till, no Daraja keys, no sandbox calls, no sign-ups. The upgrade button ends at "Payment is not open yet" until Nilay writes his yes in `DECISIONS.md` and the checks in section 13 are done.

Marks: **[S]** from a repo document or the code, **[A]** assumed (to confirm), **[N]** Nilay decides (section 14). Every price and limit is an **example** until Nilay answers the B2 decision row (task pbb1, `docs/business/08-business-model.md`, on its branch until merged). Prices used below, all [A]: Plus KES 299 a month or KES 2,500 a year; Plus Group KES 799 a month; Plan pass KES 99 once (`docs/business/06-tiers-and-pricing.md`). The B2 screens are in `design/prototype-v3-data/` (task pdub, on its branch until merged).

## 1. In one paragraph

A free user taps **Get Plus** on the Plansy website. Plansy shows one pay sheet: what they get, the price, the exact dates it covers, the masked M-Pesa number, and that it does not renew by itself. They tap **Pay KSh 299**. M-Pesa asks for their PIN on their phone. When M-Pesa confirms the exact amount, Plus turns on for exactly the dates on the sheet. Seven days before the end Plansy reminds them; renewing is another tap and another PIN. Nothing is ever taken without a fresh tap. If they do not renew, Plus ends after a short grace period and the account goes back to free, with nothing lost. Where the native apps may show or sell Plus depends on the store rules (section 12 and N2).

## 2. Rules this design keeps

| Rule | Where it comes from | How this design keeps it |
| --- | --- | --- |
| No money until Nilay says yes | Payments rule; decision 40 [S] | A server switch `payments.plus.open`, off by default and failing closed (section 9). While off, every entry point ends at "Payment is not open yet" (B2 screen `plus-not-open`). `PaymentService` already refuses any provider but `mock` and `daraja_sandbox` (review fix M10); going live needs a code change made only after Nilay's yes |
| D1: customer money never lands on Plansy's till | `services/payments` [S] | Plus is Plansy's own product, so its money goes to Plansy's own till. Today only `venue_subscription` may go there; a new purpose, `plus_subscription`, joins it. The typed check refuses deposits, bill shares and chip-ins to a `tonightly_own_till` payee. The second guard, the `tonightlyShortcodes` list that stops a deposit going to a "venue" till that is really ours, is empty by default; the Plus paybill goes into it **before** it gets credentials (section 13, build step 1), with a test |
| D2: the pay sheet shows everything before the tap | [S] | A Plus pay sheet (section 5). The tap approves a hash of exactly what was shown, including the till, the period's start and end, and the phone reference |
| D3: no prompt without the payer's own fresh tap | [S] | Unchanged. Every purchase and every renewal is a new tap on a new sheet. No automatic charges, no "pay later", no agent or timer can start one. Tilly can open the sheet; only the user's tap sends the PIN prompt. N3 option (b) would need Nilay to change D3 for Plus |
| D5: one open prompt per payer per target | [S] | The target comes from the account's state, not the clock (section 5.1), and only one Plus intent per user may be open at a time, across every product. A second sheet cannot start while one is `prompt_sent` or `unknown` |
| D6: status checks, then `unknown` | [S] | Unchanged, same copy |
| D7: plain failure reasons | [S] | Unchanged, Plus copy in section 8 |
| D8: idempotency, exact amount, final states never flip | [S] | Plus turns on only on `succeeded` with the exact amount, for the period stored on the intent. A late contradicting result never flips it and never turns Plus on; it goes to ops (section 6.3) |
| D9: store only what is needed | [S] | Same as deposits: amount, payee, state, provider references, a keyed hash of the receipt code. No balance. The phone by reference only (section 11) |
| D10: amount caps, pause after 3 failures | [S] | Plus prices sit far under the caps. The 3-failures pause applies to all payments together |
| D12: nightly reconciliation | [S] | Plus adds three checks (section 10) |
| A limit never blocks making, joining or deciding a plan | Plan 19, B2 [S] | Losing Plus never removes anyone from a plan or stops a plan going ahead (section 7) |

## 3. What can be bought

| Product | Lasts | Price (example) | Gives | When |
| --- | --- | --- | --- | --- |
| Plus, monthly | 30 days | KES 299 | Plus limits for one account | First, when payments open |
| Plus, yearly | 365 days | KES 2,500 | Same | With monthly |
| Plus Group, monthly | 30 days | KES 799 | Plus Group limits; perks for up to 10 members inside the buyer's plans | Later [N9]; same flow |
| Plan pass | One plan, until 24 hours after the plan's night | KES 99 | One Plan group for one plan | Later [N9]; same flow, its own target (the plan) |

One user buys for their own account only. Gifts and paying for a friend are out of scope [N10].

## 4. Where a user starts

Which of these may appear inside the native apps depends on N2 (section 12). Until N2 is decided, the safe default is: **the native apps show no price, no buy or renew button, no link and no call to action to buy Plus anywhere else.** They may show the plan the account already has and its limits.

| Entry point | Where it is drawn | Web | Native apps (safe default) |
| --- | --- | --- | --- |
| Upgrade screen (plan comparison) | B2 `plus-compare`, `plus-upgrade` | Yes | No buy button and no prices until N2 |
| Near or at a limit (Tilly's daily asks, group size) | B2 `tilly-limit`, `plan-people-limit` | Opens the upgrade screen, never straight to a PIN | States the limit only; no "Get Plus" |
| Settings, "Plansy plan" | B2 `me-plus`, section 8 | Status, renew, receipts, refund | Status and limits only |
| Renewal reminder, 7 days and 1 day before the end | Section 8 | In-app card and notice on the web; [Renew] | A plain notice of the end date, no [Renew] |
| Tilly, asked "how do I get Plus?" | Section 8 | Answers and shows a button to the upgrade screen | Answers with what Plus is; no button or link |

While `payments.plus.open` is off, each web entry point ends at "Payment is not open yet" with **Tell me when it opens** (a saved wish on the account, no contact data beyond it).

## 5. The pay sheet

One screen, every line visible before the button:

```
Plansy Plus, monthly
KSh 299 for 30 days: 9 Dec 2026 to 8 Jan 2027
Does not renew by itself. We'll remind you 7 days before.

Paid to:        Jenga Labs (Plansy), paybill 000000   <- example number
M-Pesa number:  +254 7•• ••• 001   [Change]
Refunds:        Full refund if you ask within 7 days of paying.   <- [N4]
Fee:            None

[ Pay KSh 299 ]
We'll send an M-Pesa PIN prompt to the phone ending 001.
```

- The amount, product, the period's start and end, payee name and till, the phone reference (not only the masked number), refund line and fee are all in the approval hash. Changing any of them voids the tap.
- The period is fixed **on the sheet**: it starts at the current `paid_until` if the account is `active`, `renewal_due` or `grace`, else at the moment the sheet is made. It is stored on the intent and granted exactly (section 6.2); it is never worked out again when the payment succeeds.
- Changing the number opens a field; the new number is checked for shape (`2547…` or `2541…`) and stored only as a reference in the existing encrypted phone store (section 11).
- The sheet uses the account's language setting; amounts in whole shillings.

### 5.1 The target, and one payment at a time

- **Target:** `subscription:<user>:after:<current paid_until, or "none">`, the same for every Plus product (monthly, yearly, Plus Group). Every sheet opened from the same account state shares it, so D5's checks ("one open prompt", "don't pay again while unknown", "already paid") all apply across sheets, tabs and devices.
- **One Plus intent per user.** While any Plus intent of the user is `prompt_sent` or `unknown`, no other Plus sheet can be prepared; Get Plus shows the open payment's state instead.
- When a payment succeeds, `paid_until` moves, so the next sheet has a new target: that is a renewal, not a second payment for the same time.
- A sheet made from an old state (the account changed after it was shown) no longer matches the account's current target and is refused at the tap: "This changed. Here is the new sheet."
- The Plan pass has its own target, `planpass:<plan>`, since it buys a plan, not time.

### 5.2 Types that need a Plus variant

Today `services/payments` is booking-shaped beyond `PaySheet` [S]: `PrepareInput` and `PaymentIntent` require `booking` (and `prepare` refuses a party size of zero) and a `refundRule` that `validateVenueRule` checks against booking-time bands; `purposeText` and the STK description know only the old purposes. Build step 1 adds a Plus variant to each: `PaySheet`, `PrepareInput`, `PaymentIntent` (product, period start and end instead of `booking`; the Plus refund rule instead of a venue rule), `purposeText` and the STK description ("Plansy Plus"), and skips `validateVenueRule` for Plus.

## 6. States

### 6.1 The payment (reuses `IntentState` in `services/payments`)

| State | What the user sees | What the system does |
| --- | --- | --- |
| `created` | The pay sheet | Intent saved with the sheet hash, target and period; no prompt yet |
| `cancelled` | Back where they were; nothing taken | The user closed the sheet before tapping (`cancelBeforePrompt`) |
| `timed_out` | If they come back, a new sheet | The approval itself expires 10 minutes after the sheet is shown; the intent is set `timed_out` at the nightly run (`expireUntapped`) |
| `prompt_sent` | "We sent an M-Pesa prompt to the phone ending 001. Enter your PIN there." (first 90 seconds) | Approval spent and intent claimed in one step; STK Push sent; status checks at 30, 60, 120 seconds, then every 5 minutes for 30 minutes |
| `prompt_sent`, after 90 seconds | "We're checking with M-Pesa. Please don't pay again yet." | Checks continue; no other Plus sheet can start |
| `succeeded` | "You're on Plus until 8 Jan 2027." Receipt in Settings | Only with the exact amount. Grants exactly the stored period (6.2) in the same transaction. Receipt message in the app; M-Pesa sends its own SMS |
| `failed` (cancelled on the phone, wrong PIN, not enough money, phone unreachable, timed out on M-Pesa) | The plain reason and **Try again** (a new sheet and tap) | Counts towards 3 failures in a Nairobi day |
| `unknown` | "We couldn't confirm your payment yet. Don't pay again: if money left your M-Pesa, we'll sort it out within one working day." | Ops matches it against the till statement with `settleUnknownByOps`. Plus stays as it was (not turned on). If settled as paid, the stored period is granted and the user told |
| `refund_requested` | "Refund asked for. It goes back to your M-Pesa within 3 working days." | Plus for that period ends at once (6.2). The refund path in section 9 |
| `refunded` | "Refunded KSh 299 to your M-Pesa on 3 Jan." | Receipt updated |
| refund failed (a refund row in `failed` or stuck past 72 hours) | "Your refund is taking longer than it should. Our team has it and will contact you." | Ops, as for deposits (D12's 24-hour and 72-hour checks) |

### 6.2 The Plus plan on the account (new: `plus_entitlements`)

| State | Plus features? | How it starts | How it ends | What the user sees |
| --- | --- | --- | --- | --- |
| `free` | No | Every account starts here | A paid period begins, or staff give a comp | Free limits |
| `active` | Yes | A `succeeded` Plus payment: `paid_until` = the period end stored on the intent | `paid_until` passes, or a refund | "Plus until 8 Jan 2027" |
| `renewal_due` | Yes | 7 days before `paid_until` (a view of `active`, for reminders) | Renewed, or `paid_until` passes | Reminder (section 8) |
| `grace` | Yes | `paid_until` passes with no renewal | A renewal (the new period starts at the old `paid_until`, so grace days are not free time), or 3 days pass [N5]. **Grace never ends while a Plus intent of the account is `prompt_sent` or `unknown`** and never runs while the switch is off (section 15, `plus_extensions`)** | Grace copy (section 8) |
| `lapsed` | No | Grace ends | A new purchase | Lapse card (section 7) |
| `ended_by_refund` | No | A refund on the latest paid period | A new purchase | "Plus ended on 3 Jan because you were refunded. You're on Free." |
| `comp` | Yes | Staff give Plus free with a reason and an end date (beta testers, an apology after an outage); audited | Its end date | "Plus until 8 Jan 2027, from the Plansy team" |
| `held` | As before it was held; never turned on by `held` | Ops is looking at a payment on this account (section 6.3) | Ops decides, within 7 days [A]. `held` does not stop grace running out: an account that was only in `grace` still goes to `lapsed` when grace ends (unless an open payment or a recorded extension holds it open) | Nothing changes for the user until ops decides; then the copy of the state it lands in |

Rules:
- **Only a `succeeded` payment with the exact amount, or staff, turns Plus on.** `unknown` never does; a late result never does; neither does the user's word, Tilly or the app.
- **The period granted is the period approved.** It is read from the intent, never worked out again at success. Early renewal stacks because the sheet's period already starts at the old `paid_until`.
- **One source of truth.** Every Plus check in the app and API reads one function, `planOf(user, at)`, which returns `free`, `plus` or `plus_group` from this table. B2's plan flag (task pb2b) is this function's answer.
- `paid_until` is stored in UTC; every date shown is Nairobi time, day first ("8 Jan 2027").
- A user who turns off reminders keeps Plus until `paid_until`. There is nothing to cancel because nothing renews by itself.

### 6.3 `held`: when ops looks at a payment

`held` never turns Plus on and never turns it off. It freezes the account's Plus result for the payment in doubt, so nobody gains or loses Plus because of that payment while a person checks. It does **not** stop the grace clock: an account that was only in `grace` (no open payment, no recorded extension) still lapses when grace ends, `held` or not, and `held` never keeps Plus on past that. Grace held open by an open payment, or by a recorded extension (the switch section), stays open as those rules say.

| Way in | What ops decides | Way out |
| --- | --- | --- |
| A late result says "paid" for a payment we show as `failed` or `cancelled` (`paid_after_final`) | Was money taken? Check the till statement | Money taken: refund it in full (section 9; the user is told and can buy again). Not taken: clear the flag |
| A late result says "failed" for a payment we show as `succeeded` | Did the money arrive? | Arrived: clear the flag. Not arrived: end the period (`ended_by_refund`-like, copy: "We couldn't confirm your payment for Plus, so it's off. Nothing more will be taken.") |
| Reconciliation check 1 finds Plus on with nothing that covers it: no payment, grace, comp or recorded extension (section 10) | Is there a payment or comp we missed? | Found: link it and clear. Not found after 7 days [A]: back to `free` (an account that is only in grace is never here: it passes check 1) with "There was a mix-up with your Plus. It's off now; nothing was taken." |
| A dispute opened by the user | Was the user charged wrongly? | As above |

## 7. When Plus ends

Going from Plus back to free never takes anything away that a plan needs:

- Plans already made keep all their members. On a free plan the first 12 people (example) vote; anyone after that can still be invited, join, see the plan and say Going or Can't, and the plan decides as normal (B2 `plan-people-limit`).
- Tilly's daily asks go back to the free number from the next Nairobi day.
- Saved places, Takes, history and group memory are kept. Plus-only views show again when Plus is back.
- The user sees one card: "Plus ended on 8 Jan. You're on Free. Nothing you made is lost." with **Get Plus again** (web).

## 8. Copy for each moment (plain, short; Swahili in the same file once written)

| Moment | Text |
| --- | --- |
| Payments closed | "Payment is not open yet. We'll tell you when Plus is ready." [Tell me when it opens] |
| Sheet | As section 5 |
| Sheet out of date | "This changed. Here is the new sheet." |
| Another payment open | "You have a Plus payment in progress. Please wait for it to finish." |
| Waiting | "We sent an M-Pesa prompt to the phone ending 001. Enter your PIN there." |
| Slow | "We're checking with M-Pesa. Please don't pay again yet." |
| Paid | "You're on Plus until 8 Jan 2027. Thank you." |
| Cancelled on phone | "You cancelled the payment. Nothing was taken." [Try again] |
| Wrong PIN | "The M-Pesa PIN was wrong. Nothing was taken." [Try again] |
| Not enough money | "Your M-Pesa balance was too low. Nothing was taken." [Try again] |
| Phone unreachable | "We couldn't reach your phone. Check it's on and has signal." [Try again] |
| Paused after 3 failures | "Payments are paused on your account for safety. Our team will contact you within one working day." |
| Unknown | As 6.1 |
| Reminder, 7 days (web) | "Plus ends on 8 Jan. Renew for KSh 299 to keep it." [Renew] [Remind me later] |
| Reminder, 1 day (web) | "Plus ends tomorrow." [Renew] |
| Reminder (native apps, safe default) | "Your Plus ends on 8 Jan." (no button, no link) |
| Grace | "Your paid time ended on 8 Jan. Plus stays on until 11 Jan so you can renew." |
| Renewals paused (switch off after go-live) | "Renewing is paused for now. Your Plus stays on; we'll tell you when you can renew." |
| Lapsed | As section 7 |
| Ended by refund | As 6.2 |
| Comp | "Plus until 8 Jan 2027, from the Plansy team." |
| Refund failed | As 6.1 |
| Settings (web) | "Plus, monthly. Paid until 8 Jan 2027. Doesn't renew by itself." [Renew early] [Receipts] [Turn off reminders] [Ask for a refund] (only inside the refund window) |

No copy says "subscription will auto-renew", "free trial" or "cancel anytime": none of them is true here.

## 9. Refunds and disputes

- **Refund window [N4], default:** a full refund if asked within 7 days of a Plus payment, once per account per year. Outside that, no part refunds; Plus runs to `paid_until`. "Refund after use" is allowed inside the window: Plus is light to serve, and the once-a-year limit stops abuse [A].
- A refund is always the **whole** payment and ends that period at once (`ended_by_refund`; if it was an early renewal, `paid_until` steps back by that period instead).
- **This does not fit the existing `RefundService`** [S]: its situations, reasons and bands are booking-based, refunds start only from the organiser's tap or automatically, and `whoMustAct` is `partner | venue`. Plus needs its own small refund path: a `plus_window` situation raised by the payer's tap inside the window or by staff, `whoMustAct: plansy`, no bands.
- **How the money goes back.** With the safe default for N8 (no transaction-ID vault), refunds are **by hand**: ops reverses the payment from the Plansy till's M-Pesa business portal and records it (`recordPaidByHand`). If Nilay keeps a vault for the refund window, the Daraja reversal call can do it (it returns the whole amount, which fits). Sending money back is itself a money action: only staff can do it, and it is audited.
- Only the payer (inside the window) or staff can ask for a refund. Tilly can explain the rule and open the refund screen; it cannot ask for one.
- A user who says "I paid but have no Plus" is shown the payment state; if it is `unknown`, it goes to ops with the payment's references, never to "pay again".
- Two payments for the same time cannot happen through D5 and section 5.1. If ops ever finds a second payment with no matching period, it is refunded in full, not turned into extra time.

## 10. Reconciliation (adds to D12)

Every night, besides D12's checks:

1. Every account where `planOf` says Plus is covered by at least one of:
   - a `succeeded` Plus payment (not refunded) whose granted period, plus grace (N5), covers now. A refunded period covers nothing;
   - grace held open by a `prompt_sent` or `unknown` Plus intent of the same account;
   - a `comp` covering now;
   - a recorded switch-off extension (a `plus_extensions` row, section 15) whose dates cover now.

   An account in `grace`, or one extended because the switch is off, therefore passes. If Plus is on with none of these: `held` (section 6.3) and ops. `held` does not turn Plus on or keep it on past grace.
2. Every `succeeded` Plus payment has its period on an account. If not: ops; the period is added once confirmed.
3. Money on Plansy's till with no intent (needs the till statement; README open minor 4): listed for ops by hand until a statement feed exists.

## 11. What is stored

| Data | Where | Kept |
| --- | --- | --- |
| Payment intent: amount, product, period start and end, target, payee, state, provider references, keyed hash of receipt code | `payment_intents` (existing shape, purpose `plus_subscription`, target kind `subscription`) | 7 years [A] (DPIA 6) |
| Approval: sheet hash (with the phone reference), time, user | `user_approvals` (existing) | 7 years [A] |
| Plan on the account: state, `paid_until`, source payment, comp reason, held reason | `plus_entitlements` (new) | While the account exists |
| Switch-off extension: account, days added, start and end date, the reason `switch_off`, time written. Written by the nightly job (never by hand or by the app) in the same transaction that moves `paid_until`; audited | `plus_extensions` (new, append-only) | While the account exists |
| The account's own phone | Existing encrypted phone store, by reference | As today |
| Another number typed on the sheet (it may be a non-user's) | Encrypted phone store, by reference, tied to that one payment | Deleted 30 days after the payment is final [A], unless the user saves it as their own |
| Transaction ID for reversals | Vault, only if N8 keeps it | The refund window, 7 days (matches N8's recommendation) |

The DPIA (`docs/legal/dpia/06-payments.md`) gets new rows before go-live: Plus payments to Plansy's own till, `plus_entitlements`, and the other-number case (whose number, why, how long). No card data at any point: M-Pesa only.

## 12. Store rules (decides N2)

What the review found, read 8 Dec 2026 from extracts [A: confirm against the live pages before N2]:

- **Apple.** Guideline 3.1.1: features or subscriptions unlocked inside an iOS app must use in-app purchase. 3.1.1(a): no buttons, links or other calls to action that lead to another way to pay, in every storefront except the US. 3.1.3(b), Multiplatform Services: an app may unlock what was bought on the web *if those items are also offered as in-app purchases in the app*. 3.1.3(a), reader apps, covers magazines, books, music and video, not Plansy.
- **Google Play.** The Payments policy requires Play Billing for digital subscriptions bought in the app and forbids leading users to another way to pay. A consumption-only app (it uses what was bought elsewhere and sells nothing) is allowed. Kenya is not on the user-choice or alternative-billing country lists.

So the options for N2 are:

| Option | Web | Android | iOS | Cost and price effect |
| --- | --- | --- | --- | --- |
| (a) Web by M-Pesa, Android consumption-only, iOS in-app purchase as well | Sells by M-Pesa | Unlocks web Plus; sells nothing; no link or button to buy | Unlocks web Plus and also sells it by in-app purchase (3.1.3(b)) | Apple takes 15% [A] on iOS sales; iOS price set to match or a little higher; card or Apple balance only on iOS |
| (b) Web only | Sells by M-Pesa | Consumption-only | Does **not** unlock Plus (no in-app purchase) | No store fee; iOS users get free limits even if they paid on the web, unless they use the web app |
| (c) In-app billing in both apps, plus the web | Sells by M-Pesa | Play Billing | In-app purchase | 15% [A] on both stores; most Kenyan users pay by M-Pesa, which store billing reaches only through carrier billing where offered [A] |

Every entry point in section 4 is marked web or app. Under every option the native apps never show a link or button that leads to the web purchase.

## 13. Before any money is taken (Nilay and outside checks)

Nothing in this list is done by an agent. Each item needs Nilay or a professional.

1. Nilay's yes, written in `DECISIONS.md`, naming the products and prices, and N2.
2. A Plansy paybill or till in Jenga Labs' name (decision 2 says Jenga Labs owns the M-Pesa accounts) and Daraja production access for it. Nilay applies; agents never sign up. Its shortcode goes into `tonightlyShortcodes` before the credentials are added.
3. The lawyer's view: selling Plansy's own subscription to its own till is not holding customer money, so no payment service provider licence should be needed [A]; terms of sale and the refund rule in plain words; consumer protection rules for distance sales.
4. The accountant's view: VAT on digital services and whether eTIMS invoices are needed for each payment [A].
5. The store rules in section 12 confirmed against the live pages.
6. A recorded sandbox run of every state in section 6 and every edge in section 16 (needs Nilay's Daraja sandbox login), saved in `tests/`.
7. The DPIA rows and the privacy notice updated.
8. A Fable review of this document passed (rule 4: payments are Fable work).
9. The code change that lets `PaymentService` use the live provider, reviewed until clean, then `payments.plus.open` turned on for staff accounts first, then everyone.

## 14. Decisions for Nilay

Each has a safe default that holds until he answers.

| # | Decision | Options | Recommendation | Safe default until he answers |
| --- | --- | --- | --- | --- |
| N1 | Open payments for Plus | Not yet; open after section 13 | Not yet: finish B2 limits, then decide with real usage | Closed ("Payment is not open yet") |
| N2 | Where Plus is sold | (a), (b) or (c) in section 12 | (a): M-Pesa on the web for most users, Android stays fee-free, iOS stays within 3.1.3(b) | No price, buy button, link or call to action in either native app |
| N3 | How renewals work | (a) A tap and PIN each period; (b) an M-Pesa standing order (Ratiba) the user sets up in M-Pesa [A: check Daraja offers it to us]. (b) takes money with no fresh tap, so it needs Nilay to change D3 for Plus, with a reminder before each charge in place of the tap | (a): it keeps D3; revisit (b) only after 3 months of payments | (a) |
| N4 | Refund window | 7 days full; 48 hours full; none | 7 days, once a year | 7 days |
| N5 | Grace after `paid_until` | 0, 3 or 7 days | 3 days | 3 days |
| N6 | Prices and limits | From pbb1's B2 decision row | pbb1's recommendation | Shown as "example" everywhere |
| N7 | Paybill or Buy Goods till | Paybill (carries an account reference per payment); till (simpler, no reference) | Paybill: the account reference matches a payment to its user on the statement | Paybill in the design |
| N8 | Keep transaction IDs for reversals | Vault for the refund window (7 days); no vault, refunds by hand | Vault for the refund window only | No vault: refunds by hand |
| N9 | Plus Group and Plan pass | With Plus; later | Later: launch one product first | Plus only |
| N10 | Gifts (pay for someone else) | Yes; no | No for now: it adds a second person to every state | No |

## 15. Reuse of `services/payments`, and the build after Nilay's yes

What already exists and is kept: the approval gate (D3), STK Push, callbacks, status checks and result codes (D5 to D8), the audit log, reconciliation (D12), `settleUnknownByOps`, `recordPaidByHand`, the reversal call and the mock provider.

**Gate: a Fable review of this document passes before build step 1.** Then, in order, each tested and reviewed until clean (none starts before N1):

1. **Purpose, sheet and types.** `plus_subscription` allowed only to `tonightly_own_till`; the Plus variants in section 5.2; the Plus paybill in `tonightlyShortcodes`. Tests: a Plus intent to a venue till is refused; a deposit to Plansy's till, typed or by shortcode, is refused.
2. **Target, one-at-a-time and the period on the intent.** Section 5.1. Tests: two sheets from one state share a target; a second sheet is refused while one is `prompt_sent` or `unknown`; an out-of-date sheet is refused at the tap; the granted period equals the approved one.
3. **`plus_entitlements` and `planOf`.** The tables in 6.2 and 6.3. Tests at each edge: exactly `paid_until`, end of grace, early renewal stacking, refund stepping back, `held` never turning Plus on; and reconciliation check 1: one day into grace passes; grace held open by an open `prompt_sent` or `unknown` payment passes; switch off for more than 7 days passes through its `plus_extensions` rows; a refunded period covers nothing; Plus on past grace with no payment, open payment, comp or extension fails to `held`; an account only in grace that is `held` still lapses when grace ends.
4. **Turn on in the same transaction as `succeeded`.** Tests: `unknown`, a wrong amount, a forged callback and a late contradicting result never turn Plus on.
5. **The switch.** "The switch" below (fails closed). Tests: missing or unreadable means closed; `prepare` and `startPayment` both refuse while closed; in production a sandbox result never grants Plus.
6. **Reminders.** Jobs at 7 days and 1 day before `paid_until`; they open the sheet and never send a prompt (extend the "every public method" test in `no-payment-without-approval.test.ts` to the reminder job).
7. **Refunds and reconciliation.** Section 9's own path and section 10's checks.
8. **Screens.** Settings, the sheet and every state in section 8, light and dark, web first; native apps per N2.
9. **Recorded sandbox run** of every state and edge, then section 13.

### The switch, `payments.plus.open`

- Read on the server, in `prepare` and in `startPayment`, not only in the app. Missing, unreadable or any value but `true` means closed.
- In production, a result from the sandbox provider never grants Plus.
- Turned off after go-live: no new sheets; payments already `prompt_sent` finish normally; accounts on Plus do not lapse while it is off (grace is paused and `paid_until` is extended day for day [A]). Each night the switch is closed, the nightly job adds one day to `paid_until` of every account on Plus and writes one `plus_extensions` row for it (account, the day, the new `paid_until`, reason `switch_off`), in one transaction. Check 1 counts these rows as cover, so an account extended for more than 7 days is not flagged or dropped. When the switch opens again no more rows are written and grace runs as normal; reminders say "Renewing is paused for now".

## 16. Money-path edges

| Edge | State it lands in | What the user sees | Outcome |
| --- | --- | --- | --- |
| Double tap on Pay | One `prompt_sent`; the second tap finds the approval spent | One "We sent an M-Pesa prompt…" | One prompt, one charge |
| Two sheets (two tabs, web and phone) | Same target (5.1); the second is refused while the first is open | "You have a Plus payment in progress." | One charge |
| No tap within 10 minutes | Approval expired; `timed_out` at the nightly run | A new sheet if they come back | Nothing taken |
| `unknown` | `unknown`; account unchanged; grace held open | "Don't pay again…" | Ops settles: granted the stored period, or nothing |
| Late result after final | Final state unchanged; `held` | Nothing changes | Section 6.3 |
| Repeated callback | Ignored (D8) | Nothing new | Nothing changes |
| Forged or wrong-amount result | Refused at the callback check, or `unknown` with ops (fix M2) | "We couldn't confirm…" | Plus not turned on |
| Paid but Plus not on | Reconciliation check 2 | "You're on Plus" once fixed; support reply meanwhile | Period added once confirmed |
| Plus on but not covered (no payment, grace, open payment, comp or extension) | Reconciliation check 1, `held` | Nothing until ops decides | Section 6.3; `held` never turns Plus on |
| One day into grace | `grace`; passes check 1 (payment period plus grace covers now) | Grace copy | Not flagged |
| Switch off for more than 7 days | `plus_extensions` rows cover each day; passes check 1 | Plus stays on; "Renewing is paused for now" | Not flagged, not dropped to free |
| Early renewal | New period starts at the old `paid_until` | "You're on Plus until 8 Feb 2027." | Days stack; none lost |
| Lapse during a payment | Grace held open while `prompt_sent` or `unknown` | Plus stays on | Paid: the approved period granted; failed: lapses then |
| Refund after use, inside the window | `refund_requested`, then `refunded`; `ended_by_refund` | Refund copy (6.1, 6.2) | Whole amount back, once a year |
| A charge without a tap | Cannot happen: only `startPayment` sends a prompt, and only with a fresh approval (proved by `no-payment-without-approval.test.ts`) | — | — |
| The switch fails (missing or unreadable) | Closed | "Payment is not open yet" | No sheets, no prompts |
| Till mix-up (a deposit to Plansy's till, or Plus to a venue till) | Refused at prepare | An error to the caller, never a sheet | No prompt |

## 17. Known limits of this design

- Daraja behaviour, VAT and licensing points are marked [A]. The store facts in section 12 come from the review's reading on 8 Dec 2026 and must be checked against the live pages.
- Prices and limits wait on pbb1's decision row.
- Plan 19 names Fable for this row (repo rule 4). Versions 1 and 2 were written with Opus; the Fable review in section 13 item 8 gates the build.
