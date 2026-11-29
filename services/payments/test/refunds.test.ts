/**
 * One block per row of the refund table in `plan/03`, section 9.4, then the
 * refund states and the "more rules" list under it.
 */
import { describe, expect, it } from "vitest";
import {
  DEFAULT_RULE,
  RefundRuleError,
  decideRefund,
  refundRuleText,
  validateVenueRule,
  type DecisionInput,
} from "../src/refund-policy.js";
import { RefundError } from "../src/refunds.js";
import { DAY, FRIEND, HOUR, MINUTE, ORGANISER, harness, paidDeposit, reconcile, user } from "./helpers.js";

const booked = new Date("2026-12-07T15:00:00Z");
const base: Omit<DecisionInput, "situation"> = {
  rule: { ...DEFAULT_RULE, perHeadShillings: 500 },
  amount: 3000,
  bookedTime: booked,
  partySize: 6,
  settledBy: "partner",
};
const before = (ms: number) => new Date(booked.getTime() - ms);
const system = { kind: "system" as const, reason: "booking_agent" };

describe("Row 1: the venue declines, cancels, or cannot seat the group within 30 minutes", () => {
  it.each([{ kind: "venue_declined" as const }, { kind: "venue_cancelled" as const }])("$kind: 100%, automatic, fee refunded", (situation) => {
    const d = decideRefund({ ...base, situation });
    expect(d).toMatchObject({ amount: 3000, percent: 100, startedBy: "automatic", venueFeeRefunded: true });
  });

  it("not seated within 30 minutes (or never): 100%", () => {
    expect(decideRefund({ ...base, situation: { kind: "venue_could_not_seat", seatedAfterMinutes: 31 } }).amount).toBe(3000);
    expect(decideRefund({ ...base, situation: { kind: "venue_could_not_seat", seatedAfterMinutes: null } }).amount).toBe(3000);
    const seated = decideRefund({ ...base, situation: { kind: "venue_could_not_seat", seatedAfterMinutes: 30 } });
    expect(seated).toMatchObject({ amount: 0, billCreditShillings: 3000 });
  });

  it("a venue may not choose less: its rule has no say over venue-fault refunds", () => {
    const stingy = { bands: [{ minHoursBefore: 48, percent: 100 }, { minHoursBefore: 24, percent: 100 }, { minHoursBefore: 4, percent: 50 }] };
    expect(decideRefund({ ...base, rule: stingy, situation: { kind: "venue_cancelled" } }).amount).toBe(3000);
  });

  it("raised automatically within 1 hour; back within 24 hours, limit 72", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    const { refund } = h.refunds.raise({ intentId: intent.id, situation: { kind: "venue_declined" }, actor: system, situationAt: h.clock.now() });
    expect(refund).toMatchObject({ amount: 3000, state: "requested", reason: "venue_declined", venueFeeRefunded: true });
    expect(refund!.dueBy.getTime() - refund!.requestedAt.getTime()).toBe(24 * HOUR);
    expect(refund!.limitBy.getTime() - refund!.requestedAt.getTime()).toBe(72 * HOUR);
    expect(h.store.peekOutbox().some((m) => m.type === "ops_alert")).toBe(false);
  });

  it("raising it more than 1 hour late alerts ops", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    const at = h.clock.now();
    h.clock.advance(61 * MINUTE);
    const { refund } = h.refunds.raise({ intentId: intent.id, situation: { kind: "venue_cancelled" }, actor: system, situationAt: at });
    expect(h.store.peekOutbox()).toContainEqual({
      type: "ops_alert",
      intentId: intent.id,
      refundId: refund!.id,
      issue: "refund raised more than 1 hour after the venue's failure",
    });
  });
});

describe("Row 2: the guest cancels 24 hours or more before: 100%, organiser's tap", () => {
  it("100% at exactly 24 hours and earlier", () => {
    expect(decideRefund({ ...base, situation: { kind: "guest_cancelled", cancelledAt: before(24 * HOUR) } })).toMatchObject({
      amount: 3000,
      percent: 100,
      startedBy: "organiser_tap",
      venueFeeRefunded: false,
    });
    expect(decideRefund({ ...base, situation: { kind: "guest_cancelled", cancelledAt: before(5 * DAY) } }).amount).toBe(3000);
  });

  it("only the organiser's tap starts it", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    const situation = { kind: "guest_cancelled" as const, cancelledAt: h.clock.now() };
    expect(() => h.refunds.raise({ intentId: intent.id, situation, actor: system })).toThrow(RefundError);
    expect(() => h.refunds.raise({ intentId: intent.id, situation, actor: user(FRIEND) })).toThrow(RefundError);
    expect(h.refunds.raise({ intentId: intent.id, situation, actor: user(ORGANISER) }).refund!.amount).toBe(3000);
  });
});

describe("Row 3: the guest cancels between 24 and 4 hours before: 50%", () => {
  it("50% just under 24 hours and at exactly 4 hours", () => {
    expect(decideRefund({ ...base, situation: { kind: "guest_cancelled", cancelledAt: before(24 * HOUR - 1) } }).amount).toBe(1500);
    expect(decideRefund({ ...base, situation: { kind: "guest_cancelled", cancelledAt: before(4 * HOUR) } }).amount).toBe(1500);
  });

  it("rounds an odd half up, in the payer's favour", () => {
    expect(decideRefund({ ...base, amount: 2999, situation: { kind: "guest_cancelled", cancelledAt: before(5 * HOUR) } }).amount).toBe(1500);
  });
});

describe("Row 4: the guest cancels under 4 hours before, or does not show: none", () => {
  it("nothing back", () => {
    expect(decideRefund({ ...base, situation: { kind: "guest_cancelled", cancelledAt: before(4 * HOUR - 1) } })).toMatchObject({
      amount: 0,
      reason: null,
    });
    expect(decideRefund({ ...base, situation: { kind: "no_show" } })).toMatchObject({ amount: 0, startedBy: "nobody" });
  });

  it("no refund row is created", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    const res = h.refunds.raise({ intentId: intent.id, situation: { kind: "no_show" }, actor: system });
    expect(res.refund).toBeUndefined();
    expect(h.store.listRefunds().length).toBe(0);
    expect(h.store.getIntent(intent.id)!.state).toBe("succeeded");
  });
});

describe("Row 5: the group shrinks: the per-head part for people who dropped, same time bands", () => {
  it("two of six drop a day ahead: 2 × KSh 500 back", () => {
    expect(decideRefund({ ...base, situation: { kind: "group_shrank", droppedPeople: 2, at: before(2 * DAY) } })).toMatchObject({
      amount: 1000,
      reason: "group_shrank",
      startedBy: "organiser_tap",
    });
  });

  it("same bands: half of the per-head part between 24 and 4 hours, nothing later", () => {
    expect(decideRefund({ ...base, situation: { kind: "group_shrank", droppedPeople: 2, at: before(6 * HOUR) } }).amount).toBe(500);
    expect(decideRefund({ ...base, situation: { kind: "group_shrank", droppedPeople: 2, at: before(HOUR) } }).amount).toBe(0);
  });

  it("a flat deposit has no per-head part", () => {
    expect(
      decideRefund({ ...base, rule: DEFAULT_RULE, situation: { kind: "group_shrank", droppedPeople: 2, at: before(2 * DAY) } }).amount,
    ).toBe(0);
  });

  it("refuses nonsense sizes", () => {
    expect(() => decideRefund({ ...base, situation: { kind: "group_shrank", droppedPeople: 6, at: before(DAY) } })).toThrow(RefundRuleError);
    expect(() => decideRefund({ ...base, situation: { kind: "group_shrank", droppedPeople: 0, at: before(DAY) } })).toThrow(RefundRuleError);
  });

  it("a later cancellation refunds from what is left, never more than was paid", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    const shrink = h.refunds.raise({ intentId: intent.id, situation: { kind: "group_shrank", droppedPeople: 2, at: h.clock.now() }, actor: user(ORGANISER), requestKey: "shrink-1" });
    expect(shrink.refund!.amount).toBe(1000);
    const cancel = h.refunds.raise({ intentId: intent.id, situation: { kind: "guest_cancelled", cancelledAt: h.clock.now() }, actor: user(ORGANISER) });
    expect(cancel.refund!.amount).toBe(2000);
    const again = h.refunds.raise({ intentId: intent.id, situation: { kind: "venue_cancelled" }, actor: system });
    expect(again.refund).toBeUndefined();
    const total = h.store.listRefunds().reduce((a, r) => a + r.amount, 0);
    expect(total).toBe(3000);
  });
});

describe("Row 6: the group shows up: the deposit comes off the bill", () => {
  it("no refund; a bill credit for the venue to apply", () => {
    expect(decideRefund({ ...base, situation: { kind: "group_showed_up" } })).toMatchObject({
      amount: 0,
      startedBy: "venue",
      billCreditShillings: 3000,
    });
  });
});

describe("Row 7: a split deposit falls short (later phase): 100% of every paid share, automatic", () => {
  it("full refund of the share", () => {
    expect(decideRefund({ ...base, amount: 1500, situation: { kind: "split_deposit_short" } })).toMatchObject({
      amount: 1500,
      reason: "shortfall",
      startedBy: "automatic",
    });
  });

  it("each paid share gets its own refund", async () => {
    const h = harness({ rules: { splitDeposits: true } });
    const a = await paidDeposit(h, { amount: 1500 });
    const b = await paidDeposit(h, { amount: 1500, payerUserId: FRIEND, payerPhoneRef: "phone-friend" }, "SBX7RT61SW");
    for (const p of [a, b]) {
      expect(h.refunds.raise({ intentId: p.intent.id, situation: { kind: "split_deposit_short" }, actor: system }).refund!.amount).toBe(1500);
    }
  });
});

describe("Row 8: the event is cancelled by the organiser (party chip-in): 100%, automatic", () => {
  it("full refund", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h, { purpose: "chip_in", targetKind: "party", targetId: "party-1" });
    const { refund } = h.refunds.raise({ intentId: intent.id, situation: { kind: "event_cancelled_by_organiser" }, actor: system });
    expect(refund).toMatchObject({ amount: 3000, reason: "event_cancelled", venueFeeRefunded: false });
  });
});

describe("The venue's rule: chosen within bounds, shown before the tap, stored on the intent", () => {
  it("a more generous rule is allowed", () => {
    expect(() => validateVenueRule({ bands: [{ minHoursBefore: 12, percent: 100 }, { minHoursBefore: 2, percent: 50 }] })).not.toThrow();
    expect(() => validateVenueRule({ bands: [{ minHoursBefore: 0, percent: 100 }] })).not.toThrow();
  });

  it("a stricter rule is refused", () => {
    expect(() => validateVenueRule({ bands: [{ minHoursBefore: 48, percent: 100 }, { minHoursBefore: 4, percent: 50 }] })).toThrow(/less than/);
    expect(() => validateVenueRule({ bands: [{ minHoursBefore: 24, percent: 100 }, { minHoursBefore: 4, percent: 25 }] })).toThrow(/less than/);
    expect(() => validateVenueRule({ bands: [{ minHoursBefore: 24, percent: 100 }] })).toThrow(/less than/);
  });

  it("a rule where cancelling earlier gets less, or bands out of order, is refused", () => {
    expect(() => validateVenueRule({ bands: [{ minHoursBefore: 24, percent: 50 }, { minHoursBefore: 4, percent: 100 }] })).toThrow();
    expect(() => validateVenueRule({ bands: [{ minHoursBefore: 4, percent: 50 }, { minHoursBefore: 24, percent: 100 }] })).toThrow();
    expect(() => validateVenueRule({ bands: [] })).toThrow();
  });

  it("writes the rule in plain words", () => {
    expect(refundRuleText(DEFAULT_RULE, 3000)).toBe(
      "Cancel 24 hours or more before: a full refund. Cancel 4 hours to 24 hours before: half back. " +
        "Cancel under 4 hours before, or don't show: no refund. " +
        "If the venue cancels or can't seat you within 30 minutes: all KSh 3,000 back. Refunds go back to the same M-Pesa number.",
    );
  });

  it("the stored rule, not today's, decides the refund", async () => {
    const h = harness();
    const generous = { bands: [{ minHoursBefore: 2, percent: 100 }] };
    const { intent } = await paidDeposit(h, { refundRule: generous });
    const late = new Date(intent.booking.bookedTime.getTime() - 3 * HOUR);
    expect(h.refunds.raise({ intentId: intent.id, situation: { kind: "guest_cancelled", cancelledAt: late }, actor: user(ORGANISER) }).refund!.amount).toBe(3000);
  });
});

describe("Refund states: requested → sent → confirmed, or failed", () => {
  it("full refund goes back the same way and is confirmed", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h, {}, "SBX7RT61SV");
    const { refund } = h.refunds.raise({ intentId: intent.id, situation: { kind: "venue_declined" }, actor: system });
    const sent = await h.refunds.send(refund!.id);
    expect(sent.state).toBe("sent");
    // Same way, same number: the provider is given only the original transaction and the venue's till.
    expect(h.provider.refunds[0]).toMatchObject({ amount: 3000, originalAmount: 3000, originalTransactionRef: "SBX7RT61SV", payee: { reference: "600100" } });
    expect(Object.keys(h.provider.refunds[0]!).sort()).toEqual(["amount", "originalAmount", "originalTransactionRef", "payee", "refundId", "remarks"]);
    h.refunds.handleResult(h.provider.refundResultFor(sent.providerRefundRef!, { status: "confirmed" }));
    expect(h.store.getRefund(refund!.id)!.state).toBe("confirmed");
    expect(h.store.getIntent(intent.id)).toMatchObject({ state: "refunded", refundedShillings: 3000 });
    expect(h.store.peekOutbox()).toContainEqual(expect.objectContaining({ type: "refund_update", state: "confirmed", text: "KSh 3,000 is back in your M-Pesa." }));
  });

  it("failed: ops chases and the payer is told the truth", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    const { refund } = h.refunds.raise({ intentId: intent.id, situation: { kind: "venue_declined" }, actor: system });
    const sent = await h.refunds.send(refund!.id);
    h.refunds.handleResult(h.provider.refundResultFor(sent.providerRefundRef!, { status: "failed", code: "R000001" }));
    expect(h.store.getRefund(refund!.id)!.state).toBe("failed");
    const out = h.store.peekOutbox();
    expect(out).toContainEqual({ type: "ops_alert", intentId: intent.id, refundId: refund!.id, issue: "refund failed; chase it" });
    expect(out).toContainEqual(
      expect.objectContaining({ type: "refund_update", state: "failed", text: expect.stringContaining("has not gone through yet") }),
    );
    // Ops retries.
    expect(() => h.refunds.retry(refund!.id, user(ORGANISER))).toThrow();
    h.refunds.retry(refund!.id, { kind: "staff", staffId: "ops-1" });
    const again = await h.refunds.send(refund!.id);
    expect(again.state).toBe("sent");
    expect(again.attempts).toBe(2);
  });

  it("a provider that refuses outright fails the refund", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    h.provider.nextRefund = { refuse: "provider_error", code: "500.003.02" };
    const { refund } = h.refunds.raise({ intentId: intent.id, situation: { kind: "venue_declined" }, actor: system });
    expect((await h.refunds.send(refund!.id)).state).toBe("failed");
  });

  it("a part refund the rail cannot send stays requested for the venue or partner to pay, then ops records it", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    h.provider.nextRefund = { refuse: "partial_not_supported", code: "local.partial" };
    const cancelledAt = new Date(intent.booking.bookedTime.getTime() - 10 * HOUR);
    const { refund } = h.refunds.raise({ intentId: intent.id, situation: { kind: "guest_cancelled", cancelledAt }, actor: user(ORGANISER) });
    const after = await h.refunds.send(refund!.id);
    expect(after).toMatchObject({ state: "requested", whoMustAct: "venue" });
    const done = h.refunds.recordPaidByHand(refund!.id, { kind: "staff", staffId: "ops-1" }, "partner-ref-1");
    expect(done.state).toBe("confirmed");
    expect(h.store.getIntent(intent.id)).toMatchObject({ state: "succeeded", refundedShillings: 1500 });
  });

  it("a refund result from an unknown source is refused", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    const { refund } = h.refunds.raise({ intentId: intent.id, situation: { kind: "venue_declined" }, actor: system });
    const sent = await h.refunds.send(refund!.id);
    const res = h.refunds.handleResult({ ...h.provider.refundResultFor(sent.providerRefundRef!, { status: "confirmed" }), sourceIp: "203.0.113.1" });
    expect(res.httpStatus).toBe(403);
    expect(h.store.getRefund(refund!.id)!.state).toBe("sent");
  });

  it("only a paid payment can be refunded", async () => {
    const h = harness();
    const p = await h.payments.prepare(h.depositInput());
    expect(() => h.refunds.raise({ intentId: p.intent.id, situation: { kind: "venue_declined" }, actor: system })).toThrow(RefundError);
  });

  it("a refund never needs the payer to do anything", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    const prompts = h.provider.prompts.length;
    const { refund } = h.refunds.raise({ intentId: intent.id, situation: { kind: "venue_declined" }, actor: system });
    const sent = await h.refunds.send(refund!.id);
    h.refunds.handleResult(h.provider.refundResultFor(sent.providerRefundRef!, { status: "confirmed" }));
    expect(h.provider.prompts.length).toBe(prompts);
    expect(h.store.getRefund(refund!.id)!.state).toBe("confirmed");
  });

  it("without a kept transaction reference the venue or partner must refund from their side", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    h.clock.advance(31 * DAY);
    h.vault.purge(h.clock.now());
    const { refund } = h.refunds.raise({ intentId: intent.id, situation: { kind: "venue_declined" }, actor: system });
    const after = await h.refunds.send(refund!.id);
    expect(after).toMatchObject({ state: "requested", whoMustAct: "venue" });
    expect(h.provider.refunds.length).toBe(0);
  });
});

describe("Refund deadlines in nightly reconciliation", () => {
  it("flags a refund past 24 hours, and past the 72-hour limit with the venue sanction", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    const { refund } = h.refunds.raise({ intentId: intent.id, situation: { kind: "venue_declined" }, actor: system });
    await h.refunds.send(refund!.id);
    h.clock.advance(25 * HOUR);
    expect((await reconcile(h)).refundsOverdue).toBe(1);
    h.clock.advance(48 * HOUR);
    const r = await reconcile(h);
    expect(r.refundsPastLimit).toBe(1);
    expect(h.store.peekOutbox().some((m) => m.type === "ops_alert" && m.issue.includes("loses WhatsApp booking"))).toBe(true);
  });

  it("checks sent refunds with the provider", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    const { refund } = h.refunds.raise({ intentId: intent.id, situation: { kind: "venue_declined" }, actor: system });
    const sent = await h.refunds.send(refund!.id);
    h.provider.setRefundStatus(sent.providerRefundRef!, { status: "confirmed" });
    expect((await reconcile(h)).refundsConfirmed).toBe(1);
    expect(h.store.getIntent(intent.id)!.state).toBe("refunded");
  });
});
