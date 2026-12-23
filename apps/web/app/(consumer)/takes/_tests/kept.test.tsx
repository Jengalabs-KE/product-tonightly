// The way back and the tap that answers at once (premium feel M6-13, M8-11, M9-12, M4-09): Takes and Seen open as
// they were left and read again behind, a reaction shows before the server answers, and loading holds the page's shape.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SeenFeed } from "../../seen/_lib/seen-api";
import { readFeedAgain } from "../../seen/_lib/seen-api";
import { STALE, needsRead, reactNow, readAgain, refreshed, targetKey, withName, type FeedRow, type SeenPage } from "../_lib/feed";
import { changeKept, forgetIfSignedOut, keep, kept } from "../_lib/kept";
import type { Take } from "../_lib/takes";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined, replace: () => undefined, back: () => undefined }), useSearchParams: () => new URLSearchParams(), usePathname: () => "/takes" }));
vi.mock("next/link", () => ({ default: ({ href, children, prefetch: _p, ...rest }: { href: string; children?: React.ReactNode; prefetch?: boolean }) => <a href={href} {...rest}>{children}</a>, useLinkStatus: () => ({ pending: false }) }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({
  useSession: () => ({ state: { status: "signed-in", me: { id: "u1", kind: "member" } }, api: { call: () => new Promise(() => undefined) } }),
  deviceId: () => "web-test",
  errorText: () => "error",
}));

const { TakesFeed, TakesFeedView } = await import("../_components/TakesFeed");
const { SeenFeedPage } = await import("../../seen/_components/SeenPages");
const { ComposerView } = await import("../_components/Composer");
const { DidYouGoView } = await import("../_components/DidYouGo");
const Loading = (await import("../[takeId]/loading")).default;

const take = (id: string, o: Partial<Take> = {}): Take => ({
  id, target: { kind: "place", placeId: "8aae4e99-d26a-5382-8c56-7474b0ac7af4" }, author: { id: "a1", handle: null, firstName: "Testfriend", photoPath: null },
  formerUser: false, mine: false, overall: 4, criteria: {}, text: "Made-up words.", tags: ["live-music"], customTags: [], photos: [],
  verification: { level: "v0", badge: null }, status: "live", reactions: { counts: { helpful: 2 }, mine: [] }, reply: null, createdAt: "2026-12-14T18:00:00Z", editedAt: null, ...o,
});

/** A browser's storage, with someone signed in on it. */
const storage = new Map<string, string>();
const signIn = (user: string, device: string) => {
  storage.set("tn.session.v1", JSON.stringify({ user: { id: user } }));
  storage.set("tn.device.v1", device);
};
const signOut = () => storage.clear();
beforeEach(() => {
  signOut();
  forgetIfSignedOut();
  signIn("u1", "web-a");
  vi.stubGlobal("localStorage", { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v), removeItem: (k: string) => storage.delete(k) });
});
afterEach(() => vi.unstubAllGlobals());

describe("kept in memory (M6-13)", () => {
  it("comes back for the same sign-in, and can be changed after the page was left", () => {
    keep("k", [1]);
    changeKept<number[]>("k", (v) => [...v, 2]);
    expect(kept("k")).toEqual([1, 2]);
    changeKept<number[]>("nothing-kept", (v) => v);
    expect(kept("nothing-kept")).toBeUndefined();
  });

  it("is dropped on sign-out, and nothing is kept while signed out", () => {
    keep("k", 1);
    signOut();
    forgetIfSignedOut();
    keep("k", 2);
    expect(kept("k")).toBeUndefined();
    signIn("u1", "web-a");
    expect(kept("k")).toBeUndefined();
  });

  it("never passes to the next sign-in, the same person or another, even if no page saw the sign-out", () => {
    keep("k", 1);
    signIn("u1", "web-b");
    expect(kept("k")).toBeUndefined();
    keep("k", 2);
    signIn("u2", "web-b");
    expect(kept("k")).toBeUndefined();
  });

  it("is memory only: nothing is written to storage", () => {
    const before = [...storage];
    keep("k", { rows: ["private"] });
    expect([...storage]).toEqual(before);
  });

  it("Takes opens on the tab it was left on, with its cards and no loading blocks", () => {
    keep("takes", { seg: "yours", vibe: null, data: { yours: { rows: [{ take: take("m1", { mine: true }), where: "Made-up Grill" }], next: null } } });
    const html = renderToStaticMarkup(<TakesFeed />);
    expect(html).toContain('data-testid="takes-card-m1"');
    expect(html).toContain("Made-up Grill");
    expect(html).not.toContain('aria-label="Loading Takes"');
    expect(html).toMatch(/aria-selected="true"[^>]*><span>Yours<\/span>/);
  });

  it("Takes with nothing kept shows card-shaped blocks, not a line of text", () => {
    const html = renderToStaticMarkup(<TakesFeed />);
    expect(html).toContain('aria-label="Loading Takes"');
    expect(html).toContain("tn-skel");
  });

  it("More Takes waits while a kept list is read again", () => {
    keep("takes", { seg: "friends", vibe: null, data: { friends: { rows: [{ take: take("t1") }], next: 1 } } });
    expect(renderToStaticMarkup(<TakesFeed />)).toMatch(/disabled=""[^>]*>(<[^>]+>)*More Takes/);
  });

  it("a kept vibe that no Take carries any more hides nothing", () => {
    const html = renderToStaticMarkup(<TakesFeedView seg="friends" vibe="rooftop" rows={[{ take: take("t1") }]} loading={false} failed={false} onSeg={() => undefined} onVibe={() => undefined} />);
    expect(html).toContain('data-testid="takes-card-t1"');
  });

  it("Seen opens as it was left, with no loading blocks", () => {
    const item = { kind: "take", id: "i1", at: "2026-12-14T18:00:00Z", take: take("t1"), name: "Made-up Grill", category: "food", why: null };
    keep("seen", { coldStart: false, nextPage: null, items: [item] });
    const html = renderToStaticMarkup(<SeenFeedPage />);
    expect(html).toContain('data-testid="seen-i1"');
    expect(html).not.toContain('aria-label="Loading Seen"');
  });

  it("Seen with nothing kept shows card-shaped blocks, not a spinner", () => {
    const html = renderToStaticMarkup(<SeenFeedPage />);
    expect(html).toContain('aria-label="Loading Seen"');
    expect(html).not.toContain("tn-spinner");
  });
});

describe("reading again behind a kept list", () => {
  const page = (id: string, nextPage: number | null) => ({ coldStart: false, nextPage, items: [{ kind: "take", id, take: take(id), name: "Made-up Grill" }] }) as unknown as SeenFeed & SeenPage;
  const pages = [page("a", 1), page("b", 2), page("c", 3), page("d", null)];

  it("Takes and Seen read as far as they had been read, no further", async () => {
    const f = vi.fn(async (p: number) => pages[p]!);
    expect((await readAgain(f, 3)).rows.map((r) => r.take.id)).toEqual(["a", "b", "c"]);
    expect(f).toHaveBeenCalledTimes(3);
    expect((await readFeedAgain(f, 2)).items.map((i) => i.id)).toEqual(["a", "b"]);
    expect((await readFeedAgain(f, 2)).nextPage).toBe(2);
  });

  it("a list read to the end is read to the end again", async () => {
    expect((await readAgain(async (p) => pages[p]!, null)).next).toBeNull();
    expect((await readFeedAgain(async (p) => pages[p]!, null)).items).toHaveLength(4);
  });

  it("keeps a name already found and a reaction just tapped, and does not bring back a deleted Take", () => {
    const tappedNow = take("a", { reactions: { counts: { helpful: 3 }, mine: ["helpful"] } });
    const shown: FeedRow[] = [{ take: tappedNow, where: "Made-up Grill" }, { take: take("b") }];
    const fresh: FeedRow[] = [{ take: take("a"), naming: true }, { take: take("b") }, { take: take("c"), naming: true }];
    const out = refreshed(shown, fresh, new Set(["a"]), new Set(["b"]));
    expect(out.map((r) => r.take.id)).toEqual(["a", "c"]);
    expect(out[0]).toMatchObject({ where: "Made-up Grill", naming: false });
    expect(out[0]!.take.reactions.mine).toEqual(["helpful"]);
    expect(out[1]!.naming).toBe(true);
  });

  it("a failed tab is not read again by itself", () => {
    expect(needsRead("friends", undefined, new Set())).toBe(true);
    expect(needsRead("friends", { rows: [], next: null }, new Set())).toBe(true);
    expect(needsRead("friends", "failed", new Set())).toBe(false);
    expect(needsRead("friends", { rows: [], next: null }, new Set(["friends"]))).toBe(false);
    expect(needsRead("near", undefined, new Set())).toBe(false);
  });

  it("says plainly when it could not be read again", () => {
    const html = renderToStaticMarkup(<TakesFeedView seg="friends" vibe={null} rows={[{ take: take("t1") }]} loading={false} failed={false} stale onSeg={() => undefined} onVibe={() => undefined} />);
    expect(html.replace(/&#x27;/g, "'")).toContain(STALE);
  });
});

describe("a reaction shows at once (M8-11)", () => {
  const rows = () => [{ take: take("t1") }, { take: take("t2") }];
  const run = (call: () => Promise<Take["reactions"]>) => {
    let now: readonly FeedRow[] = rows();
    const done = reactNow(call, now[0]!.take, "helpful", (f) => { now = f(now); });
    return { done, now: () => now };
  };

  it("before the server answers, then takes the server's count", async () => {
    let answer: (v: Take["reactions"]) => void = () => undefined;
    const r = run(() => new Promise((ok) => { answer = ok; }));
    expect(r.now()[0]!.take.reactions).toEqual({ counts: { helpful: 3 }, mine: ["helpful"] });
    expect(r.now()[1]!.take.reactions).toEqual({ counts: { helpful: 2 }, mine: [] });
    answer({ counts: { helpful: 5 }, mine: ["helpful"] });
    expect(await r.done).toBe(true);
    expect(r.now()[0]!.take.reactions.counts).toEqual({ helpful: 5 });
  });

  it("and is put back if the call fails", async () => {
    const r = run(async () => { throw new Error("offline"); });
    expect(await r.done).toBe(false);
    expect(r.now()[0]!.take.reactions).toEqual({ counts: { helpful: 2 }, mine: [] });
  });
});

describe("room held while things load (M8-11, M9-12)", () => {
  it("your own card holds the line for the place name, until a name or no name", () => {
    const mine = take("m1", { mine: true });
    const draw = (rows: FeedRow[]) => renderToStaticMarkup(<TakesFeedView seg="yours" vibe={null} rows={rows} loading={false} failed={false} onSeg={() => undefined} onVibe={() => undefined} />);
    const waiting: FeedRow[] = [{ take: mine, naming: true }];
    expect(draw(waiting)).toContain('data-testid="takes-naming"');
    expect(draw(withName(waiting, targetKey(mine), "Made-up Grill"))).not.toContain("takes-naming");
    expect(draw(withName(waiting, targetKey(mine), null))).not.toContain("takes-naming");
  });

  it("one Take and Did you go load as blocks in the page's shape, not a spinner", () => {
    for (const el of [<Loading key="t" />, <DidYouGoView key="d" view={{ kind: "loading" }} busy={null} error={null} onRetry={() => undefined} onAnswer={() => undefined} />]) {
      const html = renderToStaticMarkup(el);
      expect(html).toContain('aria-busy="true"');
      expect(html).toContain("tn-skel");
      expect(html).not.toContain("tn-spinner");
    }
  });

  const composer = (view: object) => renderToStaticMarkup(
    <ComposerView on={{} as never} view={{ name: "Made-up Grill", from: "Place", d: { overall: null, tags: [], customTags: [], dishes: [], criteria: {}, text: "", photos: [], photoConsent: false, isSafetyReport: false }, quick: [], tagLabel: new Map(), groups: [], tagsFailed: false, crit: null, critFailed: false, showDetails: false, showTags: false, customTag: "", dish: "", popular: [], posting: false, error: null, why: null, discardAsk: false, photosFull: false, ...view }} />,
  );

  it("Write a Take holds the tag row and the details while they load", () => {
    expect(composer({ tagsLoading: true })).toContain("tn-skel");
    expect(composer({})).not.toContain("tn-skel");
    const details = composer({ showDetails: true });
    expect(details).toContain('aria-label="Loading the details"');
    expect(details).not.toContain("tn-spinner");
  });

  it("stars and detail dots answer a press; under Reduce Motion they only dim (M4-09)", () => {
    const html = composer({ showDetails: true, crit: { criteria: [{ key: "food", label: "Food" }], optional: [] } });
    expect(html.match(/<span class="c-press"/g)).toHaveLength(5);
    expect(html.match(/<button type="button" class="c-press" aria-label="Food/g)).toHaveLength(5);
    const css = readFileSync(new URL("../../../../src/consumer/me/press.css", import.meta.url), "utf8");
    expect(css).toContain("transform: scale(0.97); opacity: 0.85");
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.c-press:active:not\(:disabled\) \{ transform: none; \}/);
  });
});
