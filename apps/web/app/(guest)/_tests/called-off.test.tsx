/** A vote plan that was called off: the page and the picture under the link say so, and never "expired". */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ card: null as unknown, drawn: [] as { title: string; pill?: string; noFooter?: boolean }[] }));
vi.mock("../_lib/guest/backend", () => ({ backend: async () => ({ card: async () => h.card }) }));
vi.mock("../_lib/server", () => ({ getPlanPreview: vi.fn(async () => ({ ok: false, reason: "expired" })), siteUrl: () => new URL("http://x.test") }));
vi.mock("../_og/card", () => ({
  OG_SIZE: { width: 1200, height: 630 },
  linkCard: vi.fn(),
  renderCard: async (spec: { title: string; pill?: string; noFooter?: boolean }) => { h.drawn.push(spec); return new Response(); },
}));
vi.mock("../_og/i-decide-card", () => ({ iDecideCard: vi.fn() }));

import { Message } from "../_components/guest/Message";
import { isGuestCard } from "../_lib/guest/contract";
import Image from "../p/[code]/opengraph-image";

/** What the API sends for one. */
const off = {
  planId: "p", status: "cancelled", mode: "simple", shape: "pick_place", title: "Dinner", area: null, date: "2026-12-25", window: null, cutoff: null, organiser: null,
  inCount: 0, options: [], winner: null, you: null, names: null, plusGuests: 0,
};

beforeEach(() => { h.drawn = []; });

describe("a called-off vote plan", () => {
  it("is a card the page accepts, and the message says it was called off", () => {
    expect(isGuestCard(off)).toBe(true);
    const html = renderToStaticMarkup(<Message kind="called_off" code="CALLEDOFF1" />);
    expect(html).toContain("This plan was called off");
    expect(html).not.toMatch(/expired/i);
  });
  it("has a way on, as the expired page does", () => {
    const html = renderToStaticMarkup(<Message kind="called_off" code="CALLEDOFF1" />);
    expect(html).toContain("See what&#x27;s on in Nairobi");
  });
  it("has a picture that says so; a link that is really gone still says expired", async () => {
    const params = Promise.resolve({ code: "CALLEDOFF1" });
    h.card = { ok: true, value: off };
    await Image({ params });
    h.card = { ok: false, reason: "gone" };
    await Image({ params });
    expect(h.drawn.map((d) => d.pill)).toEqual(["This plan was called off", "This link has expired"]);
    // "Everyone's in." would contradict a called-off plan.
    expect(h.drawn[0]!.noFooter).toBe(true);
  });
});
