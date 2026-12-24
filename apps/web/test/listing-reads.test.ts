/** Pages and pictures of one listing ask the API each time and keep no old answer. Made-up IDs only. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/consumer/plan/MyPlansStrip", () => ({ MyPlansStrip: () => null }));
vi.mock("../src/consumer/components/AskForm", () => ({ AskForm: () => null }));

const ID = "00000000-0000-4000-8000-000000000001";
const PHOTO = "00000000-0000-4000-8000-000000000002";
type Seen = { url: string; revalidate: unknown };

function api(): Seen[] {
  const seen: Seen[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit & { next?: { revalidate?: unknown } }) => {
    seen.push({ url: String(url), revalidate: init?.next?.revalidate });
    return new Response(JSON.stringify({ error: { code: "not_found", message: "Not listed." } }), { status: 404 });
  }));
  return seen;
}
const p = (o: Record<string, string>) => Promise.resolve(o) as never;
const DIR = "../app/(consumer)";

describe("one listing, read by its ID", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["the place page", async () => (await import(`${DIR}/places/[placeId]/[[...slug]]/page.tsx`)).generateMetadata({ params: p({ placeId: ID }) })],
    ["the event page", async () => (await import(`${DIR}/events/[eventId]/[[...slug]]/page.tsx`)).generateMetadata({ params: p({ eventId: ID }) })],
    ["the thing-to-do page", async () => (await import(`${DIR}/activities/[activityId]/page.tsx`)).generateMetadata({ params: p({ activityId: ID }) })],
    ["the place card", async () => (await import(`${DIR}/cards/place/[placeId]/route.tsx`)).GET(new Request("http://x.test/"), { params: p({ placeId: ID }) })],
    ["the event card", async () => (await import(`${DIR}/cards/event/[eventId]/route.tsx`)).GET(new Request("http://x.test/"), { params: p({ eventId: ID }) })],
    ["a place photo", async () => (await import(`${DIR}/places/[placeId]/photos/[photoId]/route.ts`)).GET(new Request("http://x.test/"), { params: p({ placeId: ID, photoId: PHOTO }) })],
  ])("%s", async (_name, open) => {
    const seen = api();
    await open();
    const reads = seen.filter((s) => s.url.includes(ID));
    expect(reads.length).toBeGreaterThan(0);
    expect(reads.map((r) => r.revalidate)).toEqual(reads.map(() => 0));
  });
});

/**
 * Pages that list places, events and things to do name nothing from an old answer either: a hidden or removed
 * listing is gone from them on the next visit. Only answers that name no listing may be kept.
 */
describe("lists", () => {
  // The areas, and which collections have something in them (Home shows their titles only).
  const KEPT_ON_HOME = /\/areas\?|\/search\?|\/feeds?\/(collections|business_this_month)/;
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["Home", "/page.tsx", {}, KEPT_ON_HOME],
    ["Explore", "/explore/page.tsx", {}, null],
    ["Explore with a filter", "/explore/page.tsx", { open: "1", vibe: "rooftop" }, null],
    ["Events", "/events/page.tsx", { when: "week" }, null],
    ["Search", "/search/page.tsx", { q: "made-up cafe" }, null],
    ["the map", "/map/page.tsx", {}, null],
  ] as const)("%s", async (_name, file, search, kept) => {
    const seen = api();
    const { renderToReadableStream } = await import("react-dom/server.edge" as string).catch(() => import("react-dom/server"));
    const mod = await import(`${DIR}${file}`);
    const node = await mod.default({ searchParams: p(search) });
    // Rows that load inside the page are read when it is rendered.
    await (await renderToReadableStream(node, { onError: () => undefined })).allReady.catch(() => undefined);
    expect(mod.dynamic).toBe("force-dynamic");
    expect(mod.revalidate).toBeUndefined();
    const lists = seen.filter((s) => !kept?.test(s.url));
    expect(lists.length).toBeGreaterThan(0);
    expect(lists.filter((s) => s.revalidate !== 0)).toEqual([]);
  });

  it("a collection", async () => {
    const seen = api();
    await (await import(`${DIR}/collections/[id]/page.tsx`)).default({ params: p({ id: "rooftops" }) });
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.filter((s) => s.revalidate !== 0)).toEqual([]);
  });
});

describe("the sitemap", () => {
  let listed = true;
  let asked = 0;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    listed = true;
    asked = 0;
    vi.stubEnv("NODE_ENV", "production"); // the made-up answers below hold only what the sitemap reads
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: { next?: { revalidate?: unknown } }) => {
      asked++;
      expect(init?.next?.revalidate).toBe(0);
      const places = listed && String(url).includes("/places") ? [{ id: ID, name: "Made-up Cafe", status: "open" }] : [];
      return new Response(JSON.stringify({ places, events: [], items: [] }), { status: 200, headers: { "content-type": "application/json" } });
    }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("drops a hidden listing within half a minute, and many asks at once cost the API one round", async () => {
    const mod = await import(`${DIR}/sitemap.ts`);
    expect(mod.revalidate).toBeUndefined();
    expect(mod.dynamic).toBe("force-dynamic");
    const has = async () => ((await mod.default()) as { url: string }[]).some((e) => e.url.includes(ID));
    expect(await has()).toBe(true);
    const oneRound = asked;
    await Promise.all([has(), has(), has()]);
    expect(asked).toBe(oneRound);
    listed = false;
    vi.setSystemTime(Date.now() + 31_000);
    expect(await has()).toBe(false);
    expect(asked).toBe(oneRound * 2);
  });
});
