// pwalk13 M4: the venue's reply shows under the Take on the place page. M1: the page's reads carry the place's tag.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TakesPanel } from "../TakesPanel";
import { placeDishes, placeRatings, placeTakes, toTake } from "../takes";

// The reaction buttons need a signed-in session; they are not what is tested here.
vi.mock("../QuickReactions", () => ({ QuickReactions: () => null }));

const raw = { id: "t1", overall: 4, createdAt: "2026-12-01T00:00:00Z", text: "Nice", author: null };

afterEach(() => vi.unstubAllGlobals());

describe("the venue's reply on the place page", () => {
  it("is kept when the Takes are read, and drawn under its Take", () => {
    const t = toTake({ ...raw, reply: { id: "r1", body: "Thank you for coming." } })!;
    expect(t.reply).toEqual({ body: "Thank you for coming." });
    const html = renderToStaticMarkup(<TakesPanel takes={[t]} failed={false} />);
    expect(html).toContain("The venue replied");
    expect(html.indexOf("Thank you for coming.")).toBeGreaterThan(html.indexOf("Nice"));
  });

  it("draws nothing where there is no reply, or a broken one", () => {
    for (const reply of [null, undefined, {}, { body: "  " }, "yes"]) {
      const t = toTake({ ...raw, reply })!;
      expect(t.reply).toBeNull();
      expect(renderToStaticMarkup(<TakesPanel takes={[t]} failed={false} />)).not.toContain("The venue replied");
    }
  });
});

describe("the place page's reads", () => {
  it("carry the place's tag, so a venue's save can drop them", async () => {
    const fetch = vi.fn(async (_url: string, _init?: { next?: { tags?: string[] } }) => new Response("{}"));
    vi.stubGlobal("fetch", fetch);
    await Promise.all([placeTakes("p1"), placeRatings("p1"), placeDishes("p1")]);
    expect(fetch.mock.calls.map((c) => c[1]?.next?.tags)).toEqual([["place:p1"], ["place:p1"], ["place:p1"]]);
  });
});
