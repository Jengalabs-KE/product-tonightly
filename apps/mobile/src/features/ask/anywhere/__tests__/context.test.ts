import { describe, expect, it } from "vitest";
import { askFor, contextFor, GENERAL_PROMPTS, promptsFor, SUBJECT_REACHES_TILLY, TILLY_SCREENS, visibleContext, type TillyScreen } from "../context";

/** The table in UI plan 2.4, word for word. */
const TABLE: Partial<Record<TillyScreen, string[]>> = {
  place: ["Is it good for a group of 6?", "What's near it for after?", "Book for Friday 20:00"],
  event: ["Who else is going?", "Something before it nearby", "Is it still on?"],
  plan: ["Pick for us", "Somewhere cheaper", "Closer to Kilimani"],
  talk: ["Why is this busy?", "Is it worth the queue?", "Book before it fills"],
};
const EXPLORE = ["What's on now near me", "Something outdoors on Saturday", "Date idea under 3,000"];

describe("promptsFor", () => {
  it("gives exactly 3 prompts for every screen kind, word for word as the plan's table", () => {
    for (const screen of TILLY_SCREENS) {
      const got = promptsFor({ screen });
      expect(got).toHaveLength(3);
      expect(got).toEqual(TABLE[screen] ?? EXPLORE);
      expect(new Set(got).size).toBe(3);
      for (const p of got) expect(p.trim().length).toBeGreaterThan(0);
    }
  });

  it("uses the Explore set where the plan gives none: collection, crew, Activity, tracker", () => {
    for (const screen of ["collection", "crew", "activity", "tracker"] as const) expect(promptsFor({ screen })).toEqual(EXPLORE);
    expect([...GENERAL_PROMPTS]).toEqual(EXPLORE);
  });

  it("never gives an empty tray: no context, or a screen kind with no row, gets the general set", () => {
    expect(promptsFor(null)).toEqual(EXPLORE);
    expect(promptsFor(undefined)).toEqual(EXPLORE);
    expect(promptsFor({ screen: "somewhere-new" as TillyScreen })).toEqual(EXPLORE);
  });
});

describe("contextFor", () => {
  it("makes the chip from a name or title the screen already has", () => {
    expect(contextFor("place", { name: "Lantern House", id: "p1" }).label).toBe("About Lantern House");
    expect(contextFor("event", { name: "Rooftop Jazz", id: "e1" }).label).toBe("About Rooftop Jazz");
    expect(contextFor("plan", { name: "Friday dinner", id: "pl1" }).label).toBe("About Friday dinner");
    expect(contextFor("collection", { name: "Best brunch", id: "c1" }).label).toBe("About Best brunch");
    expect(contextFor("talk", { name: "Sunset Deck", id: "t1" }).label).toBe("About Sunset Deck");
  });

  it("has words for screens with no name, and says which screen it is", () => {
    expect(contextFor("place").label).toBe("About this place");
    expect(contextFor("event", { name: "  " }).label).toBe("About this event");
    expect(contextFor("crew", { id: "pl1" }).label).toBe("About your crew");
    expect(contextFor("activity").label).toBe("About your Activity");
    expect(contextFor("tracker").label).toBe("About your booking");
    expect(contextFor("tracker", { name: "Lantern House", id: "pl1" }).label).toBe("About your booking at Lantern House");
    for (const screen of TILLY_SCREENS) expect(contextFor(screen).screen).toBe(screen);
  });

  it("keeps a long name to one line", () => {
    const label = contextFor("place", { name: "A".repeat(200), id: "p1" }).label;
    expect(label.length).toBeLessThanOrEqual("About ".length + 40);
    expect(label.endsWith("…")).toBe(true);
  });

  it("carries the subject's kind and id, and none for Activity or without an id", () => {
    expect(contextFor("place", { name: "Lantern House", id: "p1" }).subject).toEqual({ kind: "place", id: "p1" });
    expect(contextFor("event", { id: "e1" }).subject).toEqual({ kind: "event", id: "e1" });
    expect(contextFor("plan", { id: "pl1" }).subject).toEqual({ kind: "plan", id: "pl1" });
    expect(contextFor("crew", { id: "pl1" }).subject).toEqual({ kind: "plan", id: "pl1" });
    expect(contextFor("tracker", { id: "pl1" }).subject).toEqual({ kind: "plan", id: "pl1" });
    expect(contextFor("collection", { id: "c1" }).subject).toEqual({ kind: "collection", id: "c1" });
    expect(contextFor("talk", { id: "t1" }).subject).toEqual({ kind: "topic", id: "t1" });
    expect(contextFor("activity", { id: "x" }).subject).toBeUndefined();
    expect(contextFor("place", { name: "Lantern House" }).subject).toBeUndefined();
    expect(contextFor("place", { name: "Lantern House", id: " " }).subject).toBeUndefined();
  });
});

describe("visibleContext (the switch for the chip and the per-screen prompts)", () => {
  const ctx = contextFor("place", { name: "Lantern House", id: "p1" });

  it("is off today: the subject cannot reach Tilly, so the sheet shows no chip", () => {
    expect(SUBJECT_REACHES_TILLY).toBe(false);
    expect(visibleContext(ctx)).toBeNull();
    expect(promptsFor(visibleContext(ctx))).toEqual(EXPLORE);
  });

  it("every general prompt stands alone: no 'it' or 'this'", () => {
    for (const p of GENERAL_PROMPTS) expect(p).not.toMatch(/\b(it|this|that|here)\b/i);
  });

  it("with the switch on, the chip, the per-screen prompts and the subject all work", () => {
    const shown = visibleContext(ctx, true);
    expect(shown).toBe(ctx);
    expect(promptsFor(shown)).toEqual(TABLE.place);
    expect(askFor(shown, "Is it good for a group of 6?").subject).toEqual({ kind: "place", id: "p1" });
    for (const screen of TILLY_SCREENS) expect(promptsFor(visibleContext(contextFor(screen), true))).toEqual(TABLE[screen] ?? EXPLORE);
  });
});

describe("askFor", () => {
  it("is the prompt's words plus the subject's kind and id, and nothing about the person", () => {
    const ctx = contextFor("place", { name: "Lantern House", id: "p1" });
    expect(askFor(ctx, "Is it good for a group of 6?")).toEqual({ text: "Is it good for a group of 6?", mode: "text", channel: "app", subject: { kind: "place", id: "p1" } });
  });

  it("carries no subject without a context (after the chip's ×) or on a screen with none", () => {
    expect(askFor(null, "Pick for us")).toEqual({ text: "Pick for us", mode: "text", channel: "app" });
    expect(askFor(contextFor("activity"), "Date idea under 3,000").subject).toBeUndefined();
  });

  it("does not put the name in the words, and tidies spaces and length", () => {
    const ctx = contextFor("plan", { name: "Friday dinner", id: "pl1" });
    expect(askFor(ctx, "Pick for us").text).not.toContain("Friday");
    expect(askFor(ctx, "  Pick   for us ").text).toBe("Pick for us");
    expect(askFor(ctx, "x".repeat(500)).text).toHaveLength(200);
  });
});
