// pb7 web: the v3 Takes feed (Friends, Near you, Yours; vibe chips filter in place; empty art) and "Your Take is up"
// with Undo for 10 seconds after posting.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Take } from "../_lib/takes";
import { MORE_ERROR, PAGES_PER_TAP, UNDO_MS, byVibe, cardReactions, deleteThenDrop, friendTakes, idLock, moreFriends, readFriendsPages, targetKey, undoOpen, vibeLabel, vibesIn, withName, withReactions, type SeenPage } from "../_lib/feed";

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

const page = (ids: string[], nextPage: number | null, visits = 0) => ({
  items: [...ids.map((id) => ({ kind: "take", id, take: take(id), name: "Saffron Yard" })), ...Array.from({ length: visits }, (_, i) => ({ kind: "visit", id: `v${id0(ids)}${i}` }))],
  nextPage,
}) as unknown as SeenPage;
const id0 = (ids: string[]) => ids[0] ?? "x";

describe("More Takes and reading on", () => {
  it("page 0 with no Takes and a next page reads on to the first Takes", async () => {
    const pages = [page([], 1, 2), page(["t1", "t2"], 2)];
    const fetchPage = vi.fn(async (p: number) => pages[p]!);
    const s = await readFriendsPages(fetchPage, 0);
    expect(fetchPage.mock.calls.map((c) => c[0])).toEqual([0, 1]);
    expect(s.rows.map((r) => r.take.id)).toEqual(["t1", "t2"]);
    expect(s.next).toBe(2);
  });

  it("stops at 3 pages a go and next ends at the last page read", async () => {
    const fetchPage = vi.fn(async (p: number) => page([], p + 1, 1));
    const s = await readFriendsPages(fetchPage, 0);
    expect(fetchPage).toHaveBeenCalledTimes(PAGES_PER_TAP);
    expect(s).toEqual({ rows: [], next: 3 });
  });

  it("stops when the pages run out", async () => {
    const fetchPage = vi.fn(async (p: number) => page([], p === 1 ? null : p + 1, 1));
    expect(await readFriendsPages(fetchPage, 0)).toEqual({ rows: [], next: null });
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it("a tap on More Takes whose next page holds only visits reads on and adds the later Takes", async () => {
    const pages = [page(["t1"], 1), page([], 2, 3), page(["t2"], null)];
    const first = await readFriendsPages(async (p) => pages[p]!, 0);
    const r = await moreFriends(first, async (p) => pages[p]!);
    expect(r.error).toBeNull();
    expect(r.state.rows.map((x) => x.take.id)).toEqual(["t1", "t2"]);
    expect(r.state.next).toBeNull();
  });

  it("adds no Take already shown", async () => {
    const first = { rows: friendTakes(page(["t1", "t2"], 1)), next: 1 };
    const r = await moreFriends(first, async () => page(["t2", "t3"], null));
    expect(r.state.rows.map((x) => x.take.id)).toEqual(["t1", "t2", "t3"]);
  });

  it("a page that only repeats Takes reads on", async () => {
    const pages = [page(["t1"], 1), page(["t1"], 2), page(["t2"], null)];
    const first = await readFriendsPages(async (p) => pages[p]!, 0);
    const s = (await moreFriends(first, async (p) => pages[p]!)).state;
    expect(s.rows.map((x) => x.take.id)).toEqual(["t1", "t2"]);
  });

  it("a failed More Takes gives the plain error line and keeps the rows", async () => {
    const first = { rows: friendTakes(page(["t1"], 1)), next: 1 };
    const r = await moreFriends(first, async () => { throw new Error("offline"); });
    expect(r.error).toBe(MORE_ERROR);
    expect(r.error).toBe("We couldn't load more Takes. Try again in a moment.");
    expect(r.state).toBe(first);
  });

  it("no next page: nothing is fetched", async () => {
    const fetchPage = vi.fn();
    const s = { rows: [], next: null };
    expect((await moreFriends(s, fetchPage)).state).toBe(s);
    expect(fetchPage).not.toHaveBeenCalled();
  });

  it("the empty state shows More Takes while a next page is set, and not when it is not", () => {
    const base = { seg: "friends" as const, vibe: null, loading: false, failed: false, onSeg: () => undefined, onVibe: () => undefined };
    const withMore = text(renderToStaticMarkup(<TakesFeedView {...base} rows={[]} more={{ busy: false, onMore: () => undefined }} />));
    expect(withMore).toContain("No Takes from friends yet");
    expect(withMore).toContain("More Takes");
    expect(text(renderToStaticMarkup(<TakesFeedView {...base} rows={[]} />))).not.toContain("More Takes");
  });
});

describe("the reaction lock", () => {
  it("refuses a second call for the same Take while one is out, and lets another Take through", async () => {
    const lock = idLock();
    let release: (v: string) => void = () => undefined;
    const slow = vi.fn(() => new Promise<string>((res) => { release = res; }));
    const first = lock.run("t1", slow);
    expect(lock.busy("t1")).toBe(true);
    expect(await lock.run("t1", slow)).toEqual({ ran: false });
    expect(slow).toHaveBeenCalledTimes(1);
    expect(await lock.run("t2", async () => "ok")).toEqual({ ran: true, value: "ok" });
    release("done");
    expect(await first).toEqual({ ran: true, value: "done" });
    expect(lock.busy("t1")).toBe(false);
  });

  it("is released after a failed call", async () => {
    const lock = idLock();
    await expect(lock.run("t1", async () => { throw new Error("nope"); })).rejects.toThrow("nope");
    expect(lock.busy("t1")).toBe(false);
    expect(await lock.run("t1", async () => 1)).toEqual({ ran: true, value: 1 });
  });
});

describe("delete and the place-name fill-in", () => {
  it("a failed delete leaves the card in place", async () => {
    let rows = [{ take: take("a") }, { take: take("b") }];
    const update = (f: (r: typeof rows) => typeof rows) => { rows = f(rows); };
    await expect(deleteThenDrop(async () => { throw new Error("offline"); }, "a", update)).rejects.toThrow();
    expect(rows.map((r) => r.take.id)).toEqual(["a", "b"]);
    await deleteThenDrop(async () => ({ ok: true }), "a", update);
    expect(rows.map((r) => r.take.id)).toEqual(["b"]);
  });

  it("a late place name fills in the card that is there, and does not bring back a deleted one", () => {
    const a = take("a", { mine: true });
    const b = take("b", { mine: true });
    const key = targetKey(a);
    let rows: Array<{ take: Take; where?: string }> = [{ take: a }, { take: b }];
    rows = rows.filter((r) => r.take.id !== "a");
    rows = withName(rows, key, "Saffron Yard");
    expect(rows.map((r) => r.take.id)).toEqual(["b"]);
    expect(rows[0]!.where).toBe("Saffron Yard");
    expect(withName<{ take: Take; where?: string }>([{ take: a }], "place:other", "X")[0]!.where).toBeUndefined();
  });
});

describe("posted", () => {
  it("says the Take is up, with Undo and See your Take", () => {
    const t = text(renderToStaticMarkup(<PostedToast line="Your Take is up. Anyone can see it." undoing={false} onUndo={() => undefined} onSee={() => undefined} />));
    expect(t).toContain("Your Take is up. Anyone can see it.");
    expect(t).toContain("Undo");
    expect(t).toContain("See your Take");
  });
});
