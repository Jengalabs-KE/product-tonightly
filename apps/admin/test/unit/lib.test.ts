import { describe, expect, it } from "vitest";
import { coerceEdit, highlightEvidence, isUrgent, parseEvidence, sortQueue, type QueueRow } from "../../src/lib/queue.ts";
import { DEFAULT_TAKEDOWN_RULE, hm, parseTakedownRule, takedownClock } from "../../src/lib/countdown.ts";
import { canOpen, landingFor, screensFor, SCREENS } from "../../src/lib/roles.ts";
import { isStaleEvent, money, nairobiToday, relative, usd } from "../../src/lib/format.ts";
import { convert } from "../../src/components/ActionForm.tsx";

const NOW = new Date("2027-02-05T09:00:00Z"); // 12:00 in Nairobi
const h = (n: number) => new Date(NOW.getTime() + n * 3_600_000).toISOString();
const row = (id: string, o: Partial<QueueRow>): QueueRow => ({
  id, urgent: false, due_by: h(10), created_at: h(-5), state: "open", starts_at: null, kind: "event", ...o,
});

describe("queue order (F-11 step 1)", () => {
  it("puts events in the next 48 hours first, soonest first, then by due time", () => {
    const sorted = sortQueue([
      row("later-event", { starts_at: h(72), due_by: h(1) }),
      row("place", { kind: "place", due_by: h(2) }),
      row("tonight", { starts_at: h(9) }),
      row("tomorrow", { starts_at: h(30) }),
      row("flagged", { urgent: true, due_by: h(5) }),
    ], NOW);
    expect(sorted.map((r) => r.id)).toEqual(["flagged", "tonight", "tomorrow", "later-event", "place"]);
  });

  it("an event becomes urgent as the clock moves, even if the writer did not flag it", () => {
    const r = row("x", { starts_at: h(50) });
    expect(isUrgent(r, NOW)).toBe(false);
    expect(isUrgent(r, new Date(NOW.getTime() + 3 * 3_600_000))).toBe(true);
  });
});

describe("evidence highlighting (F-11 step 2)", () => {
  it("marks each field's words where they first appear, case-insensitive, without overlaps", () => {
    const text = "AMAPIANO FRIDAY at Pulse Club, Westlands. Amapiano Friday tickets KSh 1,000.";
    const segs = highlightEvidence(text, { title: "Amapiano Friday", venue_text: "Pulse Club", price: "Friday at Pulse" });
    expect(segs.map((s) => s.text).join("")).toBe(text);
    expect(segs.filter((s) => s.field).map((s) => [s.field, s.text])).toEqual([
      ["title", "AMAPIANO FRIDAY"],
      ["venue_text", "Pulse Club"],
    ]);
  });

  it("reads quotes given as strings or as { quote } and ignores junk", () => {
    expect(parseEvidence({ text: "x", fields: { a: "one", b: { quote: "two" }, c: 3, d: { q: 1 } } })).toEqual({
      text: "x", url: undefined, poster_url: undefined, organiser_contact: undefined, notes: [], fields: { a: "one", b: "two" },
    });
    expect(parseEvidence(null).fields).toEqual({});
  });

  it("keeps the writer's notes, and drops what is not text", () => {
    const note = "may be a removed listing: check before publishing";
    expect(parseEvidence({ notes: [note, "", 3, null, "new venue"] }).notes).toEqual([note, "new venue"]);
    expect(parseEvidence({ notes: note }).notes).toEqual([note]);
    expect(parseEvidence({ notes: { a: 1 } }).notes).toEqual([]);
  });

  it("keeps the two places of a duplicate question", () => {
    const ev = parseEvidence({ text: "Possible duplicate", keep_id: "a", hide_id: "b", next_step: "Merge or reject", dedupe_pair: "a|b" });
    expect([ev.keep_id, ev.hide_id, ev.next_step]).toEqual(["a", "b", "Merge or reject"]);
  });
});

describe("edits typed by a curator", () => {
  it("turns numbers and Nairobi times into stored values", () => {
    expect(coerceEdit("price_from_minor", "1,500")).toBe(150_000);
    expect(coerceEdit("starts_at", "2027-02-12T21:00")).toBe("2027-02-12T18:00:00.000Z");
    expect(coerceEdit("title", "  Taarab night ")).toBe("Taarab night");
    expect(coerceEdit("title", "  ")).toBeNull();
    expect(() => coerceEdit("age_limit", "eighteen")).toThrow();
  });

  it("a start typed day first with slashes is refused, not read as another month (pxdrill)", () => {
    for (const v of ["05/03/2027", "05/03/2027 19:00", "5.3.2027 19:00"]) expect(() => coerceEdit("starts_at", v)).toThrow(/year first/);
    expect(coerceEdit("starts_at", "2027-03-05T19:00:00+03:00")).toBe("2027-03-05T16:00:00.000Z");
  });

  it("the form converts shillings, dollars, yes/no and Nairobi times", () => {
    expect(convert("1,500", "minor", "price")).toBe(150_000);
    expect(convert("15", "usd", "cap")).toBe(15_000_000);
    expect(convert("true", "bool", "on")).toBe(true);
    expect(convert("false", "bool", "on")).toBe(false);
    expect(convert("2027-02-12T21:00", "datetime", "slot")).toBe("2027-02-12T18:00:00.000Z");
    expect(convert('{"paused":true}', "json", "changes")).toEqual({ paused: true });
    expect(() => convert("{", "json", "changes")).toThrow();
  });
});

describe("takedown clock (F-11 step 4)", () => {
  const t = (receivedH: number, state = "received") => ({ received_at: h(receivedH), due_at: h(receivedH + 24), state });
  it("counts down 24 hours, alerts from 4 hours, tells the founder at 20, and shows overdue", () => {
    expect(takedownClock(t(-1), NOW)).toMatchObject({ level: "ok", label: "23 h 00 min left" });
    expect(takedownClock(t(-5), NOW).level).toBe("alert");
    expect(takedownClock(t(-21), NOW)).toMatchObject({ level: "founder", label: "3 h 00 min left" });
    expect(takedownClock(t(-25), NOW)).toMatchObject({ level: "overdue", label: "Overdue by 1 h 00 min" });
    expect(takedownClock(t(-25, "removed"), NOW).level).toBe("closed");
    expect(hm(59 * 60_000)).toBe("59 min");
  });
  it("reads the rule from app_config and falls back safely", () => {
    expect(parseTakedownRule({ hours: 24, alerts_h: [2, 8], founder_alert_h: 18 })).toEqual({ hours: 24, alerts_h: [2, 8], founder_alert_h: 18 });
    expect(parseTakedownRule("nonsense")).toEqual(DEFAULT_TAKEDOWN_RULE);
    expect(parseTakedownRule({ alerts_h: [] }).alerts_h).toEqual(DEFAULT_TAKEDOWN_RULE.alerts_h);
  });
});

describe("screens per role (F-11 step 6)", () => {
  it("each role sees its screens; nobody else's", () => {
    expect(screensFor(["moderator"])).toEqual(["home", "moderation"]);
    expect(screensFor(["curator"])).not.toContain("bookings");
    expect(screensFor(["curator"])).not.toContain("moderation");
    expect(screensFor(["founder"])).toEqual(Object.keys(SCREENS));
    expect(canOpen("staff", ["ops"])).toBe(false);
    expect(screensFor([])).toEqual([]);
  });
  it("lands each role on its working screen", () => {
    expect(landingFor(["curator"])).toBe("/queue");
    expect(landingFor(["moderator"])).toBe("/moderation");
  });
});

describe("formatting", () => {
  it("shows money, costs, dates and relative times plainly", () => {
    expect(money(150_000)).toBe("KSh 1,500");
    expect(usd(3_800_000)).toBe("$3.80");
    expect(nairobiToday(new Date("2026-11-30T22:30:00Z"))).toBe("2026-12-01");
    expect(relative(h(2), NOW)).toBe("in 2 h 0 min");
    expect(relative(h(-0.5), NOW)).toBe("30 min ago");
  });
  it("marks events in the next 3 days not re-checked for 48 hours", () => {
    expect(isStaleEvent({ starts_at: h(24), last_checked: h(-49) }, NOW)).toBe(true);
    expect(isStaleEvent({ starts_at: h(24), last_checked: h(-2) }, NOW)).toBe(false);
    expect(isStaleEvent({ starts_at: h(100), last_checked: null }, NOW)).toBe(false);
  });
});
