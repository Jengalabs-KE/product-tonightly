// @vitest-environment jsdom
// Someone who says they are under 18 gets no 18+ places on the pages our server draws. The server cannot see the
// sign-in, so a cookie tells it, and it tells the API. All data is made up.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  refresh: vi.fn(),
  jar: new Map<string, string>(),
  outside: false,
  state: { status: "loading", me: null } as { status: string; me: { saidUnder18?: boolean } | null },
}));
vi.mock("next/navigation", () => {
  const router = { refresh: h.refresh };
  return { useRouter: () => router };
});
vi.mock("next/headers", () => ({
  cookies: async () => {
    if (h.outside) throw new Error("`cookies` was called outside a request scope.");
    return { get: (name: string) => (h.jar.has(name) ? { value: h.jar.get(name) } : undefined) };
  },
}));
vi.mock("../session/SessionProvider", () => ({ useSession: () => ({ state: h.state }) }));

const { serverApi, sharedServerApi, viewerHeaders } = await import("../lib/server-api");
const { Under18 } = await import("../session/Under18");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
beforeEach(() => {
  h.refresh.mockClear();
  h.jar.clear();
  h.outside = false;
  document.cookie = "pl_u18=; path=/; max-age=0";
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

describe("the web server's reads", () => {
  /** The header the API is sent for one read. */
  async function sent(options?: { forViewer?: boolean }) {
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ places: [] }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetch);
    await serverApi(60, options).call("searchPlaces", { query: { q: "made up" } });
    return new Headers(fetch.mock.calls[0]![1]?.headers).get("x-leave-out-18");
  }

  it("ask for 18+ places to be left out only when the browser's person said it", async () => {
    expect(await sent()).toBeNull();
    h.jar.set("pl_u18", "1");
    expect(await sent()).toBe("1");
    expect(await sent({ forViewer: false })).toBeNull();
  });

  it("never share a kept answer between someone under 18 and everyone else", async () => {
    const fetch = vi.fn(async (_url: string, init?: RequestInit) => new Response(JSON.stringify({ places: [], young: new Headers(init?.headers).get("x-leave-out-18") }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetch);
    const read = (options?: { forViewer?: boolean }) => sharedServerApi(options).call("searchPlaces", { query: { q: "made up, shared" } });
    await read();
    h.jar.set("pl_u18", "1");
    await read();
    await read(); // their own answer, shared
    await read({ forViewer: false }); // the first one, for everyone
    expect(fetch.mock.calls.map((c) => new Headers(c[1]?.headers).get("x-leave-out-18"))).toEqual([null, "1"]);
  });

  it("work with no visitor, as in a build", async () => {
    h.outside = true;
    expect(await sent()).toBeNull();
  });
});

describe("reads that do not go through the shared client", () => {
  const TAKE = "11111111-1111-4111-8111-111111111111";
  const headers = async (read: () => Promise<unknown>) => {
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response("{}", { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetch);
    await read();
    return fetch.mock.calls.map((c) => new Headers(c[1]?.headers).get("x-leave-out-18"));
  };

  it("a place's Takes, dishes and ratings (the page passes it on), one Take's page and its photo say it too", async () => {
    const { placeDishes, placeRatings, placeTakes } = await import("@/app/(consumer)/_lib/takes");
    const page = await import("@/app/(consumer)/takes/[takeId]/page");
    const photo = await import("@/app/(consumer)/takes/[takeId]/photos/[photoId]/route");
    const reads = [
      async () => placeTakes("p1", await viewerHeaders()), async () => placeDishes("p1", await viewerHeaders()), async () => placeRatings("p1", await viewerHeaders()),
      () => page.default({ params: Promise.resolve({ takeId: TAKE }) }),
      () => photo.GET(new Request("http://x.test"), { params: Promise.resolve({ takeId: TAKE, photoId: TAKE }) }),
    ];
    for (const read of reads) expect(await headers(read)).toEqual([null]);
    h.jar.set("pl_u18", "1");
    for (const read of reads) expect(await headers(read)).toEqual(["1"]);
  });
});

describe("the cookie", () => {
  const show = (state: typeof h.state) => {
    h.state = state;
    act(() => root.render(<Under18 />));
  };

  it("is set while the person says it, goes when they take it back or sign out, and each change redraws the page once", () => {
    show({ status: "loading", me: null });
    expect(document.cookie).not.toContain("pl_u18");
    show({ status: "in", me: { saidUnder18: true } });
    expect(document.cookie).toContain("pl_u18=1");
    show({ status: "in", me: { saidUnder18: true } });
    expect(h.refresh).toHaveBeenCalledTimes(1);
    show({ status: "in", me: { saidUnder18: false } });
    expect(document.cookie).not.toContain("pl_u18");
    show({ status: "in", me: { saidUnder18: true } });
    show({ status: "out", me: null });
    expect(document.cookie).not.toContain("pl_u18");
    expect(h.refresh).toHaveBeenCalledTimes(4);
  });

  it("is never set, and no page redrawn, for someone who said nothing or is signed out", () => {
    show({ status: "in", me: {} });
    show({ status: "out", me: null });
    expect(document.cookie).not.toContain("pl_u18");
    expect(h.refresh).not.toHaveBeenCalled();
  });
});
