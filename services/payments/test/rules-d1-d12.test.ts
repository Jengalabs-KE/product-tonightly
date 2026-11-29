/**
 * One block per deposit rule in `plan/03`, section 9.3.
 */
import { describe, expect, it } from "vitest";
import { ApprovalError } from "../src/approvals.js";
import { PaymentRuleError, UNKNOWN_TEXT, buildSheet } from "../src/intents.js";
import { receiptHash } from "../src/hash.js";
import { evaluateSplitDeposit } from "../src/split-deposit.js";
import { STATUS_CHECK_OFFSETS_MS } from "../src/rules.js";
import { DAY, FRIEND, HOUR, MINUTE, ORGANISER, SECOND, harness, paidDeposit, paidPrompt, reconcile, user } from "./helpers.js";

describe("D1: we never hold customer money", () => {
  it("refuses a deposit, bill share or chip-in paid to a Tonightly account", async () => {
    const h = harness();
    for (const purpose of ["deposit", "bill_share", "chip_in"] as const) {
      await expect(
        h.payments.prepare(h.depositInput({ purpose, payee: { type: "tonightly_own_till", shortcode: "700700", registeredName: "Tonightly Ltd" } })),
      ).rejects.toThrow(/D1/);
    }
  });

  it("refuses a venue till that is really one of Tonightly's shortcodes", async () => {
    const h = harness({ rules: { tonightlyShortcodes: ["700700"] } });
    await expect(
      h.payments.prepare(h.depositInput({ payee: { type: "venue_own_till", shortcode: "700700", ownerId: "venue-1", registeredName: "Looks Like A Venue" } })),
    ).rejects.toThrow(/D1/);
    await expect(
      h.payments.prepare(
        h.depositInput({ payee: { type: "partner_sub_merchant", partner: "p", merchantRef: "700700", ownerId: "v", registeredName: "X" } }),
      ),
    ).rejects.toThrow(/D1/);
  });

  it("allows Tonightly's own till only for venue subscriptions", async () => {
    const h = harness();
    const own = { type: "tonightly_own_till" as const, shortcode: "700700", registeredName: "Tonightly Ltd" };
    const ok = await h.payments.prepare(h.depositInput({ purpose: "venue_subscription", payee: own, targetKind: "subscription" }));
    expect(ok.intent.payee.type).toBe("tonightly_own_till");
    await expect(h.payments.prepare(h.depositInput({ purpose: "venue_subscription" }))).rejects.toThrow(/D1/);
  });

  it("has no payee type for a person, and every prompt goes to the venue's till", async () => {
    const h = harness();
    const { intent } = await paidPrompt(h);
    expect(h.provider.prompts[0]!.payee.reference).toBe("600100");
    expect(intent.payee.type).toBe("partner_sub_merchant");
    await expect(
      // @ts-expect-error: there is no such payee type
      h.payments.prepare(h.depositInput({ payee: { type: "person", phone: "254700000002", registeredName: "Someone" } })),
    ).rejects.toThrow();
  });
});

describe("D2: the screen before the tap", () => {
  it("shows amount, payee name, what it is for, refund rule, fee and the phone", async () => {
    const h = harness();
    const { sheet } = await h.payments.prepare(h.depositInput());
    expect(sheet.amountText).toBe("KSh 3,000");
    expect(sheet.buttonLabel).toBe("Pay KSh 3,000");
    expect(sheet.payeeRegisteredName).toBe("Test Grill Ltd");
    expect(sheet.forText).toBe("Table deposit: Test Grill, 2026-12-07 at 18:00, 6 people");
    expect(sheet.refundRuleText).toContain("Cancel 24 hours or more before: a full refund.");
    expect(sheet.refundRuleText).toContain("Cancel 4 hours to 24 hours before: half back.");
    expect(sheet.refundRuleText).toContain("no refund");
    expect(sheet.refundRuleText).toContain("If the venue cancels or can't seat you within 30 minutes: all KSh 3,000 back.");
    expect(sheet.feeText).toBe("No fee for you. The venue pays Tonightly's fee.");
    expect(sheet.payerFeeShillings).toBe(0);
    expect(sheet.phoneMasked).toBe("+254 7•• ••• 001");
  });

  it("shows a partner's payer fee before the tap", async () => {
    const h = harness();
    const { sheet } = await h.payments.prepare(h.depositInput({ payerFeeShillings: 15 }));
    expect(sheet.feeText).toBe("Fee: KSh 15, shown here before you pay.");
  });

  it("stores the refund rule shown on the intent", async () => {
    const h = harness();
    const { intent, sheet } = await h.payments.prepare(h.depositInput());
    expect(h.store.getIntent(intent.id)!.refundRuleText).toBe(sheet.refundRuleText);
    expect(h.store.getIntent(intent.id)!.refundRule.bands).toEqual([
      { minHoursBefore: 24, percent: 100 },
      { minHoursBefore: 4, percent: 50 },
    ]);
  });
});

describe("D3: the tap creates an approval; nothing else can start a payment", () => {
  it("starts a payment with the payer's own tap", async () => {
    const h = harness();
    const { intent } = await paidPrompt(h);
    expect(intent.state).toBe("prompt_sent");
    expect(h.provider.prompts.length).toBe(1);
  });

  it("an agent, a timer, staff or the system cannot create an approval", () => {
    const h = harness();
    for (const actor of [
      { kind: "agent" as const, agent: "tilly" },
      { kind: "timer" as const, job: "payment_status_check" },
      { kind: "staff" as const, staffId: "staff-1" },
      { kind: "system" as const, reason: "retry" },
    ]) {
      expect(() => h.approvals.recordTap(actor, { action: "payment_start", target: "x", detailsShown: {} }, h.clock.now())).toThrow(ApprovalError);
    }
  });

  it("refuses without an approval, with someone else's, used twice, or after 10 minutes", async () => {
    const h = harness();
    const a = await h.payments.prepare(h.depositInput());
    expect((await h.payments.startPayment({ intentId: a.intent.id, approvalId: undefined, actor: user(ORGANISER) })).ok).toBe(false);

    const friendsTap = h.tap(FRIEND, a.intent.id, a.sheet);
    expect(await h.payments.startPayment({ intentId: a.intent.id, approvalId: friendsTap, actor: user(ORGANISER) })).toMatchObject({
      ok: false,
      refusal: "wrong_user",
    });

    const tap = h.tap(ORGANISER, a.intent.id, a.sheet);
    h.clock.advance(10 * MINUTE);
    expect(await h.payments.startPayment({ intentId: a.intent.id, approvalId: tap, actor: user(ORGANISER) })).toMatchObject({
      ok: false,
      refusal: "expired",
    });

    const b = await h.payments.prepare(h.depositInput({ targetId: "booking-2" }));
    const tapB = h.tap(ORGANISER, b.intent.id, b.sheet);
    expect((await h.payments.startPayment({ intentId: b.intent.id, approvalId: tapB, actor: user(ORGANISER) })).ok).toBe(true);
    expect(h.approvals.get(tapB)!.usedAt).toBeDefined();
    expect(h.provider.prompts.length).toBe(1);
  });

  it("an approval for one payment cannot start another", async () => {
    const h = harness();
    const a = await h.payments.prepare(h.depositInput());
    const b = await h.payments.prepare(h.depositInput({ targetId: "booking-2" }));
    const tapA = h.tap(ORGANISER, a.intent.id, a.sheet);
    expect(await h.payments.startPayment({ intentId: b.intent.id, approvalId: tapA, actor: user(ORGANISER) })).toMatchObject({
      ok: false,
      refusal: "wrong_target",
    });
  });

  it("refuses when the details changed after the tap", async () => {
    const h = harness();
    const a = await h.payments.prepare(h.depositInput());
    const doctored = { ...a.sheet, amountShillings: 300, amountText: "KSh 300", buttonLabel: "Pay KSh 300" };
    const tap = h.tap(ORGANISER, a.intent.id, doctored);
    expect(await h.payments.startPayment({ intentId: a.intent.id, approvalId: tap, actor: user(ORGANISER) })).toMatchObject({
      ok: false,
      refusal: "details_changed",
    });
  });

  it("the payer's tap only works when the payer is the one acting", async () => {
    const h = harness();
    const a = await h.payments.prepare(h.depositInput());
    const tap = h.tap(ORGANISER, a.intent.id, a.sheet);
    for (const actor of [
      { kind: "agent" as const, agent: "tilly" },
      { kind: "timer" as const, job: "x" },
      { kind: "staff" as const, staffId: "s" },
      { kind: "system" as const, reason: "r" },
    ]) {
      expect((await h.payments.startPayment({ intentId: a.intent.id, approvalId: tap, actor })).ok).toBe(false);
    }
    // The approval was not spent by those refusals.
    expect((await h.payments.startPayment({ intentId: a.intent.id, approvalId: tap, actor: user(ORGANISER) })).ok).toBe(true);
  });

  it("logs every start and every refusal in the hash-chained audit log", async () => {
    const h = harness();
    const a = await h.payments.prepare(h.depositInput());
    await h.payments.startPayment({ intentId: a.intent.id, approvalId: undefined, actor: { kind: "agent", agent: "tilly" } });
    const tap = h.tap(ORGANISER, a.intent.id, a.sheet);
    await h.payments.startPayment({ intentId: a.intent.id, approvalId: tap, actor: user(ORGANISER) });
    const rows = h.audit.all();
    expect(rows.map((r) => r.result)).toEqual(["refused:wrong_user", "prompt_sent"]);
    expect(rows[1]!.approvalId).toBe(tap);
    expect(JSON.stringify(rows)).not.toContain("254700000001");
  });
});

describe("D4: who pays", () => {
  it("at V1 the organiser pays the whole deposit", async () => {
    const h = harness();
    await expect(h.payments.prepare(h.depositInput({ payerUserId: FRIEND, payerPhoneRef: "phone-friend" }))).rejects.toThrow(/D4/);
  });

  it("splitting is behind a flag for later", async () => {
    const h = harness({ rules: { splitDeposits: true } });
    const p = await h.payments.prepare(h.depositInput({ payerUserId: FRIEND, payerPhoneRef: "phone-friend", amount: 1500 }));
    expect(p.intent.payerUserId).toBe(FRIEND);
  });

  it("a short split deposit asks the organiser to top up within 15 minutes, else refunds every share", () => {
    const deadline = new Date("2026-12-04T18:00:00Z");
    const state = { requiredShillings: 6000, paidShillings: 4500, deadline };
    expect(evaluateSplitDeposit(state, new Date(deadline.getTime() - 1))).toEqual({ action: "wait" });
    const ask = evaluateSplitDeposit(state, deadline);
    expect(ask).toEqual({ action: "ask_top_up", shortBy: 1500, topUpBy: new Date(deadline.getTime() + 15 * MINUTE) });
    const asked = { ...state, topUpAskedAt: deadline };
    expect(evaluateSplitDeposit(asked, new Date(deadline.getTime() + 14 * MINUTE)).action).toBe("waiting_for_top_up");
    expect(evaluateSplitDeposit(asked, new Date(deadline.getTime() + 15 * MINUTE))).toEqual({ action: "refund_all_and_release" });
    expect(evaluateSplitDeposit({ ...asked, paidShillings: 6000 }, new Date(deadline.getTime() + HOUR))).toEqual({ action: "complete" });
  });
});

describe("D5: one prompt at a time", () => {
  it("one open prompt per payer per deposit", async () => {
    const h = harness();
    await paidPrompt(h);
    const again = await h.payments.prepare(h.depositInput());
    const tap = h.tap(ORGANISER, again.intent.id, again.sheet);
    const res = await h.payments.startPayment({ intentId: again.intent.id, approvalId: tap, actor: user(ORGANISER) });
    expect(res).toMatchObject({ ok: false, refusal: "rule" });
    expect(res.ok ? "" : res.message).toMatch(/D5/);
    expect(h.provider.prompts.length).toBe(1);
  });

  it("at most 3 prompts per payer per deposit in 15 minutes", async () => {
    const h = harness();
    for (let i = 0; i < 3; i++) {
      const { checkout } = await paidPrompt(h);
      h.payments.handleCallback(h.provider.callbackFor(checkout, { status: "failed", resultCode: "1032", reason: "cancelled_by_user" }));
      h.clock.advance(MINUTE);
    }
    const fourth = await h.payments.prepare(h.depositInput()).catch((e) => e);
    // Three failures in a day also pause the payer (D10), so lift that to see D5 alone.
    expect(fourth).toBeInstanceOf(PaymentRuleError);
    h.payments.liftPause(ORGANISER, { kind: "staff", staffId: "s" });
    const p = await h.payments.prepare(h.depositInput());
    const tap = h.tap(ORGANISER, p.intent.id, p.sheet);
    const res = await h.payments.startPayment({ intentId: p.intent.id, approvalId: tap, actor: user(ORGANISER) });
    expect(res.ok ? "" : res.message).toMatch(/at most 3 prompts in 15 minutes/);
    h.clock.advance(13 * MINUTE);
    const p2 = await h.payments.prepare(h.depositInput());
    const tap2 = h.tap(ORGANISER, p2.intent.id, p2.sheet);
    expect((await h.payments.startPayment({ intentId: p2.intent.id, approvalId: tap2, actor: user(ORGANISER) })).ok).toBe(true);
  });

  it("a new prompt needs a new tap", async () => {
    const h = harness();
    const { prepared, checkout } = await paidPrompt(h);
    h.payments.handleCallback(h.provider.callbackFor(checkout, { status: "failed", resultCode: "2001", reason: "wrong_pin" }));
    const oldTap = h.store.getIntent(prepared.intent.id)!.approvalId;
    // Same intent again: refused (it is final). A new intent with the old tap: refused (wrong target).
    expect((await h.payments.startPayment({ intentId: prepared.intent.id, approvalId: oldTap, actor: user(ORGANISER) })).ok).toBe(false);
    const retry = await h.payments.prepare(h.depositInput());
    expect((await h.payments.startPayment({ intentId: retry.intent.id, approvalId: oldTap, actor: user(ORGANISER) })).ok).toBe(false);
    const newTap = h.tap(ORGANISER, retry.intent.id, retry.sheet);
    expect((await h.payments.startPayment({ intentId: retry.intent.id, approvalId: newTap, actor: user(ORGANISER) })).ok).toBe(true);
  });

  it("the store holds one prompt_sent per payer and target even if the check is skipped", async () => {
    const h = harness();
    const { intent } = await paidPrompt(h);
    const other = await h.payments.prepare(h.depositInput());
    const forced = { ...h.store.getIntent(other.intent.id)!, state: "prompt_sent" as const };
    expect(() => h.store.updateIntent(forced)).toThrow(/already open/);
    expect(intent.state).toBe("prompt_sent");
  });
});

describe("D6: waiting for the result", () => {
  it("queries at 30, 60 and 120 seconds, then every 5 minutes for 30 minutes", async () => {
    const h = harness();
    const { started } = await paidPrompt(h);
    const offsets = (started.ok ? started.statusChecksAt : []).map((d) => (d.getTime() - h.clock.t) / SECOND);
    expect(offsets).toEqual([30, 60, 120, 420, 720, 1020, 1320, 1620, 1920]);
    expect(STATUS_CHECK_OFFSETS_MS.at(-1)).toBe(120 * SECOND + 30 * MINUTE);
  });

  it("tells the payer to check the phone for 90 seconds, then that we are checking", async () => {
    const h = harness();
    const { intent } = await paidPrompt(h);
    expect(h.payments.displayStatus(intent.id).text).toBe("Check your phone and enter your M-Pesa PIN.");
    h.clock.advance(90 * SECOND);
    expect(h.payments.displayStatus(intent.id).text).toBe(UNKNOWN_TEXT);
  });

  it("settles from a status query when no callback comes", async () => {
    const h = harness();
    const { intent, checkout } = await paidPrompt(h);
    h.clock.advance(30 * SECOND);
    await h.payments.runStatusCheck(intent.id);
    expect(h.store.getIntent(intent.id)!.state).toBe("prompt_sent");
    h.provider.setStatus(checkout, { status: "succeeded", resultCode: "0" });
    h.clock.advance(30 * SECOND);
    const after = await h.payments.runStatusCheck(intent.id);
    expect(after!.state).toBe("succeeded");
  });

  it("goes to unknown after the last check, and the app says not to pay again", async () => {
    const h = harness();
    const { intent } = await paidPrompt(h);
    for (const offset of STATUS_CHECK_OFFSETS_MS) {
      h.clock.t = intent.promptSentAt!.getTime() + offset;
      await h.payments.runStatusCheck(intent.id);
    }
    expect(h.store.getIntent(intent.id)!.state).toBe("unknown");
    expect(h.payments.displayStatus(intent.id)).toMatchObject({ text: "We're checking with M-Pesa. Please don't pay again yet.", canTryAgain: false });
    expect(h.store.peekOutbox().some((m) => m.type === "payment_unknown")).toBe(true);
    // And no new prompt for the same deposit while unknown.
    const again = await h.payments.prepare(h.depositInput());
    const tap = h.tap(ORGANISER, again.intent.id, again.sheet);
    const res = await h.payments.startPayment({ intentId: again.intent.id, approvalId: tap, actor: user(ORGANISER) });
    expect(res.ok ? "" : res.message).toMatch(/don't pay again/);
  });

  it("a status query that errors counts as still waiting", async () => {
    const h = harness();
    const { intent } = await paidPrompt(h);
    h.provider.queryStatus = async () => {
      throw new Error("network");
    };
    h.clock.advance(30 * SECOND);
    expect((await h.payments.runStatusCheck(intent.id))!.state).toBe("prompt_sent");
  });
});

describe("D7: results", () => {
  it("success: succeeded, a receipt in the app, the venue told", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h);
    expect(intent.state).toBe("succeeded");
    const types = h.store.peekOutbox().map((m) => m.type);
    expect(types).toContain("receipt_ready");
    expect(types).toContain("venue_told_paid");
    expect(h.payments.displayStatus(intent.id).text).toBe("Paid KSh 3,000 to Test Grill Ltd.");
  });

  it.each([
    ["cancelled_by_user", "You cancelled the M-Pesa prompt."],
    ["wrong_pin", "The M-Pesa PIN was not right."],
    ["insufficient_funds", "There was not enough money in M-Pesa."],
    ["unreachable", "We could not reach your phone."],
    ["timed_out", "The M-Pesa prompt timed out."],
  ] as const)("%s: failed with a plain reason and Try again", async (reason, text) => {
    const h = harness();
    const { intent, checkout } = await paidPrompt(h);
    h.payments.handleCallback(h.provider.callbackFor(checkout, { status: "failed", resultCode: "x", reason }));
    expect(h.store.getIntent(intent.id)!.state).toBe("failed");
    expect(h.payments.displayStatus(intent.id)).toEqual({ state: "failed", text, canTryAgain: true });
    expect(h.store.peekOutbox()).toContainEqual({ type: "payment_failed", intentId: intent.id, reason, text, tryAgain: true });
  });

  it("a prompt the provider refuses outright is failed too", async () => {
    const h = harness();
    h.provider.nextPrompt = { refuse: "provider_error", code: "400.002.02" };
    const p = await h.payments.prepare(h.depositInput());
    const tap = h.tap(ORGANISER, p.intent.id, p.sheet);
    const res = await h.payments.startPayment({ intentId: p.intent.id, approvalId: tap, actor: user(ORGANISER) });
    expect(res).toMatchObject({ ok: false, refusal: "provider_refused" });
    expect(h.store.getIntent(p.intent.id)!.state).toBe("failed");
  });
});

describe("D8: exactly once", () => {
  it("the intent ID is the idempotency key and the account reference is derived from it", async () => {
    const h = harness();
    const { intent } = await paidPrompt(h);
    expect(intent.idempotencyKey).toBe(intent.id);
    expect(intent.accountReference).toMatch(/^TN[0-9A-F]{10}$/);
    expect(h.provider.prompts[0]!.accountReference).toBe(intent.accountReference);
  });

  it("a repeated or late callback on a final intent changes nothing", async () => {
    const h = harness();
    const { intent, checkout } = await paidDeposit(h);
    const before = h.store.getIntent(intent.id)!;
    h.payments.handleCallback(h.provider.callbackFor(checkout, { status: "succeeded", resultCode: "0", amount: 3000, receiptCode: "OTHER" }));
    h.payments.handleCallback(h.provider.callbackFor(checkout, { status: "failed", resultCode: "1032", reason: "cancelled_by_user" }));
    // Nothing about the payment changes. The contradicting "not paid" leaves a flag for ops (review 30 Nov).
    expect(h.store.getIntent(intent.id)).toEqual({ ...before, opsFlag: "not_paid_after_final" });
    expect(h.store.listEvents(intent.id).filter((e) => e.kind === "duplicate_callback").length).toBe(2);
    expect(h.store.peekOutbox().filter((m) => m.type === "receipt_ready").length).toBe(1);
  });

  it("a callback is matched by checkout request ID; a stranger's is ignored and flagged", async () => {
    const h = harness();
    await paidPrompt(h);
    const res = h.payments.handleCallback(h.provider.callbackFor("ws_CO_never_sent", { status: "succeeded", resultCode: "0", amount: 3000 }));
    expect(res.httpStatus).toBe(200);
    expect(h.store.peekOutbox().some((m) => m.type === "ops_alert")).toBe(true);
  });

  it("the callback route checks the source and the secret path", async () => {
    const h = harness();
    const { intent, checkout } = await paidPrompt(h);
    const cb = h.provider.callbackFor(checkout, { status: "succeeded", resultCode: "0", amount: 3000, receiptCode: "R1" });
    expect(h.payments.handleCallback({ ...cb, sourceIp: "203.0.113.9" }).httpStatus).toBe(403);
    expect(h.payments.handleCallback({ ...cb, path: "/callbacks/mock/guess" }).httpStatus).toBe(403);
    expect(h.store.getIntent(intent.id)!.state).toBe("prompt_sent");
  });

  it("a callback with a different merchant request ID is not trusted", async () => {
    const h = harness();
    const { intent, checkout } = await paidPrompt(h);
    h.payments.handleCallback(h.provider.callbackFor(checkout, { status: "succeeded", resultCode: "0", amount: 3000 }, "mr_forged"));
    expect(h.store.getIntent(intent.id)!.state).toBe("prompt_sent");
  });

  it("a paid amount that is not what we asked for is never shown as paid", async () => {
    const h = harness();
    const { intent, checkout } = await paidPrompt(h);
    h.payments.handleCallback(h.provider.callbackFor(checkout, { status: "succeeded", resultCode: "0", amount: 30, receiptCode: "R1" }));
    expect(h.store.getIntent(intent.id)!.state).toBe("unknown");
    expect(h.store.getIntent(intent.id)!.opsFlag).toBe("amount_mismatch");
    expect(h.payments.isDepositPaid("booking-1")).toBe(false);
  });

  it("amounts are whole shillings", async () => {
    const h = harness();
    for (const amount of [0, -100, 2999.5, Number.NaN]) {
      await expect(h.payments.prepare(h.depositInput({ amount }))).rejects.toThrow();
    }
  });

  it("checkout request IDs are unique in the store", async () => {
    const h = harness();
    const a = await paidPrompt(h);
    const b = await h.payments.prepare(h.depositInput({ targetId: "booking-2" }));
    expect(() => h.store.updateIntent({ ...h.store.getIntent(b.intent.id)!, checkoutRequestId: a.checkout })).toThrow(/already used/);
  });
});

describe("D9: what we store", () => {
  it("keeps amount, payee, state, references and a hash of the receipt; never PIN, message text, balance or phone", async () => {
    const h = harness();
    const { intent } = await paidDeposit(h, {}, "SBX7RT61SV");
    expect(intent.receiptHash).toBe(receiptHash("SBX7RT61SV", "test-receipt-key"));
    const everything = h.store.dump() + JSON.stringify(h.audit.all());
    expect(everything).not.toContain("SBX7RT61SV");
    expect(everything).not.toContain("254700000001");
    expect(everything).not.toMatch(/balance/i);
    expect(everything).not.toMatch(/pin"/i);
    expect(intent.amount).toBe(3000);
    expect(intent.checkoutRequestId).toBeDefined();
    expect(intent.merchantRequestId).toBeDefined();
  });

  it("the receipt hash is keyed, so codes cannot be guessed from the table alone", () => {
    expect(receiptHash("SBX7RT61SV", "k1")).not.toBe(receiptHash("SBX7RT61SV", "k2"));
    expect(receiptHash(" sbx7rt61sv ", "k1")).toBe(receiptHash("SBX7RT61SV", "k1"));
  });

  it("the payer's phone is looked up for each call and kept only as a reference", async () => {
    const h = harness();
    const { intent } = await paidPrompt(h);
    expect(intent.payerPhoneRef).toBe("phone-organiser");
    expect(buildSheet(intent, "254700000001").phoneMasked).toBe("+254 7•• ••• 001");
  });
});

describe("D10: limits", () => {
  it("per payment: KSh 20,000 at V1 launch", async () => {
    const h = harness();
    await expect(h.payments.prepare(h.depositInput({ amount: 20_001 }))).rejects.toThrow(/D10/);
    expect((await h.payments.prepare(h.depositInput({ amount: 20_000 }))).intent.amount).toBe(20_000);
  });

  it("accounts under 7 days old: KSh 5,000", async () => {
    const h = harness();
    h.accountCreated.set(ORGANISER, new Date(h.clock.t - 6 * DAY));
    await expect(h.payments.prepare(h.depositInput({ amount: 5_001 }))).rejects.toThrow(/7 days/);
    expect((await h.payments.prepare(h.depositInput({ amount: 5_000 }))).intent.amount).toBe(5_000);
    h.accountCreated.set(ORGANISER, new Date(h.clock.t - 7 * DAY));
    expect((await h.payments.prepare(h.depositInput({ amount: 5_001 }))).intent.amount).toBe(5_001);
  });

  it("three failed payments in a day: paused, with a note to support", async () => {
    const h = harness();
    for (let i = 0; i < 3; i++) {
      const { checkout } = await paidPrompt(h, { targetId: `booking-${i}` });
      h.payments.handleCallback(h.provider.callbackFor(checkout, { status: "failed", resultCode: "1", reason: "insufficient_funds" }));
    }
    expect(h.store.getPause(ORGANISER)).toBeDefined();
    expect(h.store.peekOutbox()).toContainEqual({ type: "support_note", userId: ORGANISER, issue: "payments paused after three failed payments today" });
    await expect(h.payments.prepare(h.depositInput({ targetId: "booking-9" }))).rejects.toThrow(/paused/);
    expect(() => h.payments.liftPause(ORGANISER, user(ORGANISER))).toThrow();
    h.payments.liftPause(ORGANISER, { kind: "staff", staffId: "s" });
    expect((await h.payments.prepare(h.depositInput({ targetId: "booking-9" }))).intent.state).toBe("created");
  });

  it("failures on different Nairobi days do not add up", async () => {
    const h = harness();
    for (let i = 0; i < 3; i++) {
      const { checkout } = await paidPrompt(h, { targetId: `booking-${i}` });
      h.payments.handleCallback(h.provider.callbackFor(checkout, { status: "failed", resultCode: "1", reason: "insufficient_funds" }));
      h.clock.advance(DAY);
    }
    expect(h.store.getPause(ORGANISER)).toBeUndefined();
  });

  it("a pause also stops a prompt from an intent prepared before it", async () => {
    const h = harness();
    const waiting = await h.payments.prepare(h.depositInput({ targetId: "booking-x" }));
    const tap = h.tap(ORGANISER, waiting.intent.id, waiting.sheet);
    h.store.setPause({ userId: ORGANISER, since: h.clock.now(), reason: "three_failures_in_a_day" });
    const res = await h.payments.startPayment({ intentId: waiting.intent.id, approvalId: tap, actor: user(ORGANISER) });
    expect(res).toMatchObject({ ok: false, refusal: "rule" });
  });
});

describe("D11: fees", () => {
  it("the 3% fee is charged to the venue, not added to the guest's amount", async () => {
    const h = harness();
    const { intent } = await paidPrompt(h);
    expect(intent.venueFeeShillings).toBe(90);
    expect(intent.amount).toBe(3000);
    expect(h.provider.prompts[0]!.amount).toBe(3000);
  });

  it("rounds the fee half up to a whole shilling", async () => {
    const h = harness();
    expect((await h.payments.prepare(h.depositInput({ amount: 1050 }))).intent.venueFeeShillings).toBe(32); // 31.5
    expect((await h.payments.prepare(h.depositInput({ amount: 1049, targetId: "b2" }))).intent.venueFeeShillings).toBe(31);
  });
});

describe("D12: reconciliation", () => {
  it("checks every non-final intent each night and settles what the provider knows", async () => {
    const h = harness();
    const a = await paidPrompt(h, { targetId: "booking-a" });
    const b = await paidPrompt(h, { targetId: "booking-b" });
    const c = await paidPrompt(h, { targetId: "booking-c" });
    h.provider.setStatus(a.checkout, { status: "succeeded", resultCode: "0" });
    h.provider.setStatus(b.checkout, { status: "failed", resultCode: "1032", reason: "cancelled_by_user" });
    h.clock.advance(8 * HOUR);
    const report = await reconcile(h);
    expect(report).toMatchObject({ checked: 3, resolved: 2, stillUnknown: 1 });
    expect(h.store.getIntent(a.intent.id)!.state).toBe("succeeded");
    expect(h.store.getIntent(b.intent.id)!.state).toBe("failed");
    expect(h.store.getIntent(c.intent.id)!.state).toBe("unknown");
    expect(h.store.peekOutbox()).toContainEqual({ type: "ops_alert", intentId: c.intent.id, issue: "payment still unknown after nightly reconciliation" });
    // A success known only from a query has no receipt code yet: ops matches it on the statement.
    expect(report.mismatches).toBe(1);
  });

  it("no booking shows deposit paid on unknown", async () => {
    const h = harness();
    const { intent } = await paidPrompt(h);
    for (const offset of STATUS_CHECK_OFFSETS_MS) {
      h.clock.t = intent.promptSentAt!.getTime() + offset;
      await h.payments.runStatusCheck(intent.id);
    }
    expect(h.store.getIntent(intent.id)!.state).toBe("unknown");
    expect(h.payments.isDepositPaid("booking-1")).toBe(false);
    // Reconciliation finds it paid: now it shows.
    h.provider.setStatus(intent.checkoutRequestId!, { status: "succeeded", resultCode: "0" });
    await reconcile(h);
    expect(h.payments.isDepositPaid("booking-1")).toBe(true);
  });

  it("expires prepared payments nobody tapped and purges old transaction references", async () => {
    const h = harness();
    const untapped = await h.payments.prepare(h.depositInput({ targetId: "booking-u" }));
    const paid = await paidDeposit(h);
    expect(h.vault.has(paid.intent.id)).toBe(true);
    h.clock.advance(31 * DAY);
    const report = await reconcile(h);
    expect(report.untappedExpired).toBe(1);
    expect(h.store.getIntent(untapped.intent.id)!.state).toBe("timed_out");
    expect(report.vaultPurged).toBe(1);
    expect(h.vault.has(paid.intent.id)).toBe(false);
  });

  it("never sends a prompt", async () => {
    const h = harness();
    await h.payments.prepare(h.depositInput());
    await paidPrompt(h, { targetId: "booking-2" });
    const before = h.provider.prompts.length;
    await reconcile(h);
    expect(h.provider.prompts.length).toBe(before);
  });
});

describe("Review fixes", () => {
  it("a provider error while sending the prompt leaves the payment unknown, never retried blindly", async () => {
    const h = harness();
    h.provider.startPrompt = async () => {
      throw new Error("socket hang up");
    };
    const p = await h.payments.prepare(h.depositInput());
    const tap = h.tap(ORGANISER, p.intent.id, p.sheet);
    const res = await h.payments.startPayment({ intentId: p.intent.id, approvalId: tap, actor: user(ORGANISER) });
    expect(res.ok).toBe(false);
    expect(h.store.getIntent(p.intent.id)).toMatchObject({ state: "unknown", opsFlag: "start_error" });
    expect(h.payments.isDepositPaid("booking-1")).toBe(false);
    const again = await h.payments.prepare(h.depositInput());
    const tap2 = h.tap(ORGANISER, again.intent.id, again.sheet);
    const second = await h.payments.startPayment({ intentId: again.intent.id, approvalId: tap2, actor: user(ORGANISER) });
    expect(second.ok ? "" : second.message).toMatch(/don't pay again/);
    const report = await reconcile(h);
    expect(report.stillUnknown).toBe(1);
  });

  it("after an amount mismatch, a later callback or reconciliation does not mark it paid", async () => {
    const h = harness();
    const { intent, checkout } = await paidPrompt(h);
    h.payments.handleCallback(h.provider.callbackFor(checkout, { status: "succeeded", resultCode: "0", amount: 30, receiptCode: "R1" }));
    h.payments.handleCallback(h.provider.callbackFor(checkout, { status: "succeeded", resultCode: "0", amount: 3000, receiptCode: "R2" }));
    h.provider.setStatus(checkout, { status: "succeeded", resultCode: "0" });
    const report = await reconcile(h);
    expect(report.mismatches).toBeGreaterThanOrEqual(1);
    expect(h.store.getIntent(intent.id)!.state).toBe("unknown");
    expect(h.payments.isDepositPaid("booking-1")).toBe(false);
  });
});
