/** Pages and pictures of one listing ask the API each time and keep no old answer. Made-up IDs only. */
import { afterEach, describe, expect, it, vi } from "vitest";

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
