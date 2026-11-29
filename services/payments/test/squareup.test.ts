import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { squareUp, SquareUpError, type SquareUpInput } from "../src/squareup.js";
import { allocateByWeight, formatKsh, percentOfCents } from "../src/money.js";
import {
  canRemind,
  confirmReceived,
  markPaid,
  newShare,
  notReceived,
  recordReminder,
  waive,
  ShareError,
} from "../src/shares.js";

const A = "m-a";
const B = "m-b";
const C = "m-c";
const D = "m-d";

function sum(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0);
}

describe("money helpers", () => {
  it("formats shillings with thousands separators", () => {
    expect(formatKsh(3000)).toBe("KSh 3,000");
    expect(formatKsh(1234567)).toBe("KSh 1,234,567");
    expect(formatKsh(0)).toBe("KSh 0");
  });

  it("allocates exactly, ties to the earlier index", () => {
    expect(allocateByWeight(10, [1, 1, 1])).toEqual([4, 3, 3]);
    expect(allocateByWeight(0, [1, 2])).toEqual([0, 0]);
    expect(allocateByWeight(5, [0, 0])).toEqual([3, 2]);
    expect(allocateByWeight(100, [1, 3])).toEqual([25, 75]);
  });

  it("takes percentages without floating error", () => {
    expect(percentOfCents(100_00, 12.5)).toBe(12_50);
    expect(percentOfCents(333, 10)).toBe(33);
    expect(percentOfCents(335, 10)).toBe(34); // 33.5 rounds half up
  });
});

describe("Square up: even", () => {
  it("splits KSh 1,000 three ways as 334, 333, 333 with the organiser first", () => {
    const r = squareUp({ mode: "even", members: [A, B, C], totalCents: 1000_00 });
    expect(r.lines.map((l) => l.share)).toEqual([334, 333, 333]);
    expect(r.totalShillings).toBe(1000);
  });

  it("rounds a bill with cents up to the next whole shilling", () => {
    const r = squareUp({ mode: "even", members: [A, B], totalCents: 2345_50 });
    expect(r.billShillings).toBe(2346);
    expect(r.lines.map((l) => l.share)).toEqual([1173, 1173]);
  });

  it("adds a percentage tip on the bill, rounded up", () => {
    const r = squareUp({ mode: "even", members: [A, B, C], totalCents: 3000_00, tip: { kind: "percent", percent: 10 } });
    expect(r.tipShillings).toBe(300);
    expect(r.totalShillings).toBe(3300);
    expect(r.lines.map((l) => l.share)).toEqual([1100, 1100, 1100]);
  });

  it("adds a fixed tip", () => {
    const r = squareUp({ mode: "even", members: [A, B], totalCents: 1000_00, tip: { kind: "amount", shillings: 101 } });
    expect(r.lines.map((l) => l.share)).toEqual([551, 550]);
  });

  it("takes a deposit off the bill for the person who paid it", () => {
    const r = squareUp({
      mode: "even",
      members: [A, B, C, D],
      totalCents: 8000_00,
      credits: [{ memberId: A, shillings: 3000 }],
    });
    expect(r.lines.map((l) => l.share)).toEqual([2000, 2000, 2000, 2000]);
    expect(r.lines.map((l) => l.due)).toEqual([-1000, 2000, 2000, 2000]);
    expect(r.toCollectShillings).toBe(5000);
    expect(sum(r.lines.map((l) => l.due))).toBe(r.toCollectShillings);
  });

  it("refuses a deposit credit bigger than the bill", () => {
    expect(() =>
      squareUp({ mode: "even", members: [A, B], totalCents: 1000_00, credits: [{ memberId: A, shillings: 2000 }] }),
    ).toThrow(SquareUpError);
  });

  it("refuses empty, duplicate and oversized tables", () => {
    expect(() => squareUp({ mode: "even", members: [], totalCents: 100 })).toThrow(SquareUpError);
    expect(() => squareUp({ mode: "even", members: [A, A], totalCents: 100 })).toThrow(SquareUpError);
    const many = Array.from({ length: 41 }, (_, i) => `m${i}`);
    expect(() => squareUp({ mode: "even", members: many, totalCents: 100 })).toThrow(SquareUpError);
  });

  it("refuses negative and fractional amounts", () => {
    expect(() => squareUp({ mode: "even", members: [A], totalCents: -1 })).toThrow();
    expect(() => squareUp({ mode: "even", members: [A], totalCents: 10.5 })).toThrow();
    expect(() => squareUp({ mode: "even", members: [A], totalCents: 100, tip: { kind: "amount", shillings: 1.5 } })).toThrow();
    expect(() => squareUp({ mode: "even", members: [A], totalCents: 100, tip: { kind: "percent", percent: 101 } })).toThrow();
  });
});

describe("Square up: custom", () => {
  it("fixes some amounts and splits the rest evenly", () => {
    const r = squareUp({ mode: "custom", members: [A, B, C], totalCents: 5000_00, fixed: [{ memberId: A, shillings: 2000 }] });
    expect(r.lines.map((l) => l.share)).toEqual([2000, 1500, 1500]);
  });

  it("accepts amounts for everyone when they add up", () => {
    const r = squareUp({
      mode: "custom",
      members: [A, B],
      totalCents: 1000_00,
      fixed: [
        { memberId: A, shillings: 700 },
        { memberId: B, shillings: 300 },
      ],
    });
    expect(r.lines.map((l) => l.share)).toEqual([700, 300]);
  });

  it("refuses fixed amounts that do not cover the bill or go over it", () => {
    expect(() =>
      squareUp({
        mode: "custom",
        members: [A, B],
        totalCents: 1000_00,
        fixed: [
          { memberId: A, shillings: 600 },
          { memberId: B, shillings: 300 },
        ],
      }),
    ).toThrow(/not covered/);
    expect(() =>
      squareUp({ mode: "custom", members: [A, B], totalCents: 1000_00, fixed: [{ memberId: A, shillings: 1200 }] }),
    ).toThrow(/more than the bill/);
  });

  it("shares a tip in proportion to the custom amounts by default", () => {
    const r = squareUp({
      mode: "custom",
      members: [A, B],
      totalCents: 1000_00,
      fixed: [{ memberId: A, shillings: 750 }],
      tip: { kind: "amount", shillings: 100 },
    });
    expect(r.lines.map((l) => l.share)).toEqual([825, 275]);
  });

  it("can share the tip evenly", () => {
    const r = squareUp({
      mode: "custom",
      members: [A, B],
      totalCents: 1000_00,
      fixed: [{ memberId: A, shillings: 750 }],
      tip: { kind: "amount", shillings: 100 },
      tipSplit: "even",
    });
    expect(r.lines.map((l) => l.share)).toEqual([800, 300]);
  });
});

describe("Square up: by item", () => {
  it("charges each person what they had, shared plates split", () => {
    const r = squareUp({
      mode: "by_item",
      members: [A, B, C],
      items: [
        { id: "nyama", unitPriceCents: 1800_00, quantity: 1, sharedBy: [A, B, C] },
        { id: "tusker", unitPriceCents: 350_00, quantity: 2, sharedBy: [A] },
        { id: "soda", unitPriceCents: 150_00, quantity: 1, sharedBy: [B] },
        { id: "chips", unitPriceCents: 300_00, quantity: 1, sharedBy: [] },
      ],
    });
    // nyama 600 each, chips 100 each; A +700, B +150.
    expect(r.lines.map((l) => l.share)).toEqual([1400, 850, 700]);
    expect(r.totalShillings).toBe(2950);
  });

  it("spreads a service charge in proportion to what each person had", () => {
    const r = squareUp({
      mode: "by_item",
      members: [A, B],
      items: [
        { id: "x", unitPriceCents: 3000_00, quantity: 1, sharedBy: [A] },
        { id: "y", unitPriceCents: 1000_00, quantity: 1, sharedBy: [B] },
      ],
      extras: [{ label: "Service charge", amountCents: 400_00 }],
    });
    expect(r.lines.map((l) => l.share)).toEqual([3300, 1100]);
  });

  it("rounds cents to whole shillings and still adds up", () => {
    const r = squareUp({
      mode: "by_item",
      members: [A, B, C],
      items: [{ id: "x", unitPriceCents: 100_01, quantity: 1, sharedBy: [A, B, C] }],
    });
    expect(r.billShillings).toBe(101);
    expect(sum(r.lines.map((l) => l.share))).toBe(101);
  });

  it("refuses unknown sharers, duplicate items and bad quantities", () => {
    const base = { mode: "by_item" as const, members: [A, B] };
    expect(() => squareUp({ ...base, items: [{ id: "x", unitPriceCents: 100, quantity: 1, sharedBy: [C] }] })).toThrow();
    expect(() =>
      squareUp({
        ...base,
        items: [
          { id: "x", unitPriceCents: 100, quantity: 1, sharedBy: [] },
          { id: "x", unitPriceCents: 100, quantity: 1, sharedBy: [] },
        ],
      }),
    ).toThrow();
    expect(() => squareUp({ ...base, items: [{ id: "x", unitPriceCents: 100, quantity: 0, sharedBy: [] }] })).toThrow();
    expect(() => squareUp({ ...base, items: [] })).toThrow();
  });
});

describe("Square up: properties", () => {
  const members = fc.uniqueArray(fc.string({ minLength: 1, maxLength: 4 }), { minLength: 1, maxLength: 12 });
  const tip = fc.oneof(
    fc.constant({ kind: "none" as const }),
    fc.record({ kind: fc.constant("percent" as const), percent: fc.integer({ min: 0, max: 25 }) }),
    fc.record({ kind: fc.constant("amount" as const), shillings: fc.integer({ min: 0, max: 5000 }) }),
  );

  it("even: shares are whole, differ by at most one shilling and add up", () => {
    fc.assert(
      fc.property(members, fc.integer({ min: 0, max: 10_000_000 }), tip, (ms, cents, t) => {
        const r = squareUp({ mode: "even", members: ms, totalCents: cents, tip: t });
        const shares = r.lines.map((l) => l.share);
        expect(shares.every((s) => Number.isSafeInteger(s) && s >= 0)).toBe(true);
        expect(sum(shares)).toBe(r.totalShillings);
        expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(1);
        expect(r.totalShillings * 100).toBeGreaterThanOrEqual(cents);
      }),
    );
  });

  it("by item: shares are whole, add up, and nobody pays for food they did not share", () => {
    const input = members.chain((ms) =>
      fc
        .array(
          fc.record({
            unitPriceCents: fc.integer({ min: 0, max: 500_000 }),
            quantity: fc.integer({ min: 1, max: 5 }),
            sharedBy: fc.subarray(ms),
          }),
          { minLength: 1, maxLength: 15 },
        )
        .map((items) => ({ ms, items: items.map((it, i) => ({ ...it, id: `i${i}` })) })),
    );
    fc.assert(
      fc.property(input, tip, ({ ms, items }, t) => {
        const r = squareUp({ mode: "by_item", members: ms, items, tip: t, tipSplit: "proportional" });
        const shares = r.lines.map((l) => l.share);
        expect(sum(shares)).toBe(r.totalShillings);
        expect(shares.every((s) => Number.isSafeInteger(s) && s >= 0)).toBe(true);
        // A member who shares no item (and no "everyone" item) pays nothing.
        ms.forEach((m, i) => {
          const touches = items.some((it) => it.sharedBy.length === 0 || it.sharedBy.includes(m));
          const touchesPriced = items.some(
            (it) => it.unitPriceCents > 0 && (it.sharedBy.length === 0 || it.sharedBy.includes(m)),
          );
          const anyPriced = items.some((it) => it.unitPriceCents > 0);
          if ((!touches || !touchesPriced) && anyPriced) {
            // Their exact part is zero cents, so rounding and a proportional tip add nothing.
            expect(shares[i]).toBe(0);
          }
        });
      }),
    );
  });

  it("custom: what is not fixed is shared evenly and the total holds", () => {
    fc.assert(
      fc.property(members, fc.integer({ min: 0, max: 1_000_000 }), (ms, shillings) => {
        const fixed = ms.length > 1 ? [{ memberId: ms[0] as string, shillings: Math.floor(shillings / 3) }] : [];
        const input: SquareUpInput = { mode: "custom", members: ms, totalCents: shillings * 100, fixed };
        const r = squareUp(input);
        expect(sum(r.lines.map((l) => l.share))).toBe(shillings);
      }),
    );
  });
});

describe("Square up shares (pay the organiser, MVP)", () => {
  const payer = { kind: "payer" as const, memberId: B };
  const organiser = { kind: "organiser" as const, memberId: A };

  it("goes owed → marked paid → confirmed", () => {
    let s = newShare(B, 500);
    s = markPaid(s, payer);
    expect(s.state).toBe("marked_paid");
    s = confirmReceived(s, organiser);
    expect(s.state).toBe("confirmed");
  });

  it("only the payer can mark their own share paid", () => {
    const s = newShare(B, 500);
    expect(() => markPaid(s, { kind: "payer", memberId: C })).toThrow(ShareError);
    expect(() => markPaid(s, organiser)).toThrow(ShareError);
  });

  it("the organiser can send it back to owed or waive it", () => {
    let s = markPaid(newShare(B, 500), payer);
    s = notReceived(s, organiser);
    expect(s.state).toBe("owed");
    s = waive(s, organiser);
    expect(s.state).toBe("waived");
    expect(() => waive(confirmReceived(newShare(B, 1), organiser), organiser)).toThrow(ShareError);
  });

  it("sends at most two reminders", () => {
    let s = newShare(B, 500);
    s = recordReminder(s);
    s = recordReminder(s);
    expect(canRemind(s)).toBe(false);
    expect(() => recordReminder(s)).toThrow(ShareError);
  });

  it("a share of nothing (covered by a deposit) is already settled", () => {
    expect(newShare(A, -1000).state).toBe("confirmed");
    expect(canRemind(newShare(A, 0))).toBe(false);
  });
});
