import { describe, expect, it } from "vitest";
import { personSeed, TONIGHTLY_WHATSAPP, VENUE_REPLIES } from "@tonightly/fixtures";
import {
  BudgetExceededError,
  FakeClock,
  OptedOutError,
  OutsideWindowError,
  PaymentRuleError,
  ProviderDownError,
  RealNumberError,
  UnknownTemplateError,
  UnrecordedCallError,
  createFakes,
  type StkCallback,
  type WaEvent,
} from "../fakes/index.js";

const user = (key: string, f: ReturnType<typeof createFakes>) => f.world.tables.users.find((u) => u.fixture_key === `person:${key}`)!.phone;

describe("FakeClock", () => {
  it("runs jobs in time order as it moves", () => {
    const c = new FakeClock();
    const seen: string[] = [];
    c.after(2_000, () => seen.push("b"));
    c.after(1_000, () => seen.push("a"));
    c.after(5_000, () => seen.push("c"));
    c.advance(2_500);
    expect(seen).toEqual(["a", "b"]);
    expect(c.pending()).toBe(1);
    c.advance(10_000);
    expect(seen).toEqual(["a", "b", "c"]);
  });
});

describe("FakeSms", () => {
  it("delivers sign-in codes to fake numbers only", async () => {
    const f = createFakes();
    const phone = user("amani", f);
    await f.sms.send({ to: phone, body: "Your Tonightly code is 482913" });
    expect(f.sms.lastCode(phone)).toBe("482913");
    await expect(f.sms.send({ to: "+15555550100", body: "x" })).rejects.toBeInstanceOf(RealNumberError);
  });

  it("can fail the next send", async () => {
    const f = createFakes();
    f.sms.failNext();
    const phone = user("wanjiru", f);
    expect((await f.sms.send({ to: phone, body: "Code 1111" })).status).toBe("failed");
    expect(f.sms.lastCode(phone)).toBeUndefined();
  });
});

describe("FakeWhatsApp", () => {
  it("allows free text only inside the 24-hour window", async () => {
    const f = createFakes();
    const phone = user("otieno", f);
    await expect(f.whatsapp.sendText({ to: phone, text: "Hi" })).rejects.toBeInstanceOf(OutsideWindowError);
    f.whatsapp.receive({ from: phone, text: "Start a plan" });
    await f.whatsapp.sendText({ to: phone, text: "Sure. What's the occasion?" });
    f.clock.advanceMinutes(24 * 60 + 1);
    await expect(f.whatsapp.sendText({ to: phone, text: "Still there?" })).rejects.toBeInstanceOf(OutsideWindowError);
    await f.whatsapp.sendTemplate({ to: phone, template: "plan_reminder_v1", params: { plan: "Friday dinner", time: "7:30pm" } });
    await expect(f.whatsapp.sendTemplate({ to: phone, template: "not_approved" })).rejects.toBeInstanceOf(UnknownTemplateError);
  });

  it("sends status updates as events", async () => {
    const f = createFakes();
    const events: WaEvent[] = [];
    f.whatsapp.onEvent((e) => events.push(e));
    const phone = user("farah", f);
    await f.whatsapp.sendTemplate({ to: phone, template: "plan_invite_v1", params: { organiser: "Amani", plan: "Dinner" } });
    f.clock.advanceMinutes(2);
    expect(events.filter((e) => e.kind === "status").map((e) => (e as { status: string }).status)).toEqual(["sent", "delivered", "read"]);
  });

  it("stops after STOP", async () => {
    const f = createFakes();
    const phone = user("juma", f);
    f.whatsapp.receive({ from: phone, text: "STOP" });
    expect(f.whatsapp.isOptedOut(phone)).toBe(true);
    await expect(f.whatsapp.sendTemplate({ to: phone, template: "plan_reminder_v1" })).rejects.toBeInstanceOf(OptedOutError);
  });

  it("plays each scripted venue's behaviour on the clock", async () => {
    const f = createFakes();
    const quick = f.world.fake_venues.find((v) => v.behaviour === "quick_confirm")!;
    const silent = f.world.fake_venues.find((v) => v.behaviour === "silent")!;
    const counter = f.world.fake_venues.find((v) => v.behaviour === "counter_offer")!;
    for (const v of [quick, silent, counter]) {
      await f.whatsapp.sendTemplate({ to: v.whatsapp_number, template: "booking_request_v1", params: { venue: v.name, party_size: "6", date: "Fri 5 Feb", time: "7:30pm", name: "Amani" } });
    }
    f.clock.advanceMinutes(2);
    expect(f.whatsapp.conversation(quick.whatsapp_number).filter((m) => m.direction === "in")).toHaveLength(0);
    f.clock.advanceMinutes(10);
    expect(f.whatsapp.conversation(quick.whatsapp_number).at(-1)!.text).toBe(VENUE_REPLIES.find((r) => r.id === "confirm-plain")!.text);
    expect(f.whatsapp.conversation(counter.whatsapp_number).at(-1)!.text).toMatch(/8:45/);
    f.clock.advanceMinutes(60);
    expect(f.whatsapp.conversation(silent.whatsapp_number).filter((m) => m.direction === "in")).toHaveLength(0);
  });

  it("marks a venue that answers STOP as opted out", async () => {
    const f = createFakes();
    const v = f.world.fake_venues.find((x) => x.behaviour === "opts_out")!;
    await f.whatsapp.sendTemplate({ to: v.whatsapp_number, template: "booking_request_v1" });
    f.clock.advanceMinutes(5);
    expect(f.whatsapp.isOptedOut(v.whatsapp_number)).toBe(true);
  });

  it("uses the fixture Tonightly number", () => {
    expect(createFakes().whatsapp.number).toBe(TONIGHTLY_WHATSAPP);
  });
});

describe("FakeModel", () => {
  it("answers venue replies from the fixture recordings", async () => {
    const f = createFakes();
    for (const r of VENUE_REPLIES) {
      const res = await f.model.complete<{ class: string }>({ task: "booking.read_reply", tier: "small", input: { reply: r.text, request: "table for 6 at 19:30" } });
      expect(res.output.class, r.id).toBe(r.expected.class);
      expect(res.recorded).toBe(true);
    }
  });

  it("answers poster extraction from the fixture recordings", async () => {
    const f = createFakes();
    const p = f.world.posters[0]!;
    const res = await f.model.complete({ task: "poster.extract", tier: "medium", input: { file: p.file } });
    expect(res.output).toEqual(p.expected);
  });

  it("refuses unrecorded calls, and plays provider down and the budget breaker", async () => {
    const f = createFakes();
    await expect(f.model.complete({ task: "nope", tier: "small", input: "hi" })).rejects.toBeInstanceOf(UnrecordedCallError);
    f.model.setDown(true);
    await expect(f.model.complete({ task: "scope.guard", tier: "small", input: "hi" })).rejects.toBeInstanceOf(ProviderDownError);
    f.model.setDown(false);
    const first = await f.model.complete({ task: "scope.guard", tier: "large", input: "What's the weather tomorrow?" });
    expect(first.output).toMatchObject({ in_scope: false });
    f.model.setBudget(first.costMicroUsd);
    await expect(f.model.complete({ task: "scope.guard", tier: "large", input: "Plan Friday" })).rejects.toBeInstanceOf(BudgetExceededError);
    f.model.resetDay();
    expect((await f.model.complete({ task: "scope.guard", tier: "small", input: "Plan Friday" })).output).toEqual({ in_scope: true });
  });
});

describe("FakeMpesa", () => {
  const till = "000001";

  it("pays, then calls back with a receipt", async () => {
    const f = createFakes();
    const got: StkCallback[] = [];
    f.mpesa.onCallback((c) => got.push(c));
    const phone = user("mwangi", f);
    const a = await f.mpesa.stkPush({ phone, amountKes: 4_000, till, accountRef: "TNL-TEST", description: "Deposit", idempotencyKey: "k1" });
    expect((await f.mpesa.query(a.checkoutRequestId)).resultCode).toBeNull();
    f.clock.advance(30_000);
    expect(got).toHaveLength(1);
    expect(got[0]!.resultCode).toBe(0);
    expect(got[0]!.receipt).toMatch(/^FXR[0-9A-F]{7}$/);
    expect(f.mpesa.paidTo(till)).toBe(4_000);
    await f.mpesa.refund(a.checkoutRequestId);
    expect(f.mpesa.paidTo(till)).toBe(0);
    await expect(f.mpesa.refund(a.checkoutRequestId)).rejects.toBeInstanceOf(PaymentRuleError);
  });

  it("never sends a second prompt for the same idempotency key", async () => {
    const f = createFakes();
    const phone = user("kamau", f);
    const input = { phone, amountKes: 1_000, till, accountRef: "TNL-A", description: "Share", idempotencyKey: "same" };
    const a = await f.mpesa.stkPush(input);
    const b = await f.mpesa.stkPush(input);
    expect(b.checkoutRequestId).toBe(a.checkoutRequestId);
    expect(f.mpesa.prompts).toHaveLength(1);
    await expect(f.mpesa.stkPush({ ...input, idempotencyKey: "other" })).rejects.toBeInstanceOf(PaymentRuleError);
  });

  it("plays cancel, timeout and a lost callback", async () => {
    const f = createFakes();
    const got: StkCallback[] = [];
    f.mpesa.onCallback((c) => got.push(c));
    const [p1, p2, p3] = [user("baraka", f), user("zawadi", f), user("halima", f)];
    f.mpesa.setOutcome(p1, "cancelled");
    f.mpesa.setOutcome(p2, "timeout");
    f.mpesa.setOutcome(p3, "callback_lost");
    const a = await f.mpesa.stkPush({ phone: p1, amountKes: 500, till, accountRef: "x", description: "x", idempotencyKey: "a" });
    const b = await f.mpesa.stkPush({ phone: p2, amountKes: 500, till, accountRef: "x", description: "x", idempotencyKey: "b" });
    const c = await f.mpesa.stkPush({ phone: p3, amountKes: 500, till, accountRef: "x", description: "x", idempotencyKey: "c" });
    f.clock.advanceMinutes(2);
    expect(got.map((x) => x.resultCode)).toEqual([1032]);
    expect((await f.mpesa.query(a.checkoutRequestId)).resultCode).toBe(1032);
    expect((await f.mpesa.query(b.checkoutRequestId)).resultCode).toBe(1037);
    expect((await f.mpesa.query(c.checkoutRequestId)).resultCode).toBe(0);
  });

  it("refuses real numbers, real tills and bad amounts", async () => {
    const f = createFakes();
    const phone = user("amani", f);
    await expect(f.mpesa.stkPush({ phone: "+15555550100", amountKes: 10, till, accountRef: "x", description: "x", idempotencyKey: "r1" })).rejects.toBeInstanceOf(RealNumberError);
    await expect(f.mpesa.stkPush({ phone, amountKes: 10, till: "not-a-fake-till", accountRef: "x", description: "x", idempotencyKey: "r2" })).rejects.toBeInstanceOf(RealNumberError);
    await expect(f.mpesa.stkPush({ phone, amountKes: 10.5, till, accountRef: "x", description: "x", idempotencyKey: "r3" })).rejects.toBeInstanceOf(PaymentRuleError);
  });
});

describe("fixtures reach the fakes", () => {
  it("gives every person a number the fakes accept", async () => {
    const f = createFakes();
    for (const u of f.world.tables.users) await f.sms.send({ to: u.phone, body: "Code 1234" });
    expect(f.sms.sent).toHaveLength(30);
    expect(personSeed("tumaini").born > "2009").toBe(true);
  });
});
