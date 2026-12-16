// pb7 web: the v3 Takes feed (Friends, Near you, Yours; vibe chips filter in place; empty art) and "Your Take is up"
// with Undo for 10 seconds after posting.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Take } from "../_lib/takes";
import { UNDO_MS, byVibe, cardReactions, friendTakes, undoOpen, vibeLabel, vibesIn, withReactions } from "../_lib/feed";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined, replace: () => undefined, back: () => undefined }), useSearchParams: () => new URLSearchParams() }));
const { TakesFeedView } = await import("../_components/TakesFeed");
const { PostedToast } = await import("../_components/Composer");

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

const take = (id: string, o: Partial<Take> = {}): Take => ({
  id, target: { kind: "place", placeId: "8aae4e99-d26a-5382-8c56-7474b0ac7af4" }, author: { id: "a1", handle: null, firstName: "Wanjiru", photoPath: null },
  formerUser: false, mine: false, overall: 4, criteria: {}, text: "Soft nyama, loud band.", tags: ["live-music"], customTags: [], photos: [],
  verification: { level: "v0", badge: null }, status: "live", reactions: { counts: {}, mine: [] }, reply: null, createdAt: "2026-12-14T18:00:00Z", editedAt: null, ...o,
});

describe("feed rules", () => {
  it("Undo is open for 10 seconds", () => {
    expect(UNDO_MS).toBe(10_000);
    expect(undoOpen(0, 9_999)).toBe(true);
    expect(undoOpen(0, 10_000)).toBe(false);
  });

  it("friends' Takes come from the Seen feed's Take items, with the place name", () => {
    const rows = friendTakes({ items: [
      { kind: "take", id: "t1", at: "2026-12-14T18:00:00Z", take: take("t1"), name: "Saffron Yard", category: "food", why: null },
      { kind: "visit", id: "v1" },
    ] as never });
    expect(rows).toEqual([{ take: expect.objectContaining({ id: "t1" }), where: "Saffron Yard" }]);
  });

  it("vibes come from the Takes in view, once each; a chosen vibe filters", () => {
    const a = take("a", { tags: ["live-music", "chill"] });
    const b = take("b", { tags: ["rooftop"] });
    expect(vibesIn([a, b])).toEqual(["live-music", "chill", "rooftop"]);
    expect(vibeLabel("live-music")).toBe("Live music");
    expect(byVibe([{ take: a }, { take: b }], "rooftop").map((r) => r.take.id)).toEqual(["b"]);
    expect(byVibe([{ take: a }, { take: b }], null)).toHaveLength(2);
  });
});

describe("reactions on a card", () => {
  it("offers Yummy and Helpful, plus any kind already used, with counts and mine marked", () => {
    expect(cardReactions(take("a")).map((r) => r.kind)).toEqual(["yummy", "helpful"]);
    const used = cardReactions(take("b", { reactions: { counts: { found_it: 2, helpful: 1 }, mine: ["helpful"] } }));
    expect(used.map((r) => [r.kind, r.count, r.on])).toEqual([["yummy", 0, false], ["helpful", 1, true], ["found_it", 2, false]]);
  });

  it("a friends-only kind shows only when it is already yours (the web feed cannot tell a mutual follow)", () => {
    expect(cardReactions(take("c", { reactions: { counts: { want_to_go: 2 }, mine: [] } })).map((r) => r.kind)).toEqual(["yummy", "helpful"]);
    expect(cardReactions(take("d", { reactions: { counts: { want_to_go: 2 }, mine: ["want_to_go"] } })).map((r) => r.kind)).toEqual(["yummy", "helpful", "want_to_go"]);
  });

  it("a new reaction summary replaces only that Take's", () => {
    const rows = [{ take: take("a") }, { take: take("b") }];
    const next = withReactions(rows, "b", { counts: { yummy: 1 }, mine: ["yummy"] });
    expect(next[0]!.take.reactions.counts).toEqual({});
    expect(next[1]!.take.reactions).toEqual({ counts: { yummy: 1 }, mine: ["yummy"] });
  });
});

describe("the Takes feed view", () => {
  const base = { seg: "friends" as const, vibe: null, loading: false, failed: false, onSeg: () => undefined, onVibe: () => undefined };

  it("Friends: a card with the first name, the place, stars and words; Friends is the chosen tab", () => {
    const html = renderToStaticMarkup(<TakesFeedView {...base} rows={[{ take: take("t1"), where: "Saffron Yard" }]} />);
    const t = text(html);
    for (const w of ["Takes", "Friends", "Near you", "Yours", "Wanjiru", "Saffron Yard", "Soft nyama, loud band.", "Live music"]) expect(t, w).toContain(w);
    expect(html).toMatch(/aria-selected="true"[^>]*><span>Friends<\/span>/);
    expect(html).toContain('data-testid="takes-card-t1"');
  });

  it("Near you says it opens soon (no Takes-by-area feed yet), never made-up Takes", () => {
    const t = text(renderToStaticMarkup(<TakesFeedView {...base} seg="near" rows={[]} />));
    expect(t).toContain("Takes near you open soon");
  });

  it("empty: the art, the line and Leave a Take", () => {
    const html = renderToStaticMarkup(<TakesFeedView {...base} rows={[]} />);
    const t = text(html);
    expect(t).toContain("No Takes from friends yet");
    expect(t).toContain("a Take takes 20 seconds");
    expect(t).toContain("Leave a Take");
  });

  it("a failed load says so, and shows no Takes", () => {
    const t = text(renderToStaticMarkup(<TakesFeedView {...base} failed rows={[]} onRetry={() => undefined} />));
    expect(t).toMatch(/couldn't load/i);
    expect(t).not.toContain("No Takes from friends yet");
    expect(t).toContain("Try again");
  });

  it("Yours: a removed or hidden Take says so; each card's link names its Take", () => {
    const html = renderToStaticMarkup(<TakesFeedView {...base} seg="yours" rows={[{ take: take("m1", { mine: true, status: "removed" }) }, { take: take("m2", { mine: true, status: "hidden_pending" }) }]} />);
    const t = text(html);
    expect(t).toContain("Removed");
    expect(t).toContain("Hidden while we check it");
    expect(html).toContain('aria-label="Open your Take"');
    const f = renderToStaticMarkup(<TakesFeedView {...base} rows={[{ take: take("t1"), where: "Saffron Yard" }]} />);
    expect(f).toContain('aria-label="Open Wanjiru&#x27;s Take at Saffron Yard"');
  });
});

describe("the feed's actions", () => {
  const base = { seg: "friends" as const, vibe: null, loading: false, failed: false, onSeg: () => undefined, onVibe: () => undefined };

  it("Friends cards carry reaction buttons that say whether they are on", () => {
    const rows = [{ take: take("t1", { reactions: { counts: { helpful: 3 }, mine: ["helpful"] } }), where: "Saffron Yard" }];
    const html = renderToStaticMarkup(<TakesFeedView {...base} rows={rows} onReact={() => undefined} />);
    expect(html).toMatch(/aria-pressed="false"[^>]*>[^<]*<span>Yummy<\/span>/);
    expect(html).toMatch(/aria-label="Helpful, 3"[^>]*aria-pressed="true"/);
  });

  it("older friends' Takes come with More Takes", () => {
    const t = text(renderToStaticMarkup(<TakesFeedView {...base} rows={[{ take: take("t1") }]} more={{ busy: false, onMore: () => undefined }} />));
    expect(t).toContain("More Takes");
    expect(text(renderToStaticMarkup(<TakesFeedView {...base} rows={[{ take: take("t1") }]} />))).not.toContain("More Takes");
  });

  it("your own cards have a named … menu button and no reactions", () => {
    const html = renderToStaticMarkup(<TakesFeedView {...base} seg="yours" rows={[{ take: take("m1", { mine: true }), where: "Saffron Yard" }]} onReact={() => undefined} onDelete={async () => undefined} />);
    expect(html).toContain('aria-label="More for your Take at Saffron Yard"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("Yummy");
  });

  it("Leave a Take goes to Explore, as on the phone", () => {
    expect(renderToStaticMarkup(<TakesFeedView {...base} rows={[]} />)).toContain('href="/explore"');
  });
});

describe("posted", () => {
  it("says the Take is up, with Undo and See your Take", () => {
    const t = text(renderToStaticMarkup(<PostedToast undoing={false} onUndo={() => undefined} onSee={() => undefined} />));
    expect(t).toContain("Your Take is up. Friends see it in Takes.");
    expect(t).toContain("Undo");
    expect(t).toContain("See your Take");
  });
});
