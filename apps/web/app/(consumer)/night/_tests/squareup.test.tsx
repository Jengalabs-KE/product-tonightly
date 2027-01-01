import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { squareUp as b23 } from "../../../../../../services/payments/src/squareup";
import { loadLinkGuests, loadNight, loadSquareUp, createSquareUp, sendShareAction, notePosted, discardSquareUp, postToChat, toContractSplit } from "../_night/load";
import { NoAccess, ProblemBlock } from "../_night/parts";
import { squareUp as copySquareUp } from "../_night/b23/squareup";
import { anyonePaid, canRemind, computeSplit, formatKsh, leftNote, normalisePhone, outstanding, parseAmount, shareLine, splitMessage, type DraftItem, type SplitDraft } from "../_night/split";
import { CollectorView, PayerGoneView, PayerView, SetupView, messageFromView } from "../_night/SquareUpView";
import { ACHIENG, ME, OTIENO, PLAN, STRANGER, WANJIRU, makeWorld } from "./world";
import type { NightCard } from "../_night/card";
import type { SquareUpView } from "@tonightly/contracts";
import { ApiCallError, SquareUpView as SquareUpViewShape } from "@tonightly/contracts";

const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const text = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const NAMES = { [ME]: "Amani", [WANJIRU]: "Wanjiru", [OTIENO]: "Otieno", [ACHIENG]: "Achieng" };

async function setup(o: Parameters<typeof makeWorld>[0] = {}, as = ME) {
  const world = makeWorld(o);
  const n = await loadNight(world.api(as), PLAN, as);
  if (n.kind !== "ready") throw new Error("no card");
  return { world, card: n.card };
}
const draft = (over: Partial<SplitDraft> = {}): SplitDraft => ({ mode: "even", total: "", tip: 0, members: [ME, WANJIRU, OTIENO, ACHIENG], fixed: {}, items: [], ...over });
const item = (id: string, price: string, sharedBy: string[] = [], quantity = 1): DraftItem => ({ id, label: id, price, quantity, sharedBy });

describe("Square up splits evenly and by item, and the shares add up to the bill exactly", () => {
  it("even: KSh 11,680 by four is 2,920 each", () => {
    const a = computeSplit(draft({ total: "11,680" }));
    expect(a.ok && a.result.lines.map((l) => l.share)).toEqual([2920, 2920, 2920, 2920]);
    expect(a.ok && a.result.totalShillings).toBe(11680);
  });

  it("even: every awkward bill from KSh 1 to 12,345.67, 1 to 9 people, four tip choices: shares add up and nobody is more than a shilling from anyone else", () => {
    const bills = ["1", "2", "7", "99", "100", "101", "999.99", "1,000", "1,234", "11,680", "11,680.50", "12,345.67", "0.50", "5.01"];
    const ids = [ME, WANJIRU, OTIENO, ACHIENG, "a", "b", "c", "d", "e"];
    let checked = 0;
    for (const bill of bills) for (let n = 1; n <= 9; n++) for (const tip of [0, 5, 10, 15] as const) {
      const a = computeSplit(draft({ total: bill, tip, members: ids.slice(0, n) }));
      if (!a.ok) { expect(parseAmount(bill)).toBe(50); continue; } // a bill under one shilling rounds up and is still fine: only the "0.50" bill may not split
      const shares = a.result.lines.map((l) => l.share);
      const billUp = Math.ceil((parseAmount(bill)!) / 100);
      expect(sum(shares)).toBe(a.result.totalShillings);
      expect(a.result.totalShillings).toBe(billUp + a.result.tipShillings);
      expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(1);
      expect(shares.every(Number.isInteger)).toBe(true);
      checked++;
    }
    expect(checked).toBeGreaterThan(400);
  });

  it("by item: each person pays for what they had, shared items split between the sharers, and the shares add up", () => {
    const a = computeSplit(draft({
      mode: "by_item", tip: 10, members: [ME, WANJIRU, OTIENO],
      items: [item("nyama", "2,400", [ME]), item("pilau", "850", [WANJIRU, OTIENO]), item("drinks", "1,500", [], 2), item("kachumbari", "300")],
    }));
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    const r = a.result;
    expect(r.mode).toBe("by_item");
    expect(sum(r.lines.map((l) => l.share))).toBe(r.totalShillings);
    expect(r.billShillings).toBe(2400 + 850 + 3000 + 300);
    expect(r.tipShillings).toBe(655); // 10% of 6,550
    expect(r.totalShillings).toBe(6550 + 655);
    // Amani had the nyama (2,400) and a third of drinks (1,000) and kachumbari (100); Wanjiru and Otieno split the pilau.
    const by = Object.fromEntries(r.lines.map((l) => [l.memberId, l.share]));
    expect(by[ME]!).toBeGreaterThan(by[WANJIRU]!);
    expect(by[WANJIRU]!).toBeGreaterThan(0);
  });

  it("by item: an item shared by someone who is not in the split is refused in plain words", () => {
    const a = computeSplit(draft({ mode: "by_item", members: [ME, WANJIRU], items: [item("steak", "1,000", [OTIENO])] }));
    expect(a).toEqual({ ok: false, message: "Pick who shared steak: the people you picked aren't in the split." });
  });

  it("custom: fixed amounts stay fixed and the rest is shared, adding up to the bill", () => {
    const a = computeSplit(draft({ mode: "custom", total: "10,000", fixed: { [WANJIRU]: "2,500", [OTIENO]: "1,000" } }));
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    const by = Object.fromEntries(a.result.lines.map((l) => [l.memberId, l.share]));
    expect(by[WANJIRU]).toBe(2500);
    expect(by[OTIENO]).toBe(1000);
    expect(sum(Object.values(by))).toBe(10000);
    expect(computeSplit(draft({ mode: "custom", total: "1,000", fixed: { [WANJIRU]: "2,500" } }))).toEqual({ ok: false, message: "The fixed amounts add up to more than the bill." });
    expect(computeSplit(draft({ mode: "custom", total: "1,000", fixed: { [WANJIRU]: "2.5" } }))).toEqual({ ok: false, message: "Fixed amounts are whole shillings, like 2,500." });
  });

  it("says what to fix: empty, not a number, too big, nobody in the split", () => {
    expect(computeSplit(draft())).toMatchObject({ ok: false, empty: true, message: "Type the bill total." });
    expect(computeSplit(draft({ total: "abc" }))).toMatchObject({ ok: false, message: "Type the bill total as a number, like 11,680." });
    expect(computeSplit(draft({ total: "0" }))).toMatchObject({ ok: false });
    expect(computeSplit(draft({ total: "20,000,000" }))).toMatchObject({ ok: false, message: "That bill looks too big. Check the total." });
    expect(computeSplit(draft({ total: "100", members: [] }))).toMatchObject({ ok: false, empty: true });
    expect(computeSplit(draft({ mode: "by_item", items: [] }))).toMatchObject({ ok: false, empty: true });
    expect(computeSplit(draft({ mode: "by_item", items: [item("x", "")] }))).toMatchObject({ ok: false, message: "Add a price for x." });
  });

  it("the sums are B23's: the copy matches the original and gives the same answers", () => {
    const strip = (s: string) => s.split("\n").filter((l) => !l.startsWith("//") && !/from "[^"]*money(\.js)?";$/.test(l));
    // Tests run from apps/web.
    const original = readFileSync(`${process.cwd()}/../../services/payments/src/squareup.ts`, "utf8");
    const copy = readFileSync(`${process.cwd()}/app/(consumer)/night/_night/b23/squareup.ts`, "utf8");
    expect(strip(copy)).toEqual(strip(original));
    const money = readFileSync(`${process.cwd()}/../../services/payments/src/money.ts`, "utf8");
    const moneyCopy = readFileSync(`${process.cwd()}/app/(consumer)/night/_night/b23/money.ts`, "utf8");
    expect(strip(moneyCopy)).toEqual(strip(money));
    const input = { mode: "even" as const, members: ["a", "b", "c"], totalCents: 1_000_099, tip: { kind: "percent" as const, percent: 12.5 } };
    expect(copySquareUp(input)).toEqual(b23(input));
  });

  it("the route's own answer adds up: lines sum to the total, for even, custom and by item", async () => {
    const cases: SplitDraft[] = [
      draft({ total: "11,680.50", tip: 10 }),
      draft({ mode: "custom", total: "9,999", tip: 5, fixed: { [WANJIRU]: "1,234" } }),
      draft({ mode: "by_item", tip: 15, items: [item("a", "333.33", [ME, WANJIRU]), item("b", "999", [], 3), item("c", "50.5", [OTIENO])] }),
    ];
    for (const d of cases) {
      const { world } = await setup();
      const a = computeSplit(d);
      if (!a.ok) throw new Error(a.message);
      const made = await createSquareUp(world.api(ME), PLAN, a.input, "+254700000001", "Saffron Yard");
      expect(made.ok).toBe(true);
      if (!made.ok) return;
      expect(sum(made.squareUp.lines.map((l) => l.due))).toBe(made.squareUp.totalShillings);
      expect(made.squareUp.billShillings + made.squareUp.tipShillings).toBe(made.squareUp.totalShillings);
      // The page showed the same shares the route kept.
      expect(made.squareUp.lines.map((l) => l.due)).toEqual(a.result.lines.map((l) => l.due));
    }
  });
});

describe("an 'I paid' tick is saved and shown to the organiser", () => {
  async function squared() {
    const { world, card } = await setup();
    const a = computeSplit(draft({ total: "11,680" }));
    if (!a.ok) throw new Error("split");
    const made = await createSquareUp(world.api(ME), PLAN, a.input, "+254700000001", "Saffron Yard");
    if (!made.ok) throw new Error(made.message);
    return { world, card, su: made.squareUp };
  }
  const collectorHtml = (card: NightCard, su: SquareUpView) =>
    html(<CollectorView card={card} su={su} names={NAMES} busy={null} error={null} postBusy={false} postError={null} restartError={null} onAct={() => undefined} onPostAgain={() => undefined} onRestart={() => undefined} />);

  it("the payer's tick is one saved call, and the organiser's next read shows it, still owed until they confirm", async () => {
    const { world, card } = await squared();
    expect(outstanding((await loadSquareUp(world.api(ME), PLAN) as { squareUp: SquareUpView }).squareUp)).toBe(2920 * 3);
    // Wanjiru taps "I've paid": one call, saved on the server.
    const ticked = await sendShareAction(world.api(WANJIRU), PLAN, WANJIRU, "mark_paid");
    expect(ticked.ok).toBe(true);
    expect(world.callsTo("squareUpShare")).toHaveLength(1);
    expect(world.callsTo("squareUpShare")[0]!.req).toEqual({ params: { planId: PLAN, userId: WANJIRU }, body: { action: "mark_paid" } });
    // The organiser reads it again (the page does so every 15 seconds) and sees the tick.
    const read = await loadSquareUp(world.api(ME), PLAN);
    expect(read.kind).toBe("ready");
    const su = (read as { squareUp: SquareUpView }).squareUp;
    expect(su.lines.find((l) => l.userId === WANJIRU)!.state).toBe("marked_paid");
    const out = text(collectorHtml(card, su));
    expect(out).toContain("Wanjiru");
    expect(out).toContain("Says paid · waiting for you to confirm");
    expect(out).toContain("You're still owed KSh 8,760"); // a tick is not money received
    // The organiser confirms: now it is paid.
    const confirmed = await sendShareAction(world.api(ME), PLAN, WANJIRU, "confirm");
    expect(confirmed.ok && confirmed.squareUp.lines.find((l) => l.userId === WANJIRU)!.state).toBe("confirmed");
    expect(text(collectorHtml(card, (confirmed as { squareUp: SquareUpView }).squareUp))).toContain("You're still owed KSh 5,840");
  });

  it("only the person who owes a share can tick it, and only the organiser can confirm", async () => {
    const { world } = await squared();
    const other = await sendShareAction(world.api(OTIENO), PLAN, WANJIRU, "mark_paid");
    expect(other).toEqual({ ok: false, message: "Only the person who owes a share can mark it paid." });
    const notOrganiser = await sendShareAction(world.api(WANJIRU), PLAN, WANJIRU, "confirm");
    expect(notOrganiser).toEqual({ ok: false, message: "Only the person who paid the bill can do that." });
    const su = ((await loadSquareUp(world.api(ME), PLAN)) as { squareUp: SquareUpView }).squareUp;
    expect(su.lines.find((l) => l.userId === WANJIRU)!.state).toBe("owed");
  });

  it("the payer's page says the amount, who gets it and what happens next before any tap, and never asks for a card or PIN", async () => {
    const { world } = await squared();
    const n = await loadNight(world.api(WANJIRU), PLAN, WANJIRU);
    if (n.kind !== "ready") throw new Error("card");
    const su = ((await loadSquareUp(world.api(WANJIRU), PLAN)) as { squareUp: SquareUpView }).squareUp;
    const out = html(<PayerView card={n.card} su={su} names={NAMES} busy={false} error={null} onCopy={async () => true} onMarkPaid={() => undefined} onPaidCash={() => undefined} />);
    const t = text(out);
    expect(t).toContain("You pay Amani");
    expect(t).toContain("KSh 2,920");
    expect(t).toContain("+254 700 000 001");
    expect(t).toContain("Copy number");
    expect(t).toContain("Copy amount");
    expect(t).toContain("I've paid KSh 2,920");
    expect(t).toContain("Plansy never touches the money and never asks for your PIN");
    expect(out).not.toMatch(/<input/);
    expect(out).not.toMatch(/type="password"/i);
  });

  it("after the tick, the payer sees they are waiting; the organiser's confirmation shows as paid", async () => {
    const { world } = await squared();
    await sendShareAction(world.api(WANJIRU), PLAN, WANJIRU, "mark_paid");
    const n = await loadNight(world.api(WANJIRU), PLAN, WANJIRU);
    if (n.kind !== "ready") throw new Error("card");
    const su1 = ((await loadSquareUp(world.api(WANJIRU), PLAN)) as { squareUp: SquareUpView }).squareUp;
    const waiting = text(html(<PayerView card={n.card} su={su1} names={NAMES} busy={false} error={null} onCopy={async () => true} onMarkPaid={() => undefined} onPaidCash={() => undefined} />));
    expect(waiting).toContain("Waiting for Amani");
    expect(waiting).not.toContain("I've paid KSh");
    await sendShareAction(world.api(ME), PLAN, WANJIRU, "confirm");
    const su2 = ((await loadSquareUp(world.api(WANJIRU), PLAN)) as { squareUp: SquareUpView }).squareUp;
    expect(text(html(<PayerView card={n.card} su={su2} names={NAMES} busy={false} error={null} onCopy={async () => true} onMarkPaid={() => undefined} onPaidCash={() => undefined} />))).toContain("Amani confirmed your KSh 2,920");
  });

  it("a failed tick says so and the same tap can be tried again", async () => {
    const { world } = await squared();
    world.failNext("squareUpShare");
    const bad = await sendShareAction(world.api(WANJIRU), PLAN, WANJIRU, "mark_paid");
    expect(bad).toEqual({ ok: false, message: "That didn't work on our side. Try again in a moment." });
    expect((await sendShareAction(world.api(WANJIRU), PLAN, WANJIRU, "mark_paid")).ok).toBe(true);
    const n = await loadNight(world.api(WANJIRU), PLAN, WANJIRU);
    if (n.kind !== "ready") throw new Error("card");
    const su = ((await loadSquareUp(world.api(WANJIRU), PLAN)) as { squareUp: SquareUpView }).squareUp;
    const out = text(html(<PayerView card={n.card} su={su} names={NAMES} busy={false} error="That didn't work on our side. Try again in a moment." onCopy={async () => true} onMarkPaid={() => undefined} onPaidCash={() => undefined} />));
    expect(out).toContain("That didn't work on our side");
  });

  it("someone who owed deleted their account: their part stays with the amount, and the payer is told (pxleftshare)", async () => {
    const { world, card } = await squared();
    const now = ((await loadSquareUp(world.api(ME), PLAN)) as { squareUp: SquareUpView }).squareUp;
    const part = "77777777-0000-4000-8000-000000000001";
    const su = SquareUpViewShape.parse({ ...now, lines: now.lines.map((l) => (l.userId === OTIENO ? { ...l, userId: part, left: true } : l)) });
    const out = collectorHtml(card, su);
    const t = text(out);
    expect(t).toContain(`split evenly by ${now.lines.length}`);
    expect(t).toContain("Someone in this split deleted their account. Their KSh 2,920 is still in the bill. Ask them for it yourself, or let them off.");
    expect(text(out.slice(out.indexOf(`share-${part}`) - 1))).toContain("Someone who left Not paid yet KSh 2,920");
    expect(outstanding(su)).toBe(outstanding(now));
    expect(messageFromView(su, NAMES)).toContain("Someone who left KSh 2,920");
    // Once they are let off there is nothing left to say about it.
    expect(text(collectorHtml(card, { ...su, lines: su.lines.map((l) => (l.left ? { ...l, state: "waived" as const } : l)) }))).not.toContain("deleted their account");
    expect(leftNote([{ left: true, state: "owed", due: 100 }, { left: true, state: "marked_paid", due: 50 }, { left: false, state: "owed", due: 9 }]))
      .toBe("2 people in this split deleted their accounts. Their parts, KSh 150 in all, are still in the bill. KSh 50 of it was marked as paid: check if it arrived, then confirm it. Ask for the rest yourself, or let them off.");
    // Somebody who said they paid is not to be asked for it again.
    expect(leftNote([{ left: true, state: "marked_paid", due: 1800 }]))
      .toBe("Someone in this split deleted their account. Their KSh 1,800 is still in the bill. They said they paid it. Check if it arrived, then confirm it or let them off.");
    expect(leftNote([{ left: true, state: "marked_paid", due: 100 }, { left: true, state: "marked_paid", due: 50 }]))
      .toBe("2 people in this split deleted their accounts. Their parts, KSh 150 in all, are still in the bill. They said they paid. Check if it arrived, then confirm each part or let them off.");
    expect(leftNote([{ left: true, state: "owed", due: 100 }, { left: true, state: "owed", due: 50 }]))
      .toBe("2 people in this split deleted their accounts. Their parts, KSh 150 in all, are still in the bill. Ask them yourself, or let them off.");
    // The others see the line too, without the note.
    const n = await loadNight(world.api(WANJIRU), PLAN, WANJIRU);
    if (n.kind !== "ready") throw new Error("card");
    const payer = text(html(<PayerView card={n.card} su={su} names={NAMES} busy={false} error={null} onCopy={async () => true} onMarkPaid={() => undefined} onPaidCash={() => undefined} />));
    expect(payer).toContain("Someone who left Not paid yet KSh 2,920");
    expect(payer).not.toContain("deleted their account");
  });

  it("the person who paid deleted their account after everyone paid: their own line says they paid the bill (pxleftshare)", async () => {
    const { world } = await squared();
    const now = ((await loadSquareUp(world.api(ME), PLAN)) as { squareUp: SquareUpView }).squareUp;
    const su = SquareUpViewShape.parse({ ...now, collectorId: null, status: "settled", payTo: null,
      lines: now.lines.map((l) => ({ ...l, state: "confirmed", ...(l.userId === ME ? { userId: "00000000-0000-0000-0000-000000000000", left: true } : {}) })) });
    const n = await loadNight(world.api(WANJIRU), PLAN, WANJIRU);
    if (n.kind !== "ready") throw new Error("card");
    const t = text(html(<PayerView card={n.card} su={su} names={NAMES} busy={false} error={null} onCopy={async () => true} onMarkPaid={() => undefined} onPaidCash={() => undefined} />));
    expect(t).toContain("A former member Paid the bill KSh 2,920");
  });

  it("the settled Square up shows everyone as paid and no number", async () => {
    const { world, card } = await squared();
    for (const id of [WANJIRU, OTIENO, ACHIENG]) {
      await sendShareAction(world.api(id), PLAN, id, "mark_paid");
      await sendShareAction(world.api(ME), PLAN, id, "confirm");
    }
    const su = ((await loadSquareUp(world.api(ME), PLAN)) as { squareUp: SquareUpView }).squareUp;
    expect(su.status).toBe("settled");
    expect(su.payTo).toBeNull();
    const out = text(collectorHtml(card, su));
    expect(out).toContain("All squared up");
    expect(out).toContain("Everyone is squared up.");
    expect(out).not.toContain("Start over");
  });

  it("a settled Square up whose payer deleted their account still opens for the others (pf37a)", async () => {
    const { world, card } = await setup({}, WANJIRU);
    const a = computeSplit(draft({ total: "11,680" }));
    if (!a.ok) throw new Error("split");
    const made = await createSquareUp(world.api(ME), PLAN, a.input, "+254700000001", "Saffron Yard");
    if (!made.ok) throw new Error(made.message);
    const su = SquareUpViewShape.parse({
      ...made.squareUp, collectorId: null, status: "settled", payTo: null,
      lines: made.squareUp.lines.filter((l) => l.userId !== ME).map((l) => ({ ...l, state: "confirmed" })),
    });
    const out = text(html(<PayerView card={card} su={su} names={NAMES} busy={false} error={null} onCopy={async () => true} onMarkPaid={() => undefined} onPaidCash={() => undefined} />));
    expect(out).toContain("A former member confirmed your KSh 2,920");
    expect(out).not.toContain("The organiser");
    expect(outstanding(su)).toBe(0);
    expect(messageFromView(su, NAMES)).toContain("A former member");
  });

  it("the payer is gone before everyone paid: the others read the bill, with no number and one thing to tap (pf37a)", async () => {
    const { world, card } = await setup({}, WANJIRU);
    const a = computeSplit(draft({ total: "11,680" }));
    if (!a.ok) throw new Error("split");
    const made = await createSquareUp(world.api(ME), PLAN, a.input, "+254700000001", "Saffron Yard");
    if (!made.ok) throw new Error(made.message);
    const su = SquareUpViewShape.parse({
      ...made.squareUp, collectorId: null, payTo: null, payerGone: true,
      lines: made.squareUp.lines.map((l) => (l.userId === OTIENO ? { ...l, state: "marked_paid", paidIn: "cash" } : l.userId === ACHIENG ? { ...l, state: "confirmed" } : l)),
    });
    const stay = { [WANJIRU]: "Wanjiru", [OTIENO]: "Otieno", [ACHIENG]: "Achieng" }; // the payer is not in the plan any more
    const out = html(<PayerGoneView card={card} su={su} names={stay} onStartNew={() => undefined} />);
    const t = text(out);
    expect(t).toContain("The person who paid this bill left the plan or deleted their account");
    expect(t).not.toContain("no longer in the plan"); // wrong once they come back (pxbill)
    expect(t).not.toContain("Only the organiser"); // no guests in this one
    expect(t).toContain("Your part: KSh 2,920. Not paid yet.");
    expect(t).toContain("Says paid in cash, not confirmed");
    expect(t).toContain("A former member");
    expect(t).toContain("Bill KSh 11,680");
    expect(out.match(/<button/g)).toHaveLength(1);
    expect(t).toContain("Start a new one");
    expect(t).not.toContain("+254");
  });

  it("a closed bill with guests by link: other members read that only the organiser can include them (pxbill)", async () => {
    const guest = "66666666-0000-4000-8000-000000000001";
    const draw = async (as: string) => {
      const { world, card } = await setup({}, as);
      const a = computeSplit(draft({ total: "11,680" }));
      if (!a.ok) throw new Error("split");
      const made = await createSquareUp(world.api(ME), PLAN, a.input, "+254700000001", "Saffron Yard");
      if (!made.ok) throw new Error(made.message);
      const su = SquareUpViewShape.parse({
        ...made.squareUp, collectorId: null, payTo: null, payerGone: true,
        lines: made.squareUp.lines.map((l) => (l.userId === ACHIENG ? { ...l, userId: guest, guest: true, name: "Testguest" } : l)),
      });
      return { card, t: text(html(<PayerGoneView card={card} su={su} names={NAMES} onStartNew={() => undefined} />)) };
    };
    const member = await draw(WANJIRU);
    expect(member.card.myRole).not.toBe("organiser");
    expect(member.t).toContain("Testguest (guest)");
    expect(member.t).toContain("Only the organiser can include guests who came by the link. Ask them to start the new one.");
    const organiser = await draw(ME);
    expect(organiser.card.myRole).toBe("organiser");
    expect(organiser.t).not.toContain("Only the organiser");
  });

  it("reminders: at most two per person, noted on the route, and start over only while nobody has paid", async () => {
    const { world } = await squared();
    expect((await sendShareAction(world.api(ME), PLAN, OTIENO, "remind")).ok).toBe(true);
    expect((await sendShareAction(world.api(ME), PLAN, OTIENO, "remind")).ok).toBe(true);
    const su = ((await loadSquareUp(world.api(ME), PLAN)) as { squareUp: SquareUpView }).squareUp;
    const line = su.lines.find((l) => l.userId === OTIENO)!;
    expect(canRemind(line)).toBe(false);
    expect((await sendShareAction(world.api(ME), PLAN, OTIENO, "remind")).ok).toBe(false);
    expect(anyonePaid(su)).toBe(false);
    await sendShareAction(world.api(WANJIRU), PLAN, WANJIRU, "mark_paid");
    expect(await discardSquareUp(world.api(ME), PLAN)).toEqual({ ok: false, message: "Someone has already paid, so this Square up can't start over." });
  });
});

describe("Square up has loading, empty, offline and error states", () => {
  it("empty: no Square up yet gives the calculator, with nothing worked out until a bill is typed", async () => {
    const { world, card } = await setup();
    expect(await loadSquareUp(world.api(ME), PLAN)).toEqual({ kind: "ready", squareUp: null });
    const out = html(<SetupView card={card} busy={false} error={null} onShare={() => undefined} />);
    expect(out).toContain('data-testid="square-up-setup"');
    expect(text(out)).toContain("Type the bill total.");
    expect(text(out)).toContain("Who paid the bill?");
    expect(text(out)).toContain("Nobody pays through Plansy");
  });

  it("offline and error are told apart, with a plain message", async () => {
    const { world } = await setup();
    world.setOffline(true);
    const off = await loadSquareUp(world.api(ME), PLAN);
    expect(off).toMatchObject({ kind: "error", offline: true });
    expect(text(html(<ProblemBlock offline message={(off as { message: string }).message} onRetry={() => undefined} />))).toContain("You're offline");
    world.setOffline(false);
    world.failNext("getSquareUp", new ApiCallError(500, "internal", "stack trace here"));
    const bad = await loadSquareUp(world.api(ME), PLAN);
    expect(bad).toMatchObject({ kind: "error", offline: false });
    expect(JSON.stringify(bad)).not.toContain("stack trace");
    expect(text(html(<ProblemBlock offline={false} message={(bad as { message: string }).message} onRetry={() => undefined} />))).toContain("Your votes and plans are safe.");
  });

  it("a person not in the plan gets no Square up and no plan data", async () => {
    const { world } = await setup();
    expect(await loadSquareUp(world.api(STRANGER), PLAN)).toEqual({ kind: "no_access" });
    expect(text(html(<NoAccess />))).toContain("We can't find that plan");
    const a = computeSplit(draft({ total: "100" }));
    if (!a.ok) throw new Error("split");
    const made = await createSquareUp(world.api(STRANGER), PLAN, a.input, "+254700000001", null);
    expect(made).toEqual({ ok: false, message: "No such Plan." });
  });

  it("a failed share says why, and a refused one can be tried again", async () => {
    const { world } = await setup();
    const a = computeSplit(draft({ total: "1,000" }));
    if (!a.ok) throw new Error("split");
    world.failNext("createSquareUp");
    expect((await createSquareUp(world.api(ME), PLAN, a.input, "+254700000001", null))).toEqual({ ok: false, message: "That didn't work on our side. Try again in a moment." });
    expect((await createSquareUp(world.api(ME), PLAN, a.input, "+254700000001", null)).ok).toBe(true);
    // A second one while one is open is the route's 409, in its own words.
    expect((await createSquareUp(world.api(ME), PLAN, a.input, "+254700000001", null))).toMatchObject({ ok: false, message: "This Plan already has a Square up. Start over first." });
    // The page's error shows in the setup view.
    const n = await loadNight(world.api(ME), PLAN, ME);
    if (n.kind !== "ready") throw new Error("card");
    expect(text(html(<SetupView card={n.card} busy={false} error="That didn't work on our side. Try again in a moment." onShare={() => undefined} />))).toContain("That didn't work on our side");
  });

  it("the crew message did not post: the organiser's view says so and offers to post again", async () => {
    const { world, card } = await setup();
    const a = computeSplit(draft({ total: "11,680" }));
    if (!a.ok) throw new Error("split");
    const made = await createSquareUp(world.api(ME), PLAN, a.input, "+254700000001", "Saffron Yard");
    if (!made.ok) throw new Error("create");
    expect(made.squareUp.postedAt).toBeNull();
    const out = text(html(<CollectorView card={card} su={made.squareUp} names={NAMES} busy={null} error={null} postBusy={false} postError={null} restartError={null} onAct={() => undefined} onPostAgain={() => undefined} onRestart={() => undefined} />));
    expect(out).toContain("Your crew hasn't seen the split yet");
    expect(out).toContain("Post in the plan chat");
    // Posting works: the chat has the words, and the route notes it.
    const msg = messageFromView(made.squareUp, NAMES);
    expect(await postToChat(world.api(ME), PLAN, msg)).toBe(true);
    const noted = await notePosted(world.api(ME), PLAN);
    expect(noted.ok && noted.squareUp.postedAt).not.toBeNull();
    expect(world.chat[0]).toBe("Square up for Saffron Yard: KSh 11,680 in all. Wanjiru KSh 2,920, Otieno KSh 2,920, Achieng KSh 2,920. Please send it to Amani on M-Pesa: +254 700 000 001. Then tap \"I've paid\" in Plansy.");
    expect(await discardSquareUp(world.api(ME), PLAN)).toEqual({ ok: true });
    expect(await loadSquareUp(world.api(ME), PLAN)).toEqual({ kind: "ready", squareUp: null });
  });

  it("a plan that is not decided has no night and no Square up from the route", async () => {
    const { world } = await setup({ status: "voting", noWinner: true });
    const a = computeSplit(draft({ total: "100" }));
    if (!a.ok) throw new Error("split");
    expect(await createSquareUp(world.api(ME), PLAN, a.input, "+254700000001", null)).toEqual({ ok: false, message: "Square up opens once the Plan is decided." });
  });
});

describe("Square up never moves money and never asks for a card or PIN", () => {
  it("the setup page asks only for the bill, the people and the organiser's own M-Pesa number", async () => {
    const { card } = await setup();
    const out = html(<SetupView card={card} busy={false} error={null} onShare={() => undefined} />);
    const labels = [...out.matchAll(/<label[^>]*>([^<]*)<\/label>/g)].map((m) => m[1]);
    expect(labels).toEqual(["Bill total (KSh)", "Your M-Pesa number"]);
    expect(out).not.toMatch(/cvv|card number|expiry|password|\bpin\b(?! never)/i);
  });

  it("the folder calls only the plan, night, Square up, chat and album routes (no payment route)", () => {
    const dir = join(process.cwd(), "app/(consumer)/night/_night");
    const src = readdirSync(dir).filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
    const called = [...src.matchAll(/api\.call\("([A-Za-z]+)"/g)].map((m) => m[1]);
    expect(new Set(called)).toEqual(new Set(["getPlan", "listPitches", "getResult", "getPlace", "getNight", "nightHere", "nightHomeSafe", "nightAskHomeSafe", "getSquareUp", "createSquareUp", "squareUpShare", "squareUpPosted", "discardSquareUp", "postMessage",
      // pt4: whether an event can be booked in the friends' test.
      "getEvent",
      // pt40: the organiser's list of guests by link, so they can be in the split.
      "listPlanGuests",
      // pt41: the shared album on a happened plan.
      "getAlbum", "startAlbumPhoto", "finishAlbumPhoto", "removeAlbumPhoto", "reportAlbumPhoto"]));
    // No STK push, Daraja, payment intent, till or card code in the folder (the maths copy is B23's calculator).
    const code = readdirSync(dir).filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(join(dir, f), "utf8")).join("\n").replace(/\/\/.*$/gm, "");
    expect(code).not.toMatch(/stk|daraja|paymentIntent|createIntent|@tonightly\/payments|type="password"/i);
  });

  it("the split is sent to the route as words and numbers only", () => {
    const a = computeSplit(draft({ mode: "by_item", tip: 10, items: [item("a", "100", [ME, WANJIRU])] }));
    if (!a.ok) throw new Error("split");
    expect(JSON.stringify(toContractSplit(a.input))).not.toMatch(/phone|number/i);
  });
});

describe("small helpers", () => {
  it("formats and reads numbers", () => {
    expect(formatKsh(11680)).toBe("KSh 11,680");
    expect(parseAmount("KSh 11 680.5")).toBe(1168050);
    expect(parseAmount("1e5")).toBeNull();
    expect(normalisePhone("0712 345 678")).toBe("+254712345678");
    expect(normalisePhone("+254 712 345 678")).toBe("+254712345678");
    expect(normalisePhone("712345678")).toBe("+254712345678");
    expect(normalisePhone("12345")).toBeNull();
    expect(normalisePhone("0712abc678")).toBeNull();
  });
  it("share lines and messages", () => {
    expect(shareLine("marked_paid", { collector: false, me: false, collectorName: "Amani" }).text).toBe("Says paid · waiting for Amani to confirm");
    expect(shareLine("owed", { collector: false, me: true, collectorName: "Amani" }).text).toBe("Not paid yet");
    expect(splitMessage({ venue: null, collector: "Amani", payTo: "+254 700 000 001", lines: [], total: 500 })).toBe('Square up: KSh 500 in all. Please send it to Amani on M-Pesa: +254 700 000 001. Then tap "I\'ve paid" in Plansy.');
  });
});

describe("pt40: charges in proportion, paid in cash, and guests by link", () => {
  const GUEST = "abababab-abab-4bab-8bab-abababababab";
  const withGuest = { members: [ME, WANJIRU], linkGuests: [{ id: GUEST, name: "Kiptoo" }] };

  it("service charge and VAT go with what each person had, and the shares still add up", () => {
    const a = computeSplit(draft({ mode: "by_item", members: [ME, WANJIRU], items: [item("steak", "3,000", [ME]), item("chai", "1,000", [WANJIRU])], service: "400", vat: "640" }));
    if (!a.ok) throw new Error(a.message);
    expect(a.result.lines.map((l) => l.share)).toEqual([3780, 1260]);
    expect(sum(a.result.lines.map((l) => l.share))).toBe(a.result.totalShillings);
    expect(toContractSplit(a.input)).toMatchObject({ extrasSplit: "proportional", extras: [{ label: "Service charge", amountCents: 40000 }, { label: "VAT", amountCents: 64000 }] });
  });

  it("every awkward charge still adds up, a blank or zero charge is none, and a wrong one is said", () => {
    const base = { mode: "by_item" as const, members: [ME, WANJIRU, OTIENO], items: [item("a", "333.33", [ME]), item("b", "1", [WANJIRU]), item("c", "999.99")] };
    for (const service of ["0.01", "1", "99.99", "133.37"]) for (const vat of ["", "0", "213.33"]) for (const tip of [0, 5, 15] as const) {
      const a = computeSplit(draft({ ...base, service, vat, tip }));
      if (!a.ok) throw new Error(a.message);
      expect(sum(a.result.lines.map((l) => l.share))).toBe(a.result.totalShillings);
    }
    const none = computeSplit(draft({ ...base, service: " ", vat: "0" }));
    expect(none.ok && "extras" in none.input).toBe(false);
    expect(computeSplit(draft({ ...base, service: "ten" }))).toEqual({ ok: false, message: "Type the service charge as an amount, like 450." });
    expect(computeSplit(draft({ ...base, vat: "-1" }))).toEqual({ ok: false, message: "Type the VAT as an amount, like 450." });
  });

  it("only the organiser lists guests; out and unapproved guests are left out; a failure is said", async () => {
    const world = makeWorld({ members: [ME, WANJIRU], linkGuests: [{ id: GUEST, name: "Kiptoo" }, { id: OTIENO, name: "Gone", state: "out" }, { id: ACHIENG, name: "Waiting", approved: false }] });
    expect(await loadLinkGuests(world.api(ME), PLAN)).toEqual({ kind: "ok", guests: [{ id: GUEST, name: "Kiptoo", state: "in" }] });
    expect(await loadLinkGuests(world.api(WANJIRU), PLAN)).toEqual({ kind: "ok", guests: [] });
    world.failNext("listPlanGuests");
    expect(await loadLinkGuests(world.api(ME), PLAN)).toMatchObject({ kind: "error" });
  });

  it("the organiser can put a guest in the split, but not as the one who paid the bill", async () => {
    const { card } = await setup(withGuest);
    const out = html(<SetupView card={card} guests={[{ id: GUEST, name: "Kiptoo", state: "in" }]} busy={false} error={null} onShare={() => undefined} />);
    expect(text(out).split("Kiptoo (guest)").length - 1).toBe(1); // the "in the split" chips only
    expect(text(out)).toContain("Who's in the split · 3");
    expect(text(out)).toContain("Guests in the split see it on the plan link.");
  });

  it("a guest's share is named, has no reminder, and is marked paid in cash by the one who paid", async () => {
    const { world, card } = await setup(withGuest);
    const a = computeSplit(draft({ total: "3,000", members: [ME, WANJIRU, GUEST] }));
    if (!a.ok) throw new Error(a.message);
    const made = await createSquareUp(world.api(ME), PLAN, a.input, "+254700000001", null);
    if (!made.ok) throw new Error(made.message);
    expect(messageFromView(made.squareUp, NAMES)).toContain("Kiptoo KSh 1,000");
    const cash = await sendShareAction(world.api(ME), PLAN, GUEST, "paid_cash");
    if (!cash.ok) throw new Error(cash.message);
    expect(cash.squareUp.lines.find((l) => l.userId === GUEST)).toMatchObject({ state: "confirmed", paidIn: "cash" });
    const out = text(html(<CollectorView card={card} su={cash.squareUp} names={NAMES} busy={null} error={null} postBusy={false} postError={null} restartError={null} onAct={() => undefined} onPostAgain={() => undefined} onRestart={() => undefined} />));
    expect(out).toContain("Kiptoo (guest)");
    expect(out).toContain("Paid in cash · you confirmed");
  });

  it("a member can say they paid in cash, and it waits for the one who paid the bill", async () => {
    const { world, card } = await setup(withGuest);
    const a = computeSplit(draft({ total: "2,000", members: [ME, WANJIRU] }));
    if (!a.ok) throw new Error(a.message);
    const made = await createSquareUp(world.api(ME), PLAN, a.input, "+254700000001", null);
    if (!made.ok) throw new Error(made.message);
    const view = (su: SquareUpView) => text(html(<PayerView card={{ ...card, myId: WANJIRU }} su={su} names={NAMES} busy={false} error={null} onCopy={async () => true} onMarkPaid={() => undefined} onPaidCash={() => undefined} />));
    expect(view(made.squareUp)).toContain("I paid in cash");
    const said = await sendShareAction(world.api(WANJIRU), PLAN, WANJIRU, "paid_cash");
    if (!said.ok) throw new Error(said.message);
    expect(view(said.squareUp)).toContain("You said you paid in cash. Amani confirms it.");
    expect(view(said.squareUp)).toContain("Says paid in cash · waiting for Amani to confirm");
  });
});

describe("Square up says why, and only what is true (pwfix7)", () => {
  const open = async () => {
    const { world, card } = await setup({}, ME);
    const a = computeSplit(draft({ total: "11,680" }));
    if (!a.ok) throw new Error("split");
    const made = await createSquareUp(world.api(ME), PLAN, a.input, "+254700000001", "Saffron Yard");
    if (!made.ok) throw new Error(made.message);
    return { world, card, su: made.squareUp };
  };
  const nothing = () => undefined;
  const collectorView = (card: NightCard, su: SquareUpView) =>
    text(html(<CollectorView card={card} su={su} names={NAMES} busy={null} error={null} postBusy={false} postError={null} restartError={null} onAct={nothing} onPostAgain={nothing} onRestart={nothing} />));
  const payerView = async (world: Awaited<ReturnType<typeof open>>["world"], su: SquareUpView, mine: Partial<NightCard> = {}) => {
    const n = await loadNight(world.api(WANJIRU), PLAN, WANJIRU);
    if (n.kind !== "ready") throw new Error("card");
    return text(html(<PayerView card={{ ...n.card, ...mine }} su={su} names={NAMES} busy={false} error={null} onCopy={async () => true} onMarkPaid={nothing} onPaidCash={nothing} />));
  };
  const withLine = (su: SquareUpView, id: string, change: object) => SquareUpViewShape.parse({ ...su, lines: su.lines.map((l) => (l.userId === id ? { ...l, ...change } : l)) });

  it("payer view of a refused share says so, before they send again", async () => {
    const { world, su } = await open();
    const out = await payerView(world, withLine(su, WANJIRU, { notArrived: "mpesa" }));
    expect(out).toContain("Amani says it hasn't arrived. Check your M-Pesa message before you send it again.");
    const cash = await payerView(world, withLine(su, WANJIRU, { notArrived: "cash" }));
    expect(cash).toContain("Amani says the cash hasn't arrived. Check with them before you pay again.");
    expect(await payerView(world, su)).not.toContain("hasn't arrived");
  });

  it("a bill with no number keeps the pay box: their M-Pesa, both ways to say they paid, and the payment that did not arrive", async () => {
    const { world, su } = await open();
    const out = await payerView(world, withLine({ ...su, payTo: null }, WANJIRU, { notArrived: "mpesa" }));
    expect(out).toContain("Send KSh 2,920 to Amani");
    expect(out).toContain("their M-Pesa");
    expect(out).toContain("In M-Pesa: Send money, KSh 2,920.");
    expect(out).toContain("I've paid KSh 2,920");
    expect(out).toContain("I paid in cash");
    expect(out).toContain("Amani says it hasn't arrived.");
    expect(out).toContain("Copy amount");
    expect(out).not.toContain("Copy number");
    expect(out).not.toContain("this number");
  });

  it("a bill with no number says to ask in the plan; one with a number does not", async () => {
    const { world, su } = await open();
    expect(await payerView(world, { ...su, payTo: null })).toContain("Ask in the plan how to pay them.");
    expect(await payerView(world, su)).not.toContain("Ask in the plan how to pay them.");
  });

  it("somebody who said they can't make it has no message box in the plan, so is not sent there", async () => {
    const { world, su } = await open();
    const out = await payerView(world, { ...su, payTo: null }, { myState: "out" });
    expect(out).toContain("Send KSh 2,920 to Amani");
    expect(out).not.toContain("Ask in the plan how to pay them.");
  });

  it.each(["cancelled", "expired"] as const)("a plan that is %s has no message box, so nobody is sent there", async (status) => {
    const { world, su } = await open();
    const out = await payerView(world, { ...su, payTo: null }, { status });
    expect(out).toContain("Send KSh 2,920 to Amani");
    expect(out).not.toContain("Ask in the plan how to pay them.");
  });

  it("with one share paid, the reason Start over is gone shows", async () => {
    const { card, su } = await open();
    const reason = "Someone has paid or says they have, so you can't start over.";
    expect(collectorView(card, su)).not.toContain(reason);
    expect(collectorView(card, withLine(su, WANJIRU, { state: "marked_paid" }))).toContain(reason);
  });

  it("a settled bill has no waiting line", async () => {
    const { card, su } = await open();
    const out = collectorView(card, SquareUpViewShape.parse({ ...su, status: "settled", postedAt: su.createdAt, payTo: null, lines: su.lines.map((l) => ({ ...l, state: "confirmed" })) }));
    expect(out).not.toContain("Tap their name");
  });
});
