import { routes } from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import { memoryKv } from "@/src/shell/kv.web";
import { fakeDevice } from "../data/device";
import { liveSquareUps, toContractSplit } from "../data/liveSquareUp";
import { SquareUpRefused } from "../data/squareUp";
import { forgetNightData, loadTravel, nightKeys, saveTravel } from "../data/store";
import { CARD_VERSION, type NightCard } from "../logic/card";
import { DEFAULT_TRAVEL_MIN, cleanTravelMin, leaveAt, leaveState } from "../logic/leave";
import { computeSplit, leftNote, type SplitDraft } from "../logic/split";
import { fakeNightApi } from "./fakeNightApi";

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const B = "aaaaaaaa-0000-4000-8000-000000000002";
const C = "aaaaaaaa-0000-4000-8000-000000000003";
const PLAN = "bbbbbbbb-0000-4000-8000-000000000001";
const MIN = 60_000;

const card = (over: Partial<NightCard> = {}): NightCard => ({
  v: CARD_VERSION, planId: PLAN, title: "Dinner", kind: "plan", status: "booked", tz: "Africa/Nairobi", planDate: "2026-12-05", startMin: 1200, endMin: 1380, timeFrom: "booking",
  venue: null, booking: null, people: [], myId: A, myState: "in", organiserName: null, savedAt: 1, decision: null, ...over,
});
/** 8pm in Nairobi on the 5th. */
const START = Date.parse("2026-12-05T20:00:00+03:00");

describe("leave now: the clock and the trip time", () => {
  it("leaves at the start minus the trip, 45 minutes when none was given", () => {
    expect(leaveAt(card(), null)).toBe(START - 45 * MIN);
    expect(leaveAt(card(), 20)).toBe(START - 20 * MIN);
    expect(DEFAULT_TRAVEL_MIN).toBe(45);
    expect(leaveAt(card({ startMin: null }), 30)).toBeNull();
  });

  it("is later until the leave time, now from it until the start, and over once it starts", () => {
    const trip = 30;
    expect(leaveState(card(), trip, START - 31 * MIN)).toEqual({ kind: "later", at: START - 30 * MIN, inMs: MIN });
    expect(leaveState(card(), trip, START - 30 * MIN)).toEqual({ kind: "now", at: START - 30 * MIN, lateMs: 0, startsInMs: 30 * MIN });
    expect(leaveState(card(), trip, START - 10 * MIN)).toMatchObject({ kind: "now", lateMs: 20 * MIN, startsInMs: 10 * MIN });
    expect(leaveState(card(), trip, START)).toEqual({ kind: "started" });
    expect(leaveState(card({ planDate: null }), trip, START)).toBeNull();
  });

  it("keeps only sensible trip times", () => {
    expect(cleanTravelMin(30)).toBe(30);
    for (const v of [0, -5, 500, NaN, "30", null, undefined]) expect(cleanTravelMin(v)).toBeNull();
  });

  it("keeps the trip per account and plan, and forgets it at sign-out", async () => {
    const kv = memoryKv();
    await saveTravel(kv, A, PLAN, 60);
    expect(await loadTravel(kv, A, PLAN)).toBe(60);
    expect(await loadTravel(kv, B, PLAN)).toBeNull();
    await kv.set(nightKeys.travel(A, PLAN), "9999"); // a damaged value reads as no answer
    expect(await loadTravel(kv, A, PLAN)).toBeNull();
    await saveTravel(kv, A, PLAN, 20);
    await forgetNightData(kv, A, fakeDevice());
    expect(await loadTravel(kv, A, PLAN)).toBeNull();
  });
});

describe("Square up: rounding", () => {
  const draft = (over: Partial<SplitDraft>): SplitDraft => ({ mode: "even", total: "", tip: 0, members: [A, B, C], fixed: {}, items: [], ...over });
  const sum = (d: SplitDraft) => {
    const a = computeSplit(d);
    if (!a.ok) throw new Error(a.message);
    return { total: a.result.totalShillings, parts: a.result.lines.map((l) => l.share), r: a.result };
  };

  it("even: the shares always add up to the bill rounded up to a shilling, plus the tip, for awkward bills and group sizes", () => {
    for (const total of ["1", "10", "100", "1,000", "999.99", "1000.01", "11,680", "7,777.77", "12,345.67"]) {
      for (let n = 1; n <= 9; n++) {
        for (const tip of [0, 5, 10, 15] as const) {
          const members = [A, B, C, "d4", "e5", "f6", "g7", "h8", "i9"].slice(0, n);
          const { total: t, parts, r } = sum(draft({ total, members, tip }));
          expect(parts.reduce((x, y) => x + y, 0)).toBe(t);
          expect(t).toBe(r.billShillings + r.tipShillings);
          expect(r.billShillings).toBe(Math.ceil(r.billCents / 100));
          // Nobody pays more than a shilling over anyone else.
          expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it("even: KSh 1,000 between three is 334, 333 and 333, with the extra shilling to the person who paid", () => {
    expect(sum(draft({ total: "1000" })).parts).toEqual([334, 333, 333]);
  });

  it("by item: the shares add up to the bill exactly, whoever shares what", () => {
    const items = [
      { id: "a", label: "Nyama choma", price: "1,333.33", quantity: 1, sharedBy: [] },
      { id: "b", label: "Wine", price: "2,500", quantity: 1, sharedBy: [A, B] },
      { id: "c", label: "Juice", price: "199.99", quantity: 1, sharedBy: [C] },
    ];
    for (const tip of [0, 10] as const) {
      const { total, parts, r } = sum(draft({ mode: "by_item", items, tip }));
      expect(parts.reduce((x, y) => x + y, 0)).toBe(total);
      expect(r.billCents).toBe(133_333 + 250_000 + 19_999);
      expect(r.billShillings).toBe(Math.ceil(403_332 / 100));
    }
  });

  it("custom: fixed amounts stand, the rest is shared, and it still adds up", () => {
    const { total, parts } = sum(draft({ mode: "custom", total: "9,000", fixed: { [B]: "2,500" } }));
    expect(parts[1]).toBe(2500);
    expect(parts.reduce((x, y) => x + y, 0)).toBe(total);
  });
});

describe("the live Square up port", () => {
  const draftFor = (members: string[]): SplitDraft => ({ mode: "even", total: "9,000", tip: 10, members, fixed: {}, items: [] });
  const makeApi = () => {
    const night = fakeNightApi({ members: [A, B, C] });
    return { night, port: liveSquareUps(night.routed({ call: async () => { throw new Error("not a night route"); } } as never, A)) };
  };
  const input = { collectorName: "Amani", names: { [A]: "Amani", [B]: "Wanjiru", [C]: "Otieno" }, venue: "Saffron Yard", payTo: { kind: "mpesa" as const, number: "+254000345678" } };

  it("sends a body the contract accepts for every split mode", () => {
    for (const d of [
      draftFor([A, B, C]),
      { ...draftFor([A, B, C]), mode: "custom" as const, fixed: { [B]: "2,000" } },
      { ...draftFor([A, B, C]), mode: "by_item" as const, items: [{ id: "i1", label: "", price: "500", quantity: 1, sharedBy: [] }, { id: "i2", label: "Wine", price: "1,200.50", quantity: 2, sharedBy: [A, C] }] },
    ]) {
      const a = computeSplit(d);
      if (!a.ok) throw new Error(a.message);
      const body = { split: toContractSplit(a.input), payToNumber: "+254000345678", shareNumber: true as const, venueName: null };
      expect(() => routes.createSquareUp.body.parse(body)).not.toThrow();
    }
  });

  it("makes one Square up, shows the others' states, and keeps the rules of the route", async () => {
    const { night, port } = makeApi();
    expect(await port.get(PLAN, A, input.names)).toBeNull();
    const su = await port.create(PLAN, A, [A, B, C], { ...input, draft: draftFor([A, B, C]) });
    expect(port.live).toBe(true);
    expect(su.collectorName).toBe("Amani");
    expect(su.result.totalShillings).toBe(9900);
    expect(su.shares.reduce((x, s) => x + s.amount, 0)).toBe(9900);
    expect(su.shares.find((s) => s.memberId === A)!.state).toBe("confirmed"); // the one who paid
    expect(su.postedAt).toBeNull();
    expect((await port.notePosted(PLAN, A)).postedAt).not.toBeNull();
    // A second one on top is refused by the route.
    await expect(port.create(PLAN, A, [A, B, C], { ...input, draft: draftFor([A, B, C]) })).rejects.toMatchObject({ status: 409 });
    // Only the payer ticks their own share.
    await expect(port.act(PLAN, A, B, "mark_paid")).rejects.toMatchObject({ status: 403 });
    night.as(B).call("squareUpShare", { params: { planId: PLAN, userId: B }, body: { action: "mark_paid" } });
    expect((await port.get(PLAN, A, input.names))!.shares.find((s) => s.memberId === B)!.state).toBe("marked_paid");
    // Nobody can start over after a payer has paid.
    await expect(port.discard(PLAN, A)).rejects.toMatchObject({ status: 409 });
    // Two reminders at most.
    await port.act(PLAN, A, C, "remind");
    await port.act(PLAN, A, C, "remind");
    await expect(port.act(PLAN, A, C, "remind")).rejects.toMatchObject({ status: 409 });
  });

  it("is settled once everyone is squared up, and the number is gone", async () => {
    const { port } = makeApi();
    await port.create(PLAN, A, [A, B], { ...input, draft: draftFor([A, B]) });
    await port.act(PLAN, A, B, "waive");
    const done = (await port.get(PLAN, A, input.names))!;
    expect(done.settled).toBe(true);
    expect(done.payTo.number).toBe("");
  });

  it("opens a settled one whose payer deleted their account (pf37a)", async () => {
    const { squareUp } = routes.getSquareUp.response.parse({ squareUp: {
      id: "55555555-0000-4000-8000-000000000999", planId: PLAN, collectorId: null, mode: "even", status: "settled", currency: "KES", payTo: null, venueName: null,
      billShillings: 900, tipShillings: 0, totalShillings: 900, postedAt: null, createdAt: "2026-12-01T18:00:00.000Z",
      lines: [{ userId: B, share: 450, due: 450, state: "confirmed", remindersSent: 0, guest: false, name: null, paidIn: "mpesa" }],
    } });
    const port = liveSquareUps({ call: async () => ({ squareUp }) } as never);
    const su = (await port.get(PLAN, B, input.names))!;
    expect(su).toMatchObject({ collectorId: null, collectorName: "A former member", settled: true });
    expect(su.payTo.number).toBe("");
  });

  it("the note about somebody who left does not ask for money they said they paid (pxleftshare)", () => {
    const start = "Someone in this split deleted their account. Their KSh 1,800 is still in the bill.";
    expect(leftNote([{ left: true, state: "owed", due: 1800 }])).toBe(`${start} Ask them for it yourself, or let them off.`);
    expect(leftNote([{ left: true, state: "marked_paid", due: 1800 }])).toBe(`${start} They said they paid it. Check if it arrived, then confirm it or let them off.`);
    expect(leftNote([{ left: true, state: "owed", due: 100 }, { left: true, state: "marked_paid", due: 50 }]))
      .toBe("2 people in this split deleted their accounts. Their parts, KSh 150 in all, are still in the bill. KSh 50 of it was marked as paid: check if it arrived, then confirm it. Ask for the rest yourself, or let them off.");
  });

  it("a member who deleted their account keeps a line, also the one who paid (pxleftshare)", async () => {
    const part = "77777777-0000-4000-8000-000000000001";
    const nobody = "00000000-0000-0000-0000-000000000000";
    const l = { share: 300, due: 300, state: "confirmed", remindersSent: 0, guest: false, name: null, paidIn: null };
    const { squareUp } = routes.getSquareUp.response.parse({ squareUp: {
      id: "55555555-0000-4000-8000-000000000997", planId: PLAN, collectorId: null, mode: "even", status: "settled", currency: "KES", payTo: null, venueName: null,
      billShillings: 900, tipShillings: 0, totalShillings: 900, postedAt: null, createdAt: "2026-12-01T18:00:00.000Z",
      lines: [{ ...l, userId: nobody, left: true }, { ...l, userId: B }, { ...l, userId: part, left: true }],
    } });
    const port = liveSquareUps({ call: async () => ({ squareUp }) } as never);
    const su = (await port.get(PLAN, B, input.names))!;
    expect(su.leftIds).toEqual([nobody, part]);
    expect(su.names).toMatchObject({ [nobody]: "A former member", [part]: "Someone who left" });
    expect(su.result.lines).toHaveLength(3);
  });

  it("opens one whose payer is gone as read only, with no number (pf37a)", async () => {
    const { squareUp } = routes.getSquareUp.response.parse({ squareUp: {
      id: "55555555-0000-4000-8000-000000000998", planId: PLAN, collectorId: null, mode: "even", status: "open", currency: "KES", payTo: null, venueName: null, payerGone: true,
      billShillings: 900, tipShillings: 0, totalShillings: 900, postedAt: null, createdAt: "2026-12-01T18:00:00.000Z",
      lines: [{ userId: B, share: 450, due: 450, state: "owed", remindersSent: 0, guest: false, name: null, paidIn: null }],
    } });
    const port = liveSquareUps({ call: async () => ({ squareUp }) } as never);
    const su = (await port.get(PLAN, B, input.names))!;
    expect(su).toMatchObject({ payerGone: true, settled: false, collectorName: "A former member" });
    expect(su.payTo.number).toBe("");
  });

  it("refuses a till or anything but the organiser's own number", async () => {
    const { port } = makeApi();
    await expect(port.create(PLAN, A, [A, B], { ...input, payTo: { kind: "till", registeredName: "X", till: "1" } as never, draft: draftFor([A, B]) })).rejects.toBeInstanceOf(SquareUpRefused);
  });

  it("passes the client's own error on, so the screen can say what went wrong and try again", async () => {
    const { night, port } = makeApi();
    night.setOffline(true);
    await expect(port.get(PLAN, A, input.names)).rejects.toMatchObject({ code: "network" });
    night.setOffline(false);
    expect(await port.get(PLAN, A, input.names)).toBeNull();
  });

  it("tells every screen part when a call changes it", async () => {
    const { port } = makeApi();
    const seen: Array<string | null> = [];
    const off = port.subscribe(PLAN, A, (s) => seen.push(s ? s.id : null));
    await port.create(PLAN, A, [A, B], { ...input, draft: draftFor([A, B]) });
    await port.act(PLAN, A, B, "waive");
    off();
    await port.notePosted(PLAN, A).catch(() => undefined);
    expect(seen).toHaveLength(2);
  });
});
