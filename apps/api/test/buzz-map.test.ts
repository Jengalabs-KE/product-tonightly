/**
 * pui41: the words and rules of buzz on a place or event reply, with no database. The label and sources
 * here are made up. The contract test (test/contract/buzz.test.ts) runs the same rules through the API.
 */
import { BuzzField, BuzzResponse } from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import { buzzField, buzzReply, eventFlags, PILL_MAX, sheetField, usableLabel } from "../src/modules/buzz/map";
import type { BuzzLabel, BuzzSource } from "../../../packages/ranking/src/buzz";

const NOW = new Date("2026-12-04T12:00:00.000Z");
const ago = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000).toISOString();
const ID = "00000000-0000-4000-8000-0000000b4141";

function label(over: Partial<BuzzLabel> = {}): BuzzLabel {
  return {
    kind: "place", id: ID, label: "talked_about", mentions: 47, families: ["instagram", "plansy"], rising: false, plansyPeople: 0,
    ticket: null, byFamily: { instagram: { mentions: 41, voices: 23, points: 30 }, plansy: { mentions: 6, voices: 6, points: 6 } },
    newestAt: ago(3), asOf: ago(2), ...over,
  };
}
const selling = (seenHoursAgo: number) => label({
  kind: "event", label: "selling_fast", mentions: 0, families: [], byFamily: {},
  ticket: { signal: "few_left", source: "Mookh Test Tickets", seenAt: ago(seenHoursAgo) },
});
const src = (over: Partial<BuzzSource>): BuzzSource => ({
  family: "instagram", channel: "mention", source: "Test source", url: "https://example.test/a", mentions: 1, observedAt: ago(5), ...over,
});

describe("the buzz field", () => {
  it("words a talked-about label, rounded down in the pill, exact in mentions", () => {
    const f = buzzField(label({ mentions: 47 }), [], NOW)!;
    expect(f).toMatchObject({ label: "talked_about", pill: "40+ this week", mentions: 47, families: ["instagram", "plansy"], ticket: null });
    expect(f.line).toBe("40+ mentions this week · Instagram, Plansy");
    expect(f.spoken).toBe("40 plus mentions this week on Instagram and Plansy.");
    expect(f.asOf).toBe(ago(2));
    expect(BuzzField.safeParse(f).success).toBe(true);
  });

  it("rounds big counts down and keeps the pill within 32 characters, never zero", () => {
    for (const n of [10, 19, 99, 100, 127, 999, 1_340, 12_345, 99_999]) {
      const f = buzzField(label({ mentions: n, rising: true }), [], NOW)!;
      expect(f.pill.length).toBeGreaterThan(0);
      expect(f.pill.length).toBeLessThanOrEqual(PILL_MAX);
      expect(f.pill).not.toMatch(/(^|\D)0\+/);
      const shown = Number(f.pill.split("+")[0]!.replace(/,/g, ""));
      expect(shown).toBeGreaterThan(0);
      expect(shown).toBeLessThanOrEqual(n);
      expect(f.mentions).toBe(n);
    }
    expect(buzzField(label({ mentions: 1_340 }), [], NOW)!.pill).toBe("1,300+ this week");
  });

  it("a Saved on Plansy label says how many people, rounded down", () => {
    const f = buzzField(label({ label: "saved_on_plansy", mentions: 3, families: [], plansyPeople: 47 }), [], NOW)!;
    expect(f.pill).toBe("Saved by 40+");
    expect(f.mentions).toBe(3);
  });

  it("a Selling fast label carries its seller's name, signal and time", () => {
    const f = buzzField(selling(2), [], NOW)!;
    expect(f).toMatchObject({ label: "selling_fast", pill: "Selling fast", ticket: { signal: "few_left", source: "Mookh Test Tickets", seenAt: ago(2) } });
    expect(f.line).toBe("Selling fast · Mookh Test Tickets");
  });

  it("no label, too few mentions or no ticket: null, with no word of buzz", () => {
    expect(buzzField(null, [], NOW)).toBeNull();
    expect(buzzField(undefined, [], NOW)).toBeNull();
    expect(buzzField(label({ mentions: 9 }), [], NOW)).toBeNull();
    expect(buzzField(label({ label: "saved_on_plansy", plansyPeople: 4 }), [], NOW)).toBeNull();
    expect(buzzField(label({ label: "selling_fast", ticket: null }), [], NOW)).toBeNull();
    expect(buzzField(label({ asOf: "not a time" }), [], NOW)).toBeNull();
  });
});

describe("Selling fast ends 48 hours after the ticket signal", () => {
  it("is shown at 47 hours and gone after 48", () => {
    expect(usableLabel(selling(47), [], NOW)).not.toBeNull();
    expect(usableLabel(selling(47.9), [], NOW)).not.toBeNull();
    expect(usableLabel(selling(48.1), [], NOW)).toBeNull();
    expect(usableLabel(selling(200), [], NOW)).toBeNull();
    expect(buzzReply(selling(49), [], [], NOW)).toEqual({ buzz: null, sheet: null });
  });

  it("a ticket time that is not a time is no label", () => {
    const l = selling(1);
    l.ticket!.seenAt = "yesterday";
    expect(usableLabel(l, [], NOW)).toBeNull();
  });

  it("does not touch the other labels, which are not tied to a ticket signal", () => {
    expect(usableLabel(label({ asOf: ago(60) }), [], NOW)).not.toBeNull();
  });
});

describe("a warning wins over buzz", () => {
  it("hides the label for sold out, cancelled and not re-checked, and shows it for the other flags", () => {
    for (const flag of ["sold_out", "cancelled", "not_rechecked"]) {
      expect(buzzField(label(), [flag], NOW)).toBeNull();
      expect(buzzReply(label(), [src({})], ["18_plus", flag], NOW)).toEqual({ buzz: null, sheet: null });
    }
    expect(buzzField(label(), ["adults_only", "unconfirmed"], NOW)).not.toBeNull();
  });

  it("works out an event's flags from its own state", () => {
    const soon = new Date(NOW.getTime() + 24 * 3_600_000);
    const later = new Date(NOW.getTime() + 10 * 24 * 3_600_000);
    expect(eventFlags({ status: "scheduled", startsAt: soon, lastChecked: new Date(NOW.getTime() - 3_600_000) }, NOW)).toEqual([]);
    expect(eventFlags({ status: "sold_out", startsAt: soon, lastChecked: NOW }, NOW)).toEqual(["sold_out"]);
    expect(eventFlags({ status: "cancelled", startsAt: soon, lastChecked: NOW }, NOW)).toEqual(["cancelled"]);
    // Starts within 3 days and not looked at for 48 hours (or never): not re-checked.
    expect(eventFlags({ status: "scheduled", startsAt: soon, lastChecked: ago(49) }, NOW)).toEqual(["not_rechecked"]);
    expect(eventFlags({ status: "scheduled", startsAt: soon, lastChecked: null }, NOW)).toEqual(["not_rechecked"]);
    // An event more than 3 days away is not flagged for an old check.
    expect(eventFlags({ status: "scheduled", startsAt: later, lastChecked: ago(200) }, NOW)).toEqual([]);
    expect(eventFlags({ status: "sold_out", startsAt: soon.toISOString(), lastChecked: ago(60) }, NOW)).toEqual(["sold_out", "not_rechecked"]);
  });
});

describe("the sheet", () => {
  it("lists only http and https links, newest first", () => {
    const sources = [
      src({ source: "Old", url: "https://example.test/old", observedAt: ago(30) }),
      src({ source: "Script", url: "javascript:alert(1)", observedAt: ago(1) }),
      src({ source: "Plain", url: "http://example.test/plain", observedAt: ago(2) }),
      src({ source: "Ftp", url: "ftp://example.test/x", observedAt: ago(1) }),
      src({ source: "No link", url: null, observedAt: ago(1) }),
      src({ source: "New", url: "https://example.test/new", observedAt: ago(4) }),
    ];
    const s = sheetField(label(), sources, [], NOW)!;
    expect(s.links.map((l) => l.source)).toEqual(["Plain", "New", "Old"]);
    expect(s.links.every((l) => /^https?:\/\//.test(l.url))).toBe(true);
    expect(s.links.map((l) => l.when)).toEqual(["2 hours ago", "4 hours ago", "30 hours ago"]);
  });

  it("says exact counts, while the pill is rounded down", () => {
    const s = sheetField(label({ mentions: 47 }), [src({})], [], NOW)!;
    expect(s.families.map((f) => f.text)).toContain("Instagram: 41 posts by 23 accounts");
    expect(s.families.map((f) => f.text)).toContain("Plansy: 6 people saved, reviewed or shared it");
    expect(s.title).toBe("Where this buzz comes from");
    expect(s.footer).toContain("Updated 2 hours ago.");
    expect(s.footer.endsWith("Venues cannot pay for this.")).toBe(true);
    expect(s.ticketLine).toBeNull();
  });

  it("gives Selling fast its ticket line, with the seller named", () => {
    const s = sheetField(selling(1), [], [], NOW)!;
    expect(s.ticketLine).toBe("Mookh Test Tickets shows few tickets left · checked 1 hour ago");
  });

  it("is null when there is no label to show, and never leaks the sources of an item without one", () => {
    expect(sheetField(null, [src({})], [], NOW)).toBeNull();
    expect(sheetField(label({ mentions: 3 }), [src({})], [], NOW)).toBeNull();
    expect(buzzReply(null, [src({})], [], NOW)).toEqual({ buzz: null, sheet: null });
  });
});

describe("the reply", () => {
  it("has both buzz and sheet, or neither, and fits the contract", () => {
    const both = buzzReply(label(), [src({})], [], NOW);
    expect(both.buzz).not.toBeNull();
    expect(both.sheet).not.toBeNull();
    expect(BuzzResponse.safeParse(both).success).toBe(true);
    const none = buzzReply(null, [], [], NOW);
    expect(none).toEqual({ buzz: null, sheet: null });
    expect(BuzzResponse.safeParse(none).success).toBe(true);
    expect(JSON.stringify(none)).toBe('{"buzz":null,"sheet":null}'); // no word of buzz
  });

  it("does not depend on who asks: the same label gives the same reply every time", () => {
    const a = buzzReply(label(), [src({})], [], NOW);
    const b = buzzReply(label(), [src({})], [], NOW);
    expect(a).toEqual(b);
  });
});
