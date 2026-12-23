/** When every option has been removed or hidden, the plan link says so instead of leaving nothing to tap. Made-up names only. */
import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));

import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GuestApp } from "../_components/guest/GuestApp";
import type { GuestCard, GuestOption } from "../_lib/guest/contract";
import { allGoneLine } from "../_lib/guest/present";

const gone = (pitchId: string): GuestOption => ({ pitchId, name: "No longer listed", meta: null, photoUrl: null, counts: null, mine: null, picked: false, gone: true });
const card = (mode: "open" | "simple", over: Partial<GuestCard> = {}): GuestCard => ({
  planId: "plan-1", status: "voting", mode, shape: "pick_place", title: "Dinner", area: "Westlands",
  date: "2026-12-04", window: null, cutoff: null, organiser: "Nia", inCount: 2,
  options: [gone("p-1"), gone("p-2")], winner: null, you: null, names: null, plusGuests: 0, ...over,
});
const page = (c: GuestCard) => renderToStaticMarkup(React.createElement(GuestApp, { code: "FRIDINNER", initial: c }));

describe("every option is no longer listed, on the plan link", () => {
  it.each(["open", "simple"] as const)("%s mode says so", (mode) => {
    const html = page(card(mode));
    expect(html).toContain('data-testid="all-gone"');
    expect(html).toContain("These options are no longer listed.");
    expect(html).not.toContain("Your votes save as you go");
  });

  it("says nothing while one option is still listed", () => {
    const html = page(card("open", { options: [gone("p-1"), { ...gone("p-2"), name: "Test Kitchen One", gone: undefined }] }));
    expect(html).not.toContain('data-testid="all-gone"');
  });

  // pf35e: the web offers the link before any place is added.
  it("a Simply decide plan with no place yet asks who is coming", () => {
    const html = page(card("simple", { options: [] }));
    expect(html).toContain("The places are on their way.");
    expect(html).toContain('data-testid="coming"');
    expect(html).not.toContain("One tap. You");
    expect(html).not.toContain('data-testid="all-gone"');
  });

  it("points to Pitch a spot only where suggesting is open", () => {
    const you = { state: "in" } as unknown as GuestCard["you"];
    const open = "open" as const;
    expect(allGoneLine({ you, suggest: open })).toBe("These options are no longer listed. Suggest another place under Pitch a spot.");
    expect(allGoneLine({ you: null, suggest: open })).toBe("These options are no longer listed. Say you're in, then suggest another place.");
    expect(allGoneLine({ you, suggest: undefined })).toBe("These options are no longer listed.");
  });
});
