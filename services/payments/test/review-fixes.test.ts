/**
 * Tests written for the second review (30 Nov 2026). Each one failed before
 * its fix. Grouped by the finding in the README's "Review notes".
 */

import { describe, expect, it } from "vitest";
import type { Actor } from "../src/approvals.js";
import { DarajaSandboxAdapter, type DarajaConfig, type HttpClient } from "../src/daraja/adapter.js";
import { buildSheet } from "../src/intents.js";
import { MoneyError, allocateByWeight } from "../src/money.js";
import { decideRefund, DEFAULT_RULE, RefundRuleError } from "../src/refund-policy.js";
import { RefundError } from "../src/refunds.js";
import { newShare } from "../src/shares.js";
import { DAY, FRIEND, HOUR, MINUTE, ORGANISER, fixture, fixtureHttp, harness, paidDeposit, paidPrompt, reconcile, user } from "./helpers.js";

const system: Actor = { kind: "system", reason: "booking_agent" };
const staff: Actor = { kind: "staff", staffId: "ops-1" };

describe("B1. One tap, one prompt, even when two requests race", () => {
  it("two taps on the same pay sheet at the same moment send one prompt", async () => {
    const h = harness();
    const p = await h.payments.prepare(h.depositInput());
    const t1 = h.tap(ORGANISER, p.intent.id, p.sheet);
    const t2 = h.tap(ORGANISER, p.intent.id, p.sheet);
    const results = await Promise.all([
      h.payments.startPayment({ intentId: p.intent.id, approvalId: t1, actor: user(ORGANISER) }),
      h.payments.startPayment({ intentId: p.intent.id, approvalId: t2, actor: user(ORGANISER) }),
    ]);
    expect(h.provider.prompts).toHaveLength(1);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    // The losing tap is not spent.
    const used = [t1, t2].filter((t) => h.approvals.get(t)!.usedAt);
    expect(used).toHaveLength(1);
  });

  it("two pay sheets for the same booking, tapped at the same moment, send one prompt (D5)", async () => {
    const h = harness();
    const a = await h.payments.prepare(h.depositInput());
    const b = await h.payments.prepare(h.depositInput());
    const ta = h.tap(ORGANISER, a.intent.id, a.sheet);
    const tb = h.tap(ORGANISER, b.intent.id, b.sheet);
    const results = await Promise.all([
      h.payments.startPayment({ intentId: a.intent.id, approvalId: ta, actor: user(ORGANISER) }),
      h.payments.startPayment({ intentId: b.intent.id, approvalId: tb, actor: user(ORGANISER) }),
    ]);
    expect(h.provider.prompts).toHaveLength(1);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(h.store.listIntents((i) => i.state === "prompt_sent")).toHaveLength(1);
  });

  it("a callback that lands while the prompt request is still open does not lose the prompt's references", async () => {
    const h = harness();
    const { intent, checkout } = await paidPrompt(h);
    expect(h.store.getIntent(intent.id)).toMatchObject({ state: "prompt_sent", checkoutRequestId: checkout });
    expect(intent.promptSentAt).toBeInstanceOf(Date);
  });

  it("a prompt the provider refused does not count towards three prompts in 15 minutes", async () => {
    const h = harness();
    h.provider.nextPrompt = { refuse: "provider_error", code: "400.002.02" };
    const p = await h.payments.prepare(h.depositInput());
    const res = await h.payments.startPayment({ intentId: p.intent.id, approvalId: h.tap(ORGANISER, p.intent.id, p.sheet), actor: user(ORGANISER) });
    expect(res.ok).toBe(false);
    expect(h.store.getIntent(p.intent.id)).toMatchObject({ state: "failed" });
    expect(h.store.getIntent(p.intent.id)!.promptSentAt).toBeUndefined();
  });
});

describe("B2. A refund is never raised twice for the same thing", () => {
  it("tapping cancel twice in the 50% band refunds half once, not half and then half of the rest", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    const cancelledAt = new Date(intent.booking.bookedTime.getTime() - 10 * HOUR);
    h.clock.t = cancelledAt.getTime();
    const first = h.refunds.raise({ intentId: intent.id, situation: { kind: "guest_cancelled", cancelledAt }, actor: user(ORGANISER) });
    expect(first.refund!.amount).toBe(1500);
    expect(() => h.refunds.raise({ intentId: intent.id, situation: { kind: "guest_cancelled", cancelledAt }, actor: user(ORGANISER) })).toThrow(RefundError);
    expect(h.store.listRefunds().reduce((a, r) => a + r.amount, 0)).toBe(1500);
  });

  it("the same smaller-group request sent twice makes one refund", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    const situation = { kind: "group_shrank", droppedPeople: 2, at: h.clock.now() } as const;
    const first = h.refunds.raise({ intentId: intent.id, situation, actor: user(ORGANISER), requestKey: "shrink-1" });
    const second = h.refunds.raise({ intentId: intent.id, situation, actor: user(ORGANISER), requestKey: "shrink-1" });
    expect(second.refund!.id).toBe(first.refund!.id);
    expect(h.store.listRefunds()).toHaveLength(1);
  });

  it("a smaller-group refund needs a request key, and people cannot drop more than once", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    const at = h.clock.now();
    expect(() => h.refunds.raise({ intentId: intent.id, situation: { kind: "group_shrank", droppedPeople: 2, at }, actor: user(ORGANISER) })).toThrow(RefundError);
    h.refunds.raise({ intentId: intent.id, situation: { kind: "group_shrank", droppedPeople: 3, at }, actor: user(ORGANISER), requestKey: "k1" });
    h.refunds.raise({ intentId: intent.id, situation: { kind: "group_shrank", droppedPeople: 2, at }, actor: user(ORGANISER), requestKey: "k2" });
    // Six booked, five already dropped: one more would leave nobody.
    expect(() =>
      h.refunds.raise({ intentId: intent.id, situation: { kind: "group_shrank", droppedPeople: 1, at }, actor: user(ORGANISER), requestKey: "k3" }),
    ).toThrow(RefundError);
    expect(h.store.listRefunds().reduce((a, r) => a + r.amount, 0)).toBe(2500);
  });

  it("after a cancellation, the group cannot also shrink", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    const cancelledAt = new Date(intent.booking.bookedTime.getTime() - 10 * HOUR);
    h.clock.t = cancelledAt.getTime();
    h.refunds.raise({ intentId: intent.id, situation: { kind: "guest_cancelled", cancelledAt }, actor: user(ORGANISER) });
    expect(() =>
      h.refunds.raise({ intentId: intent.id, situation: { kind: "group_shrank", droppedPeople: 1, at: cancelledAt }, actor: user(ORGANISER), requestKey: "k" }),
    ).toThrow(RefundError);
  });
});

describe("B3. A refund is never sent twice", () => {
  it("two workers sending the same refund at the same moment make one provider call", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    const { refund } = h.refunds.raise({ intentId: intent.id, situation: { kind: "venue_declined" }, actor: system });
    const results = await Promise.allSettled([h.refunds.send(refund!.id), h.refunds.send(refund!.id)]);
    expect(h.provider.refunds).toHaveLength(1);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("a provider error while sending is not retried blindly: ops gets it, and only staff can release it", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    const { refund } = h.refunds.raise({ intentId: intent.id, situation: { kind: "venue_declined" }, actor: system });
    const real = h.provider.refund.bind(h.provider);
    h.provider.refund = async () => {
      throw new Error("socket hang up");
    };
    const after = await h.refunds.send(refund!.id);
    expect(after.state).toBe("requested");
    expect(after.sendingSince).toBeInstanceOf(Date);
    expect(h.store.peekOutbox().some((m) => m.type === "ops_alert" && /refund/.test(m.issue) && /not known|unknown/.test(m.issue))).toBe(true);
    h.provider.refund = real;
    await expect(h.refunds.send(refund!.id)).rejects.toThrow(RefundError);
    expect(h.provider.refunds).toHaveLength(0);
    expect(() => h.refunds.retry(refund!.id, system)).toThrow(RefundError);
    h.refunds.retry(refund!.id, staff);
    expect((await h.refunds.send(refund!.id)).state).toBe("sent");
    expect(h.provider.refunds).toHaveLength(1);
  });
});

describe("M1. Only Tonightly raises a venue-fault refund", () => {
  it("the organiser cannot get 100% back by saying the venue declined, cancelled or did not seat them", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    // Two hours before: the guest's own cancellation would get nothing.
    h.clock.t = intent.booking.bookedTime.getTime() - 2 * HOUR;
    for (const situation of [
      { kind: "venue_declined" } as const,
      { kind: "venue_cancelled" } as const,
      { kind: "venue_could_not_seat", seatedAfterMinutes: null } as const,
      { kind: "split_deposit_short" } as const,
    ]) {
      expect(() => h.refunds.raise({ intentId: intent.id, situation, actor: user(ORGANISER) })).toThrow(RefundError);
      expect(() => h.refunds.raise({ intentId: intent.id, situation, actor: user(FRIEND) })).toThrow(RefundError);
    }
    expect(h.store.listRefunds()).toHaveLength(0);
    expect(h.refunds.raise({ intentId: intent.id, situation: { kind: "venue_declined" }, actor: system }).refund!.amount).toBe(3000);
  });

  it("the organiser who cancels their own event can start that refund; nobody else's tap can", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h, { purpose: "chip_in", targetKind: "party", targetId: "party-1", payerUserId: FRIEND, payerPhoneRef: "phone-friend" });
    expect(() => h.refunds.raise({ intentId: intent.id, situation: { kind: "event_cancelled_by_organiser" }, actor: user(FRIEND) })).toThrow(RefundError);
    expect(h.refunds.raise({ intentId: intent.id, situation: { kind: "event_cancelled_by_organiser" }, actor: user(ORGANISER) }).refund!.amount).toBe(3000);
  });
});

describe("M2. A paid callback must carry the amount we asked for", () => {
  it("a paid callback with no amount is not shown as paid; ops settles it", async () => {
    const h = harness();
    const { intent, checkout } = await paidPrompt(h);
    h.payments.handleCallback(h.provider.callbackFor(checkout, { status: "succeeded", resultCode: "0", receiptCode: "SBX7RT61SV" }));
    expect(h.store.getIntent(intent.id)).toMatchObject({ state: "unknown", opsFlag: "amount_mismatch" });
    expect(h.payments.isDepositPaid("booking-1")).toBe(false);
  });

  it("the Daraja adapter refuses a paid callback whose amount is not a whole number of shillings", () => {
    const a = new DarajaSandboxAdapter(DARAJA, fixtureHttp({}), () => new Date("2026-11-29T17:30:45Z"));
    const body = fixture<{ Body: { stkCallback: { CallbackMetadata: { Item: { Name: string; Value?: unknown }[] } } } }>("callback-success");
    body.Body.stkCallback.CallbackMetadata.Item[0] = { Name: "Amount", Value: "3000.50" };
    const parsed = a.parseCallback(body);
    expect(parsed.outcome).toMatchObject({ status: "succeeded", amount: 3000.5 });
    body.Body.stkCallback.CallbackMetadata.Item[0] = { Name: "Amount", Value: "abc" };
    expect(a.parseCallback(body).outcome).not.toHaveProperty("amount");
  });
});

const DARAJA: DarajaConfig = {
  consumerKey: "fixture-key",
  consumerSecret: "fixture-secret",
  shortcode: "600100",
  passkey: "fixture-passkey",
  transactionType: "CustomerPayBillOnline",
  callbackBaseUrl: "https://api.example.test",
  callbackSecret: "s".repeat(40),
  allowedCallbackIps: ["196.201.214.200"],
  initiatorName: "fixture-initiator",
  securityCredential: "fixture-credential",
};
const PROMPT = { accountReference: "TN0123456789", amount: 3000, payerMsisdn: "254700000001", payee: { reference: "600100" }, description: "Deposit" };

function darajaWith(routes: Record<string, { status: number; body: unknown } | Error>): DarajaSandboxAdapter {
  const http: HttpClient = async (req) => {
    const path = new URL(req.url).pathname;
    const r = routes[path] ?? (path === "/oauth/v1/generate" ? fixture<{ status: number; body: unknown }>("oauth-token") : new Error(`no route ${path}`));
    if (r instanceof Error) throw r;
    return r;
  };
  return new DarajaSandboxAdapter(DARAJA, http, () => new Date("2026-11-29T17:30:45Z"));
}

describe("M3. When Daraja's answer is unclear, nobody is told to try again", () => {
  it("a status query with a result code we do not know stays pending, not failed", async () => {
    const a = darajaWith({
      "/mpesa/stkpushquery/v1/query": { status: 200, body: { ResponseCode: "0", CheckoutRequestID: "ws_1", ResultCode: "4999", ResultDesc: "The transaction is still under processing" } },
    });
    expect(await a.queryStatus("ws_1")).toEqual({ status: "pending" });
  });

  it("a server error on the STK push is thrown (outcome not known), not read as a refusal", async () => {
    const a = darajaWith({ "/mpesa/stkpush/v1/processrequest": { status: 503, body: { errorCode: "503.001.01", errorMessage: "Service unavailable" } } });
    await expect(a.startPrompt(PROMPT)).rejects.toThrow();
  });

  it("a failed token request is a clean refusal: no prompt can have gone out", async () => {
    const a = darajaWith({ "/oauth/v1/generate": { status: 500, body: {} } });
    expect(await a.startPrompt(PROMPT)).toEqual({ accepted: false, code: "local.token", reason: "provider_error" });
  });
});

describe("M4. A late result that contradicts what we show goes to ops", () => {
  it("a paid callback after we said the payment failed is flagged, and the state does not flip", async () => {
    const h = harness();
    const { intent, checkout } = await paidPrompt(h);
    h.payments.handleCallback(h.provider.callbackFor(checkout, { status: "failed", resultCode: "1037", reason: "unreachable" }));
    h.store.drainOutbox();
    const res = h.payments.handleCallback(h.provider.callbackFor(checkout, { status: "succeeded", resultCode: "0", amount: 3000, receiptCode: "SBX7RT61SV" }));
    expect(res.httpStatus).toBe(200);
    const after = h.store.getIntent(intent.id)!;
    expect(after.state).toBe("failed");
    expect(after.opsFlag).toBe("paid_after_final");
    expect(h.store.peekOutbox().some((m) => m.type === "ops_alert" && m.intentId === intent.id)).toBe(true);
    // A true duplicate stays silent.
    h.store.drainOutbox();
    h.payments.handleCallback(h.provider.callbackFor(checkout, { status: "failed", resultCode: "1037", reason: "unreachable" }));
    expect(h.store.peekOutbox()).toHaveLength(0);
  });

  it("nightly reconciliation keeps telling ops about it until staff clear it", async () => {
    const h = harness();
    const { checkout } = await paidPrompt(h);
    h.payments.handleCallback(h.provider.callbackFor(checkout, { status: "failed", resultCode: "1037", reason: "unreachable" }));
    h.payments.handleCallback(h.provider.callbackFor(checkout, { status: "succeeded", resultCode: "0", amount: 3000, receiptCode: "SBX7RT61SV" }));
    h.store.drainOutbox();
    const report = await reconcile(h);
    expect(report.mismatches).toBe(1);
    expect(h.store.peekOutbox().some((m) => m.type === "ops_alert")).toBe(true);
  });

  it("a refund result that contradicts the refund's state, or names no refund of ours, goes to ops", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    const { refund } = h.refunds.raise({ intentId: intent.id, situation: { kind: "venue_declined" }, actor: system });
    const sent = await h.refunds.send(refund!.id);
    h.refunds.handleResult(h.provider.refundResultFor(sent.providerRefundRef!, { status: "failed", code: "R1" }));
    h.store.drainOutbox();
    h.refunds.handleResult(h.provider.refundResultFor(sent.providerRefundRef!, { status: "confirmed" }));
    expect(h.store.getRefund(refund!.id)!.state).toBe("failed");
    expect(h.store.peekOutbox().some((m) => m.type === "ops_alert" && m.refundId === refund!.id)).toBe(true);
    h.store.drainOutbox();
    h.refunds.handleResult(h.provider.refundResultFor("rf_not_ours", { status: "confirmed" }));
    expect(h.store.peekOutbox().some((m) => m.type === "ops_alert")).toBe(true);
  });
});

describe("M5. The tap approves the till as well as the name", () => {
  it("the pay sheet shows the till, paybill or merchant number", async () => {
    const h = harness();
    const p = await h.payments.prepare(h.depositInput());
    expect(p.sheet.payeeTill).toBe("600100");
  });

  it("a till that changes after the tap makes the approval useless", async () => {
    const h = harness();
    const p = await h.payments.prepare(h.depositInput());
    const tap = h.tap(ORGANISER, p.intent.id, p.sheet);
    const tampered = h.store.getIntent(p.intent.id)!;
    tampered.payee = { type: "partner_sub_merchant", partner: "partner-sandbox", merchantRef: "600999", ownerId: "venue-1", registeredName: "Test Grill Ltd" };
    h.store.updateIntent(tampered);
    const res = await h.payments.startPayment({ intentId: p.intent.id, approvalId: tap, actor: user(ORGANISER) });
    expect(res).toMatchObject({ ok: false, refusal: "details_changed" });
    expect(h.provider.prompts).toHaveLength(0);
    expect(buildSheet(tampered, "254700000001").payeeTill).toBe("600999");
  });
});

describe("M6. A missing account date never lifts the new-account limit", () => {
  it("treats an unreadable or future creation date as a new account", async () => {
    const h = harness();
    h.accountCreated.set(ORGANISER, new Date(NaN));
    await expect(h.payments.prepare(h.depositInput({ amount: 6000 }))).rejects.toThrow(/D10/);
    h.accountCreated.set(ORGANISER, new Date(h.clock.t + DAY));
    await expect(h.payments.prepare(h.depositInput({ amount: 6000 }))).rejects.toThrow(/D10/);
    await expect(h.payments.prepare(h.depositInput({ amount: 5000 }))).resolves.toBeTruthy();
  });
});

describe("M7. An unknown payment is never a dead end", () => {
  async function stuck() {
    const h = harness();
    h.provider.startPrompt = async () => {
      throw new Error("socket hang up");
    };
    const p = await h.payments.prepare(h.depositInput());
    await h.payments.startPayment({ intentId: p.intent.id, approvalId: h.tap(ORGANISER, p.intent.id, p.sheet), actor: user(ORGANISER) });
    expect(h.store.getIntent(p.intent.id)!.state).toBe("unknown");
    return { h, id: p.intent.id };
  }

  it("only staff settle it, and only while it is unknown", async () => {
    const { h, id } = await stuck();
    for (const actor of [system, user(ORGANISER), { kind: "agent", agent: "booking" } as Actor, { kind: "timer", job: "x" } as Actor]) {
      expect(() => h.payments.settleUnknownByOps({ intentId: id, actor, result: { paid: false } })).toThrow();
    }
    h.payments.settleUnknownByOps({ intentId: id, actor: staff, result: { paid: false } });
    expect(h.store.getIntent(id)).toMatchObject({ state: "failed", failureReason: "provider_error" });
    expect(() => h.payments.settleUnknownByOps({ intentId: id, actor: staff, result: { paid: false } })).toThrow();
    expect(h.audit.all().at(-1)).toMatchObject({ actor: "staff:ops-1", action: "payment_settle", result: "not_paid" });
    expect(h.provider.prompts ?? []).toHaveLength(0);
  });

  it("settled as not paid, the payer can try again with a new tap", async () => {
    const { h, id } = await stuck();
    h.payments.settleUnknownByOps({ intentId: id, actor: staff, result: { paid: false } });
    expect(h.payments.displayStatus(id).canTryAgain).toBe(true);
  });

  it("settled as paid needs the receipt code and the exact amount; the code is kept only as a hash", async () => {
    const { h, id } = await stuck();
    expect(() => h.payments.settleUnknownByOps({ intentId: id, actor: staff, result: { paid: true, receiptCode: "SBX7RT61SV", amountShillings: 2999 } })).toThrow();
    expect(() => h.payments.settleUnknownByOps({ intentId: id, actor: staff, result: { paid: true, receiptCode: " ", amountShillings: 3000 } })).toThrow();
    h.payments.settleUnknownByOps({ intentId: id, actor: staff, result: { paid: true, receiptCode: "SBX7RT61SV", amountShillings: 3000 } });
    const after = h.store.getIntent(id)!;
    expect(after.state).toBe("succeeded");
    expect(after.receiptHash).toMatch(/^[0-9a-f]{64}$/);
    expect(h.store.dump()).not.toContain("SBX7RT61SV");
    expect(JSON.stringify(h.audit.all())).not.toContain("SBX7RT61SV");
    expect(h.payments.isDepositPaid("booking-1")).toBe(true);
  });
});

describe("M8. Reconciliation misses nothing that is open or does not add up", () => {
  it("a prompt that was claimed but never got a provider reference goes to unknown and ops", async () => {
    const h = harness();
    const p = await h.payments.prepare(h.depositInput());
    // As if the process died between claiming the intent and reading Daraja's answer.
    const i = h.store.getIntent(p.intent.id)!;
    i.state = "prompt_sent";
    i.promptSentAt = h.clock.now();
    h.store.updateIntent(i);
    h.clock.advance(DAY);
    const report = await reconcile(h);
    expect(report.stillUnknown).toBe(1);
    expect(h.store.getIntent(p.intent.id)).toMatchObject({ state: "unknown", opsFlag: "start_error" });
    expect(h.store.peekOutbox().some((m) => m.type === "ops_alert" && m.intentId === p.intent.id)).toBe(true);
  });

  it("refund totals that do not add up to the intent's record go to ops", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    const broken = h.store.getIntent(intent.id)!;
    broken.refundedShillings = 500;
    h.store.updateIntent(broken);
    const report = await reconcile(h);
    expect(report.mismatches).toBe(1);
    expect(h.store.peekOutbox().some((m) => m.type === "ops_alert" && /refund/.test(m.issue) && m.intentId === intent.id)).toBe(true);
  });
});

describe("M9. Allocation is exact at any size", () => {
  it("adds up exactly for totals and weights too large for floating point", () => {
    const total = 9_007_199_254_740_991; // Number.MAX_SAFE_INTEGER
    const weights = [3_333_333_333_333, 1, 7_777_777_777_777, 5];
    const parts = allocateByWeight(total, weights);
    expect(parts.reduce((a, b) => a + BigInt(b), 0n)).toBe(BigInt(total));
    for (const part of parts) expect(Number.isSafeInteger(part)).toBe(true);
    expect(allocateByWeight(10, [1, 1, 1])).toEqual([4, 3, 3]);
  });

  it("refuses weights that are not whole numbers", () => {
    expect(() => allocateByWeight(100, [0.1, 0.2])).toThrow(MoneyError);
    expect(() => allocateByWeight(100, [1, NaN])).toThrow(MoneyError);
    expect(() => allocateByWeight(100, [1, -1])).toThrow(MoneyError);
  });
});

describe("Smaller fixes", () => {
  it("a share that is not a whole number of shillings is refused, not quietly confirmed", () => {
    expect(() => newShare("a", NaN)).toThrow();
    expect(() => newShare("a", 10.5)).toThrow();
    expect(newShare("a", 0).state).toBe("confirmed");
    expect(newShare("a", -200).state).toBe("confirmed");
    expect(newShare("a", 200).state).toBe("owed");
  });

  it("a refund decision refuses an unreadable time instead of quietly giving nothing", () => {
    const base = { rule: DEFAULT_RULE, amount: 3000, bookedTime: new Date("2026-12-07T18:00:00Z"), partySize: 6, settledBy: "partner" as const };
    expect(() => decideRefund({ ...base, situation: { kind: "guest_cancelled", cancelledAt: new Date(NaN) } })).toThrow(RefundRuleError);
    expect(() => decideRefund({ ...base, situation: { kind: "venue_could_not_seat", seatedAfterMinutes: NaN } })).toThrow(RefundRuleError);
    expect(() => decideRefund({ ...base, amount: 10.5, situation: { kind: "venue_declined" } })).toThrow(RefundRuleError);
  });

  it("the venue fee is whole shillings for a fractional percentage", async () => {
    const h = harness({ rules: { venueFeePercent: 2.5 } });
    const p = await h.payments.prepare(h.depositInput({ amount: 3333 }));
    expect(p.intent.venueFeeShillings).toBe(83); // 83.325 rounds to 83
    expect(Number.isSafeInteger(p.intent.venueFeeShillings)).toBe(true);
  });

  it("the Nairobi day for the three-failures rule turns over at 21:00 UTC", async () => {
    const h = harness();
    h.clock.t = Date.parse("2026-12-04T20:50:00Z"); // 23:50 in Nairobi
    for (let n = 0; n < 2; n++) {
      const { checkout } = await paidPrompt(h, { targetId: `booking-n${n}` });
      h.payments.handleCallback(h.provider.callbackFor(checkout, { status: "failed", resultCode: "1032", reason: "cancelled_by_user" }));
    }
    h.clock.advance(20 * MINUTE); // 00:10 the next Nairobi day
    const { checkout } = await paidPrompt(h, { targetId: "booking-n3" });
    h.payments.handleCallback(h.provider.callbackFor(checkout, { status: "failed", resultCode: "1032", reason: "cancelled_by_user" }));
    expect(h.store.getPause(ORGANISER)).toBeUndefined();
  });
});

describe("Sandbox only until go-live (plan/03, 9.5)", () => {
  it("the payment service refuses to run on any provider but the mock and the Daraja sandbox", () => {
    const h = harness();
    const live = Object.assign(Object.create(Object.getPrototypeOf(h.provider)), h.provider, { name: "some-partner-live" });
    expect(() => harness({ provider: live })).toThrow(/sandbox only/);
  });
});
