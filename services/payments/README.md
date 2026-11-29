# @tonightly/payments

## Summary

This package holds Tonightly's money rules as code, proven by tests, before any live money moves. It covers:

- **Square up**: splitting a bill evenly, by fixed amounts, or by item, with a tip, in whole shillings.
- **The payment-provider interface**, a **Daraja sandbox adapter** and a **mock provider**.
- **Payment intents**: every deposit rule D1–D12 in `plan/03-ai-and-agents.md`, section 9.3.
- **Refunds**: the table and the states in section 9.4.
- **Nightly reconciliation** (D12).

**We never hold customer money.** A customer payment can only go to a venue's or host's own till, through a licensed partner or the venue's own Daraja set-up. There is no "pay a person" call anywhere in the interface.

**No payment starts without the payer's tap.** Only `PaymentService.startPayment` can send a PIN prompt, and only with an approval created by the payer's own tap on that exact pay sheet: unused, under 10 minutes old, details unchanged. A test proves this three ways (see "Proof" below).

It stands alone: own `package.json`, `tsconfig.json` and vitest. No network, no database, no credentials.

```bash
npm install
```

```bash
npm test
```

```bash
npm run typecheck
```

- `npm test`: **155 tests pass** in 5 files, including property tests for the split maths and for the approval gate.
- `npm run typecheck` and `npm run build`: clean.

## Status

**Done (brief B23, every scope item)**

| Brief item | Where | Tests |
| --- | --- | --- |
| Square up maths: even, custom, by item, tip, whole shillings | `src/squareup.ts`, `src/money.ts`, MVP share states in `src/shares.ts` | `test/squareup.test.ts` (28) |
| Payment-provider interface | `src/provider.ts` | used by every test |
| Daraja sandbox adapter: STK Push, callback, status query, reversal | `src/daraja/adapter.ts`, `src/daraja/result-codes.ts` | `test/daraja.test.ts` (25), against `fixtures/daraja/` |
| `payment_intents` logic for D1–D12 | `src/intents.ts`, `src/rules.ts`, `src/split-deposit.ts` | `test/rules-d1-d12.test.ts`: one `describe` per rule, plus review fixes |
| Refund states and the 9.4 table | `src/refund-policy.ts`, `src/refunds.ts` | `test/refunds.test.ts`: one `describe` per table row, then states and deadlines |
| Nightly reconciliation | `src/reconcile.ts` | D12 block and refund deadline block |
| Mock provider for local use | `src/mock-provider.ts` | the service tests run on it |
| No payment without an approval | `src/approvals.ts`, gate in `startPayment` | `test/no-payment-without-approval.test.ts` (9) |

**Not done, and why**

- **A recorded sandbox run.** That needs the founder's Daraja portal login (the brief's "Needs"). I did not sign up for anything. The fixtures in `fixtures/daraja/` are hand-written in the shapes the public Daraja documentation shows, with made-up values; `fixtures/daraja/README.md` says how to swap in real recordings. Until then the adapter is proven against the documented shapes, not against Safaricom's live sandbox.
- **Fable review.** Due before merge (brief: "Fable review clean").
- **The real tables.** The store here is in memory but enforces the data model's unique rules (idempotency key, checkout request ID, one `prompt_sent` per payer and target). B08 owns the schema; see "For B08" below.

### Proof: no code path can start a payment without the user's approval

`test/no-payment-without-approval.test.ts` checks three independent things:

1. **Source.** Exactly one `.startPrompt(` call exists in `src/`. It is in `startPayment`, after the actor check, after `approvals.consume(...)` and after `if (!consumed.ok) return`. No payment code calls `recordTap` (creating an approval); the service only sees the consume-only `ApprovalGate` type. The provider is a private field.
2. **Every public method.** The test lists every method on `PaymentService` and `RefundService`, so a new one fails the test until someone adds it. Each is called by an agent, a timer, staff and the system, with junk and real-looking arguments, while a real unused tap exists. No prompt goes out, and the tap is still unspent.
3. **Random sequences.** fast-check runs 300 random sequences of every operation (prepare, taps by the right and wrong people, doctored sheets, starts by any actor with any approval, callbacks, status checks, time passing, reconciliation, cancels, refunds, lifting pauses). With no taps, no prompt is ever sent. With taps, every prompt maps to one tap by that intent's payer, on that intent, with the amount and payee shown, used once, within 10 minutes. The test also checks the sequences really reach the provider, so the check is not empty.

### How the rules map to code

| Rule | What the code does |
| --- | --- |
| D1 | Payee types are only a partner sub-merchant, a venue's own till, or Tonightly's own till. Customer money (deposit, bill share, chip-in) to Tonightly's till, or to a "venue" till that is one of our shortcodes, is refused. The Daraja adapter also refuses any PartyB its credentials do not own. |
| D2 | `buildSheet` makes the pay sheet: "Pay KSh 3,000", payee's registered name, venue, date, time, party size, the refund rule in plain words, any fee, the masked phone. The tap approves a hash of exactly this. |
| D3 | `ApprovalStore.recordTap` accepts only a user actor. `startPayment` needs the payer acting, and consumes the approval (10 minutes, single use, same user, same intent, same details hash recomputed from the intent). Rule checks run before the approval is spent, so a refusal leaves the tap unused. Every start and refusal goes into a hash-chained audit log. |
| D4 | Deposits: payer must be the organiser while `splitDeposits` is off. `evaluateSplitDeposit` decides top-up within 15 minutes or refund every share. |
| D5 | One open prompt per payer per target (also enforced by the store). At most 3 prompts per payer per target in 15 minutes. A retry is a new intent and needs a new tap. |
| D6 | Status checks at 30, 60, 120 seconds, then every 5 minutes for 30 minutes. After the last: `unknown`. For 90 seconds the app says "Check your phone"; after that, and while unknown, "We're checking with M-Pesa. Please don't pay again yet." No new prompt for that target while unknown. |
| D7 | Daraja codes map to plain reasons (`result-codes.ts`): cancelled, wrong PIN, not enough money, phone unreachable, timed out. `failed` with the reason and "Try again". Success sends a receipt message and tells the venue. |
| D8 | The intent ID is the idempotency key; the account reference is derived from it. Callbacks match by checkout request ID (and merchant request ID), are ignored once final, and must come from an allowed source on the secret path. Amounts are whole shillings. A paid amount that differs from the intent is never shown as paid. |
| D9 | Stored: amount, payee, state, provider references, a keyed hash of the receipt code. The adapter drops phone and balance from the callback. A test searches everything stored for the receipt code, the phone and "balance". The phone is looked up per call from a reference. |
| D10 | KSh 20,000 per payment, KSh 5,000 for accounts under 7 days. Three failed payments in one Nairobi day pause the payer and leave a support note; only staff lift it. |
| D11 | 3% fee recorded against the venue, never added to the payer's amount. A partner's payer fee, if any, is shown on the sheet. |
| D12 | Nightly: every open intent is queried; still pending goes to `unknown` and ops; successes with no receipt and intents with no provider reference go to ops; refunds past 24 hours and past 72 hours go to ops; untapped intents expire; old transaction references are purged. `isDepositPaid` is true only on a succeeded intent. |

### Assumptions (my reading; please confirm)

1. **Whole shillings in Square up.** A bill with cents is rounded **up** to the next shilling, so the venue is never short. Leftover shillings go to the people with the largest part of a shilling, ties to the earliest in the list (put the organiser first). Someone who had nothing never pays a rounding shilling.
2. **Tip.** A percentage tip is on the bill before any deposit credit, rounded up. In `custom` and `by_item` it is shared in proportion to each share unless set to even.
3. **Deposit on the bill.** When the group shows up, the deposit is a credit to whoever paid it; their `due` can go negative, meaning the others' payments cover it.
4. **Custom split.** Fixed amounts for some people; the rest is shared evenly by the others. If everyone has a fixed amount they must add up to the bill.
5. **"Every 5 minutes for 30 minutes"** is read as 30 minutes after the 120-second check (last check at 32 minutes).
6. **A Daraja timeout (1019) is `failed`** with reason "timed out", as D7 lists it. The `timed_out` state is used for a prepared payment nobody tapped within 10 minutes.
7. **"Three failed payments in a day"** counts every failed result, including the payer cancelling, within one Nairobi calendar day.
8. **The account reference.** Daraja's AccountReference holds 12 characters, so it is `TN` plus 10 characters of a hash of the intent ID, kept unique in the store. The intent ID itself is the idempotency key.
9. **"Within these bounds"** for a venue's refund rule means a venue may be more generous than the default at every time, never stricter; a refund never shrinks when the guest cancels earlier. Venue-fault refunds are always 100% and the venue's rule has no say.
10. **Refund rounding.** 50% of an odd amount rounds up, in the payer's favour.
11. **Group shrinks with a flat deposit.** A flat deposit has no per-head part, so nothing comes back. A per-head deposit returns per-head × people who dropped, by the same time bands.
12. **Several refunds on one payment** (smaller group, then a cancellation) each apply to what is left, and can never add up to more than was paid.
13. **"Not seated within 30 minutes"** means seated more than 30 minutes after the booked time, or never.
14. **Automatic refunds** (venue at fault, shortfall, event cancelled) may be raised by the system, an agent (the booking agent reading a venue's decline), a timer or staff. This sends money back to the payer only; it never starts a payment.
15. **Refund reasons.** The data model's list lacks three the table needs; this package adds `venue_could_not_seat`, `group_shrank` and `event_cancelled`.
16. **Daraja result codes and reversal fields** (`RecieverIdentifierType: "11"`) follow the public documentation as I know it. D7 says to re-check them against the current documentation; that waits for the sandbox login.
17. **Callback source addresses** are config with no default; the adapter refuses to start without them. Safaricom's list must come from the current documentation.

### Open questions for the founder and the Fable review

1. **D9 versus reversals.** A Daraja reversal needs the M-Pesa transaction ID, which is the receipt code D9 says we keep only as a hash. I added a narrow exception: `TransactionRefVault` holds the code encrypted (AES-256-GCM), apart from the intents table, never logged, and deletes it after 30 days [A]. Options: keep this, shorten it to the refund window (booking time + 72 hours), or drop it and let the partner refund by its own reference (the likely V1 path, since the partner settles). Without the vault, a refund falls back to "the venue or partner pays it from their side" and ops records it.
2. **Part refunds.** Daraja's reversal returns the whole payment. A 50% refund or a smaller-group refund cannot go that way in the sandbox; it stays `requested` with "venue must act", and ops records it when paid (`recordPaidByHand`). The partner chosen for V1 needs a part-refund API.
3. **Success from a status query has no receipt code.** The intent is `succeeded` but flagged `receipt_missing`, and reconciliation sends it to ops to match on the statement. Is that enough, or should "deposit paid" wait for the receipt?
4. **Venue fee refund.** When the venue is at fault our fee is refunded too; the refund row records `venueFeeRefunded`, but crediting the venue is billing work outside this package.
5. **Can a venue be stricter than the default?** I assumed not (assumption 9). If venues may choose stricter bands, `validateVenueRule` changes in one place.

### For B08 (schema)

- `payment_intents` needs: `account_reference` (unique), `refund_rule_text`, `venue_fee`, `payer_fee`, `refunded_amount`, `failure_reason`, `ops_flag`, `organiser_id`, `payer_phone_ref`. Keep the partial unique index on (payer, purpose, target) where state is `prompt_sent`.
- `refunds` needs: `limit_by` (72 hours), `venue_fee_refunded`, `provider_refund_ref`, `attempts`, `failure_code`, and the three extra reasons above.
- A `payer_pauses` table (user, since, reason, lifted_at, lifted_by).
- The transaction reference vault, if kept (question 1), is a separate table with its own key and a delete job.

## API

```ts
import {
  squareUp,
  PaymentService, RefundService, reconcileNightly,
  ApprovalStore, AuditLog, MemoryPaymentStore, TransactionRefVault,
  DarajaSandboxAdapter, MockProvider,
} from "@tonightly/payments";
```

### Square up

```ts
squareUp({ mode: "even", members: ["a", "b", "c"], totalCents: 1000_00 });
// lines: 334, 333, 333

squareUp({
  mode: "by_item",
  members: ["a", "b", "c"],
  items: [
    { id: "nyama", unitPriceCents: 1800_00, quantity: 1, sharedBy: ["a", "b", "c"] },
    { id: "tusker", unitPriceCents: 350_00, quantity: 2, sharedBy: ["a"] },
    { id: "chips", unitPriceCents: 300_00, quantity: 1, sharedBy: [] }, // everyone
  ],
  extras: [{ label: "Service charge", amountCents: 200_00 }],
  tip: { kind: "percent", percent: 10 },
  credits: [{ memberId: "a", shillings: 1000 }], // deposit already paid
});
```

The result gives each person's `share`, `credit` and `due`, plus `totalShillings` and `toCollectShillings`. Shares always add up to the total. `src/shares.ts` has the MVP "pay the organiser" states: owed, marked paid, confirmed, waived, with at most two reminders.

### A deposit, end to end

```ts
const approvals = new ApprovalStore();
const payments = new PaymentService({ provider, approvals, store, vault, audit, phones, accounts, receiptHashKey, clock });
const refunds = new RefundService({ provider, payments, store, audit, clock });

// 1. Build the pay sheet. Nothing is sent.
const { intent, sheet } = await payments.prepare({ purpose: "deposit", payerUserId, organiserUserId, payee, amount: 3000, booking, refundRule, ... });

// 2. The app shows `sheet`. The payer taps "Pay KSh 3,000". The API records the tap.
const approval = approvals.recordTap({ kind: "user", userId: payerUserId }, { action: "payment_start", target: intent.id, detailsShown: sheet }, now);

// 3. The payer's request starts it. The PIN prompt goes to their phone.
const started = await payments.startPayment({ intentId: intent.id, approvalId: approval.id, actor: { kind: "user", userId: payerUserId } });
// started.statusChecksAt: when the payment_status_check timer should call payments.runStatusCheck(intent.id)

// 4. M-Pesa calls back.
payments.handleCallback({ path, sourceIp, body });

// 5. Refunds, by the table.
refunds.raise({ intentId: intent.id, situation: { kind: "venue_declined" }, actor: { kind: "system", reason: "booking_agent" } });
await refunds.send(refundId);          // refund worker
refunds.handleResult({ path, sourceIp, body });

// 6. Every night.
await reconcileNightly({ payments, refunds, store, vault, clock });
```

Messages for notifications, the venue and ops go to the store's outbox (`store.drainOutbox()`): IDs and plain text only, never phone numbers.

### Daraja sandbox adapter

```ts
const daraja = new DarajaSandboxAdapter(
  {
    consumerKey, consumerSecret, shortcode, passkey,       // from the secret store, never git
    transactionType: "CustomerBuyGoodsOnline",
    callbackBaseUrl: "https://api.example",
    callbackSecret,                                         // 32+ characters
    allowedCallbackIps: [/* Safaricom's published list */],
    initiatorName, securityCredential,                      // for reversals
  },
  httpClient,                                               // (req) => Promise<{ status, body }>
);
```

It refuses any base URL other than `https://sandbox.safaricom.co.ke`. Live Daraja waits for the founder, a licensed partner and the lawyer (`plan/03`, section 9.5).

## Layout

```
src/
  money.ts            whole-shilling helpers, exact allocation
  squareup.ts         bill splitting
  shares.ts           MVP share states (pay the organiser)
  provider.ts         the provider interface and plain failure reasons
  approvals.ts        the user's tap: create (users only) and consume (gate)
  audit.ts            hash-chained, append-only audit log
  intents.ts          PaymentService: D1–D12
  rules.ts            the numbers from 9.3
  refund-policy.ts    the 9.4 table, venue rule checks, plain-words rule text
  refunds.ts          RefundService: requested → sent → confirmed / failed
  reconcile.ts        nightly reconciliation
  split-deposit.ts    D4 shortfall decision (later phase)
  store.ts            in-memory store with the schema's unique rules; transaction reference vault
  mock-provider.ts    provider for local use and tests
  daraja/             sandbox adapter and result codes
fixtures/daraja/      documentation-shaped Daraja responses and callbacks
test/                 one file per area; helpers.ts has the fake people and phones
```

No real names, numbers or credentials appear anywhere: phones are `2547000000xx`, keys are `fixture-*`.
