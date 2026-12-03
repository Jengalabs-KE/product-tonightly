import { describe, expect, it } from "vitest";
import type { BuzzLabel, BuzzSource } from "../src/buzz.js";
import { buzzText } from "../src/buzz.js";
import { agoText, buzzSheet, familyLine } from "../src/buzzSheet.js";

const NOW = new Date("2027-02-05T16:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();

const talked: BuzzLabel = {
  kind: "place",
  id: "00000000-0000-4000-8000-000000000701",
  label: "talked_about",
  mentions: 127,
  families: ["instagram", "plansy"],
  rising: false,
  plansyPeople: 38,
  ticket: null,
  byFamily: {
    instagram: { mentions: 41, voices: 23, points: 30.5 },
    plansy: { mentions: 38, voices: 38, points: 40 },
    press: { mentions: 3, voices: 2, points: 3 },
    whatsapp: { mentions: 6, voices: 6, points: 6 },
  },
  newestAt: hoursAgo(1),
  asOf: hoursAgo(2),
};

const sources: BuzzSource[] = [
  { family: "press", channel: "mention", source: "City guide (test)", url: "https://cityguide.example/best", mentions: 1, observedAt: hoursAgo(3) },
  { family: "instagram", channel: "mention", source: "Instagram (test)", url: "https://example.test/p/1", mentions: 2, observedAt: hoursAgo(5) },
  { family: "whatsapp", channel: "poster", source: "Poster queue (test)", url: null, mentions: 6, observedAt: hoursAgo(4) },
];

describe("buzzSheet", () => {
  it("no buzz: no sheet, and nothing said about buzz", () => {
    expect(buzzSheet(null, sources, NOW)).toBeNull();
    expect(buzzSheet({ ...talked, mentions: 5 }, sources, NOW)).toBeNull();
  });

  it("hot (Talked about): one line per family, newest first, links newest first, and the footer", () => {
    const s = buzzSheet(talked, sources, NOW)!;
    expect(s.title).toBe("Where this buzz comes from");
    expect(s.text.line).toBe("120+ mentions this week · Instagram, Plansy");
    expect(s.families.map((f) => f.text)).toEqual([
      "News and guides: 3 pieces from 2 outlets",
      "Posters: forwarded by 6 people",
      "Instagram: 41 posts by 23 accounts",
      "Plansy: 38 people saved, reviewed or shared it",
    ]);
    expect(s.links.map((l) => [l.source, l.when])).toEqual([["City guide (test)", "3 hours ago"], ["Instagram (test)", "5 hours ago"]]);
    expect(s.ticketLine).toBeNull();
    expect(s.footer).toBe("Counted from public posts and Plansy activity in the last 7 days. Updated 2 hours ago. Venues cannot pay for this.");
  });

  it("rising: the label says so", () => {
    expect(buzzSheet({ ...talked, rising: true }, sources, NOW)!.text.line).toBe("120+ mentions this week · Instagram, Plansy · up from last week");
  });

  it("Selling fast: names the ticket site and when it was checked", () => {
    const s = buzzSheet({ ...talked, kind: "event", label: "selling_fast", byFamily: { ticketing: { mentions: 0, voices: 1, points: 3 } },
      ticket: { signal: "few_left", source: "Mookh", seenAt: new Date(NOW.getTime() - 40 * 60_000).toISOString() } }, [], NOW)!;
    expect(s.ticketLine).toBe("Mookh shows few tickets left · checked 40 minutes ago");
    expect(s.families).toEqual([]);
  });

  it("never links anything but http and https", () => {
    const s = buzzSheet(talked, [{ ...sources[0]!, url: "javascript:alert(1)" }], NOW)!;
    expect(s.links).toEqual([]);
  });
});

describe("agoText and familyLine", () => {
  it("words times plainly", () => {
    expect(agoText(NOW, NOW)).toBe("just now");
    expect(agoText(new Date(NOW.getTime() - 60_000), NOW)).toBe("1 minute ago");
    expect(agoText(hoursAgo(1), NOW)).toBe("1 hour ago");
    expect(agoText(hoursAgo(50), NOW)).toBe("2 days ago");
    expect(agoText("not a time", NOW)).toBe("");
  });
  it("says nothing for empty families and ticket sites", () => {
    expect(familyLine("instagram", { mentions: 0, voices: 0 })).toBeNull();
    expect(familyLine("ticketing", { mentions: 4, voices: 1 })).toBeNull();
    expect(familyLine("plansy", { mentions: 1, voices: 1 })).toBe("Plansy: 1 person saved, reviewed or shared it");
  });
});

describe("the UI kits' buzz states use ranking's own words", () => {
  // packages/ui-web/src/buzz/states.ts and packages/ui-native/src/buzz/states.ts copy these sentences.
  const t = (b: Partial<BuzzLabel>) => buzzText({ ...talked, ...b });
  it("hot, rising, Selling fast and Saved on Plansy", () => {
    expect(t({ families: ["press", "plansy"] })).toEqual({
      icon: "flame", pill: "120+ this week", line: "120+ mentions this week · news and guides, Plansy",
      spoken: "120 plus mentions this week on news and guides and Plansy.",
    });
    expect(t({ families: ["press", "plansy"], mentions: 47, rising: true })).toEqual({
      icon: "flame", pill: "40+ this week", line: "40+ mentions this week · news and guides, Plansy · up from last week",
      spoken: "40 plus mentions this week on news and guides and Plansy, up from last week.",
    });
    expect(t({ label: "selling_fast", ticket: { signal: "few_left", source: "Tickets (test)", seenAt: hoursAgo(1) } })).toEqual({
      icon: "ticket", pill: "Selling fast", line: "Selling fast · Tickets (test)", spoken: "Selling fast: Tickets (test) shows few tickets left.",
    });
    expect(t({ label: "saved_on_plansy", plansyPeople: 47 })).toEqual({
      icon: "bookmark", pill: "Saved by 40+", line: "Saved by 40+ people on Plansy this week", spoken: "Saved by 40 plus people on Plansy this week.",
    });
  });
});
