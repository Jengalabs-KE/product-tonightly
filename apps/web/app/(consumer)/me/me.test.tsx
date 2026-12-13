// Me on the web (team review 11.1 to 11.3): signed out it keeps the look and low data with a way in;
// low data is kept on this browser and drops photos from Take cards.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ status: "signed-out" as string }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({
  useSession: () => ({ state: { status: session.status }, getToken: async () => null, api: { call: async () => ({ sessions: [] }) } }),
  deviceId: () => "test-device",
  errorText: () => "error",
}));

const { MePage } = await import("@/src/consumer/me/Me");
const { readLowData, setLowData } = await import("@/src/consumer/me/look");
const { TakeFeedCard } = await import("../takes/_components/TakeFeedCard");

afterEach(() => {
  vi.unstubAllGlobals();
  session.status = "signed-out";
});

function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

describe("Me", () => {
  it("signed out: the look and low data still work, with a way to make an account", () => {
    const html = renderToStaticMarkup(<MePage />);
    expect(html).toContain('data-testid="me-signed-out"');
    expect(html).toContain("Make an account to keep your nights");
    expect(html).toContain('href="/sign-in?next=%2Fme"');
    expect(html).toContain("Device");
    expect(html).toContain("Low data");
    expect(html).not.toMatch(/Tonightly/);
  });

  it("loading: a spinner, not a sign-in prompt", () => {
    session.status = "loading";
    expect(renderToStaticMarkup(<MePage />)).toContain('aria-busy="true"');
  });
});

describe("low data", () => {
  it("is kept on this browser and can be turned off", () => {
    vi.stubGlobal("localStorage", memoryStorage());
    expect(readLowData()).toBe(false);
    setLowData(true);
    expect(readLowData()).toBe(true);
    setLowData(false);
    expect(readLowData()).toBe(false);
  });

  it("drops the photo from a Take card", () => {
    const take = {
      id: "11111111-1111-4111-8111-111111111111", target: { kind: "place" as const, placeId: "22222222-2222-4222-8222-222222222222" },
      author: { id: "33333333-3333-4333-8333-333333333333", handle: null, firstName: "Zawadi", photoPath: null }, formerUser: false, mine: false,
      overall: 4, criteria: {}, text: "Good.", tags: [], customTags: [],
      photos: [{ id: "44444444-4444-4444-8444-000000000001", path: "x/a.jpg", url: "https://storage.test/a.jpg", dishTag: null }],
      verification: { level: "v0" as const, badge: null }, status: "live" as const, reactions: { counts: {}, mine: [] }, reply: null,
      createdAt: "2026-12-12T18:00:00.000Z", editedAt: null,
    };
    expect(renderToStaticMarkup(<TakeFeedCard take={take} signedIn={false} />)).toContain("<img");
    expect(renderToStaticMarkup(<TakeFeedCard take={take} signedIn={false} lowData />)).not.toContain("<img");
  });
});
