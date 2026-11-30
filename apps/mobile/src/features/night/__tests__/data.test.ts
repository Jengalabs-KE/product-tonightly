import { describe, expect, it } from "vitest";
import { memoryKv } from "@/src/shell/kv.web";
import { localSquareUps, SquareUpRefused, type NewSquareUp } from "../data/squareUp";
import { sandboxStk, waitingWords, type PaySheet } from "../data/stk";
import { fakeDevice } from "../data/device";
import { retryHomeSafe, startHomeSafeRetries, stopHomeSafeRetries, tellCrew } from "../data/homeSafeTell";
import { forgetNightData, loadCard, loadContact, loadHomeSafe, nightKeys, saveCard, saveContact, saveHomeSafe, sweepNight } from "../data/store";
import { CARD_VERSION, type NightCard } from "../logic/card";

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const B = "aaaaaaaa-0000-4000-8000-000000000002";
const C = "aaaaaaaa-0000-4000-8000-000000000003";
const PLAN = "bbbbbbbb-0000-4000-8000-000000000001";

const card = (myId: string, over: Partial<NightCard> = {}): NightCard => ({
  v: CARD_VERSION, planId: PLAN, title: "Dinner", kind: "plan", status: "booked", tz: "Africa/Nairobi", planDate: "2026-12-05", startMin: 1200, endMin: 1380, timeFrom: "booking",
  venue: null, booking: null, people: [], myId, myState: "in", organiserName: null, savedAt: 1, decision: null, ...over,
});

describe("kept on the phone", () => {
  it("keeps the card per account and opens it offline until a week after the night", async () => {
    const kv = memoryKv();
    await saveCard(kv, card(A));
    expect((await loadCard(kv, A, PLAN, Date.parse("2026-12-06T00:00:00Z")))?.title).toBe("Dinner");
    expect(await loadCard(kv, B, PLAN, Date.parse("2026-12-06T00:00:00Z"))).toBeNull();
    expect(await loadCard(kv, A, PLAN, Date.parse("2026-12-14T00:00:00Z"))).toBeNull();
    expect(kv.data[nightKeys.card(A, PLAN)]).toBeUndefined(); // dropped once stale
  });

  it("forgets everything for an account at sign-out, and only that account", async () => {
    const kv = memoryKv();
    await saveCard(kv, card(A));
    await saveCard(kv, card(B));
    await saveHomeSafe(kv, A, PLAN, { on: true, at: 5, homeAt: null, snoozedAt: null, told: false });
    await saveContact(kv, A, { name: "Mum", phone: "+254000345678" });
    const su = localSquareUps({ kv });
    await su.create(PLAN, A, [A, B], newSu(A, [A, B]));
    const device = fakeDevice();
    device.alerts.set(PLAN, [1, 2]);
    await forgetNightData(kv, A, device);
    expect(device.alerts.has(PLAN)).toBe(false); // the next person on the phone gets no "Home safe?" for this plan
    expect(Object.keys(kv.data).filter((k) => k.includes(A))).toEqual([]);
    expect(await loadCard(kv, B, PLAN, 0)).not.toBeNull();
    expect(await loadContact(kv, A)).toBeNull();
    expect((await loadHomeSafe(kv, A, PLAN)).on).toBe(false);
  });

  it("clears cards a week after their night without waiting for them to be opened", async () => {
    const kv = memoryKv();
    await saveCard(kv, card(A));
    await saveHomeSafe(kv, A, PLAN, { on: true, at: 5, homeAt: null, snoozedAt: null, told: false });
    await sweepNight(kv, A, Date.parse("2026-12-14T00:00:00Z"));
    expect(Object.keys(kv.data).filter((k) => k.includes(A))).toEqual([]);
  });

  it("refuses a stored contact that isn't a phone number", async () => {
    const kv = memoryKv({ [nightKeys.contact(A)]: JSON.stringify({ name: "x", phone: "javascript:alert(1)" }) });
    expect(await loadContact(kv, A)).toBeNull();
  });
});

function newSu(collector: string, members: string[], over: Partial<NewSquareUp> = {}): NewSquareUp {
  return {
    collectorName: "Wanjiru",
    names: { [A]: "Wanjiru", [B]: "Otieno", [C]: "Achieng" },
    venue: "Saffron Yard",
    payTo: { kind: "mpesa", number: "+254000345678" },
    draft: { mode: "even", total: "9,000", tip: 0, members: [collector, ...members.filter((m) => m !== collector)], fixed: {}, items: [] },
    ...over,
  };
}

describe("Square up rules (every port keeps them)", () => {
  it("the collector's own part is settled; the rest owe B23's amounts", async () => {
    const port = localSquareUps({ kv: memoryKv(), shared: true });
    const su = await port.create(PLAN, A, [A, B, C], newSu(A, [A, B, C]));
    expect(su.shares.map((s) => [s.memberId, s.amount, s.state])).toEqual([[A, 3000, "confirmed"], [B, 3000, "owed"], [C, 3000, "owed"]]);
    await expect(port.create(PLAN, B, [A, B, C], newSu(B, [A, B, C]))).rejects.toThrow("already a Square up");
  });

  it("only people in the plan, with a number to pay, can start one", async () => {
    const port = localSquareUps({ kv: memoryKv(), shared: true });
    await expect(port.create(PLAN, C, [A, B], newSu(C, [A, B, C]))).rejects.toBeInstanceOf(SquareUpRefused);
    await expect(port.create(PLAN, A, [A, B], newSu(A, [A, B, C]))).rejects.toThrow("isn't in this plan");
    await expect(port.create(PLAN, A, [A, B], newSu(A, [A, B], { payTo: { kind: "mpesa", number: "0712" } }))).rejects.toThrow("M-Pesa number");
  });

  it("only the payer marks paid; only the collector confirms, rejects, waives and reminds (twice at most)", async () => {
    const port = localSquareUps({ kv: memoryKv(), shared: true });
    await port.create(PLAN, A, [A, B, C], newSu(A, [A, B, C]));
    await expect(port.act(PLAN, C, B, "mark_paid")).rejects.toThrow("Only the person who owes this");
    await expect(port.act(PLAN, B, B, "confirm")).rejects.toThrow("Only Wanjiru");
    await port.act(PLAN, B, B, "mark_paid");
    await expect(port.act(PLAN, B, B, "mark_paid")).rejects.toThrow("already marked");
    await port.act(PLAN, A, B, "not_received");
    await port.act(PLAN, B, B, "mark_paid");
    const done = await port.act(PLAN, A, B, "confirm");
    expect(done.shares.find((s) => s.memberId === B)!.state).toBe("confirmed");
    await port.act(PLAN, A, C, "remind");
    await port.act(PLAN, A, C, "remind");
    await expect(port.act(PLAN, A, C, "remind")).rejects.toThrow("two reminders");
    await expect(port.act(PLAN, A, B, "waive")).rejects.toThrow("already paid");
    expect((await port.act(PLAN, A, C, "waive")).shares.find((s) => s.memberId === C)!.state).toBe("waived");
  });

  it("can start over only while nobody else has paid", async () => {
    const port = localSquareUps({ kv: memoryKv(), shared: true });
    await port.create(PLAN, A, [A, B], newSu(A, [A, B]));
    await expect(port.discard(PLAN, B)).rejects.toThrow("Only Wanjiru");
    await port.act(PLAN, B, B, "mark_paid");
    await expect(port.discard(PLAN, A)).rejects.toThrow("Someone has paid");
  });

  it("on a real phone, each account sees only the Square ups it made, and they survive a restart", async () => {
    const kv = memoryKv();
    await localSquareUps({ kv }).create(PLAN, A, [A, B], newSu(A, [A, B]));
    const again = localSquareUps({ kv });
    expect((await again.get(PLAN, A))?.collectorId).toBe(A);
    expect(await again.get(PLAN, B)).toBeNull();
  });

  it("in the till mode (V1) everyone pays their own part, the collector too, and a paid share needs no hand confirm", async () => {
    const port = localSquareUps({ kv: memoryKv(), shared: true });
    const su = await port.create(PLAN, A, [A, B], newSu(A, [A, B], { payTo: { kind: "till", registeredName: "SAFFRON YARD LTD", till: "123456" } }));
    expect(su.shares.map((s) => s.state)).toEqual(["owed", "owed"]);
    expect((await port.act(PLAN, B, B, "mark_paid")).shares.find((s) => s.memberId === B)!.state).toBe("confirmed");
  });

  it("remembers whether the split reached the plan chat", async () => {
    const port = localSquareUps({ kv: memoryKv(), shared: true, now: () => 42 });
    expect((await port.create(PLAN, A, [A, B], newSu(A, [A, B]))).postedAt).toBeNull();
    await expect(port.notePosted(PLAN, B)).rejects.toThrow("Only Wanjiru");
    expect((await port.notePosted(PLAN, A)).postedAt).toBe(42);
  });
});

describe("STK sandbox (V1 screens)", () => {
  const sheet: PaySheet = { planId: PLAN, squareUpId: "su-1", memberId: B, amount: 2920, payeeName: "SAFFRON YARD LTD", till: "123456", forWhat: "Your share", refundRule: "Ask the venue", fee: 0, phone: "+254000345678", phoneMasked: "+254 0•• ••• 678" };
  it("never sends a prompt without the payer's tap on that exact sheet, and one at a time", async () => {
    let t = 0;
    const stk = sandboxStk({ now: () => t, answerAfterMs: 1000 });
    await expect(stk.start(sheet, "made-up")).rejects.toThrow("needs your tap");
    const { approvalId } = await stk.approve(sheet);
    await expect(stk.start({ ...sheet, amount: 9999 }, approvalId)).rejects.toThrow("needs your tap");
    const st = await stk.start(sheet, approvalId);
    await expect(stk.start(sheet, approvalId)).rejects.toThrow("needs your tap");
    const second = await stk.approve(sheet);
    await expect(stk.start(sheet, second.approvalId)).rejects.toThrow("already a payment waiting");
    expect(stk.prompts).toBe(1);
    expect((await stk.latest(PLAN, B))?.intentId).toBe(st.intentId);
    expect(await stk.latest("another-plan", B)).toBeNull(); // another plan's Square up never picks it up
    await expect(stk.start({ ...sheet, phone: "+254000999678" }, (await stk.approve(sheet)).approvalId)).rejects.toThrow(); // same mask, other phone: not the approved sheet
    t = 2000;
    expect((await stk.status(st.intentId)).state).toBe("succeeded");
    expect((await stk.latest(PLAN, B))?.state).toBe("succeeded"); // still there for a screen opened later
    // The success names the split and the amount approved, so it can only settle that share.
    expect(await stk.latest(PLAN, B)).toMatchObject({ squareUpId: "su-1", amount: 2920 });
    await expect(stk.start({ ...sheet, squareUpId: "su-2" }, (await stk.approve(sheet)).approvalId)).rejects.toThrow("needs your tap"); // another split: not the approved sheet
  });
  it("says why a payment failed, and asks people not to pay twice while unknown", async () => {
    let t = 0;
    const stk = sandboxStk({ now: () => t, outcome: "wrong_pin", answerAfterMs: 10 });
    const { approvalId } = await stk.approve(sheet);
    const st = await stk.start(sheet, approvalId);
    t = 20;
    expect(await stk.status(st.intentId)).toMatchObject({ state: "failed", reason: "The PIN was wrong." });
    expect(waitingWords({ ...st, state: "prompt_sent" }, 1000).title).toBe("Check your phone.");
    expect(waitingWords({ ...st, state: "unknown" }, 0).body).toContain("don't pay again");
  });
});

async function waitForCondition(ok: () => boolean, ms = 1000): Promise<void> {
  const end = Date.now() + ms;
  while (!ok()) {
    if (Date.now() > end) throw new Error("timed out");
    await new Promise((r) => setTimeout(r, 5));
  }
}

describe("telling the crew I'm home", () => {
  it("posts once however many retries run at the same time, then never again", async () => {
    const kv = memoryKv();
    let posts = 0;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const api = { call: async () => { posts++; await gate; return { message: {} }; } } as never;
    await saveHomeSafe(kv, A, PLAN, { on: true, at: 1, homeAt: 2, snoozedAt: null, told: false });
    const a = tellCrew(api, kv, A, PLAN);
    const b = retryHomeSafe(api, kv, A);
    release();
    expect(await a).toBe(true);
    expect(await b).toBe(true);
    expect(posts).toBe(1);
    expect((await loadHomeSafe(kv, A, PLAN)).told).toBe(true);
    expect(await retryHomeSafe(api, kv, A)).toBe(true);
    expect(posts).toBe(1);
  });
  it("keeps it waiting when Plansy can't be reached", async () => {
    const kv = memoryKv();
    const api = { call: async () => { throw new Error("offline"); } } as never;
    await saveHomeSafe(kv, A, PLAN, { on: true, at: 1, homeAt: 2, snoozedAt: null, told: false });
    expect(await retryHomeSafe(api, kv, A)).toBe(false);
    expect((await loadHomeSafe(kv, A, PLAN)).told).toBe(false);
  });
  it("never posts for an account that is no longer signed in, and stops trying", async () => {
    const kv = memoryKv();
    let posts = 0;
    const api = { call: async () => { posts++; return { message: {} }; } } as never;
    await saveHomeSafe(kv, A, PLAN, { on: true, at: 1, homeAt: 2, snoozedAt: null, told: false });
    let signedIn: string | null = B; // A signed out, B signed in on the same phone
    expect(await tellCrew(api, kv, A, PLAN, () => signedIn === A)).toBe(false);
    startHomeSafeRetries(api, kv, A, () => signedIn === A, 5);
    await new Promise((r) => setTimeout(r, 30));
    expect(posts).toBe(0);
    signedIn = A;
    await new Promise((r) => setTimeout(r, 30));
    expect(posts).toBe(0); // stopped for good once it saw someone else signed in
    stopHomeSafeRetries();
  });
  it("a retry still on its way when its account is replaced never stops the next account's retries", async () => {
    const kv = memoryKv();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    let online = false;
    const posted: string[] = [];
    const api = { call: async (_n: string, o: { params: { planId: string } }) => { await gate; if (!online) throw new Error("offline"); posted.push(o.params.planId); return { message: {} }; } } as never;
    const PLAN_B = "bbbbbbbb-0000-4000-8000-000000000002";
    await saveHomeSafe(kv, A, PLAN, { on: true, at: 1, homeAt: 2, snoozedAt: null, told: false });
    await saveHomeSafe(kv, B, PLAN_B, { on: true, at: 1, homeAt: 2, snoozedAt: null, told: false });
    let signedIn = A;
    startHomeSafeRetries(api, kv, A, () => signedIn === A, 5);
    await new Promise((r) => setTimeout(r, 10)); // A's post is on its way
    signedIn = B; // A signs out, B signs in
    startHomeSafeRetries(api, kv, B, () => signedIn === B, 5);
    release(); // A's old post fails now; it must not start a timer that later stops B's retries
    await new Promise((r) => setTimeout(r, 40));
    online = true;
    await waitForCondition(() => posted.includes(PLAN_B));
    expect(posted).not.toContain(PLAN);
    stopHomeSafeRetries();
  });
});
