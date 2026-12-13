/**
 * The web's Takes pages: the Take page with photos (and its photo route), "Did you go?" in every
 * state, the calls, and the mirrored shapes against the API's real contract.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as contract from "../../../../../api/src/modules/takes/contract";
import { DidYouGoView, type View } from "../_components/DidYouGo";

// The Take page's reactions read the session; here nobody is signed in.
vi.mock("@/src/consumer/session/SessionProvider", () => ({
  useSession: () => ({ state: { status: "signed-out" }, getToken: async () => null }),
  deviceId: () => "test-device",
}));
import { askLine, didYouGoCalls, loadPhoto, loadTake, MAX_PHOTO_BYTES, photoHref, takePageRoutes, takeView, type DidYouGoAsk, type Take } from "../_lib/takes";

const TAKE_ID = "11111111-1111-4111-8111-111111111111";
const PLACE = "22222222-2222-4222-8222-222222222222";
const PLAN = "33333333-3333-4333-8333-333333333333";
const P1 = "44444444-4444-4444-8444-000000000001";
const P2 = "44444444-4444-4444-8444-000000000002";
const P3 = "44444444-4444-4444-8444-000000000003";
const T = "2026-12-01T19:00:00.000Z";
const BASE = "http://api.test";

const TAKE: Take = {
  id: TAKE_ID,
  target: { kind: "place", placeId: PLACE },
  author: { id: PLAN, handle: "wanjiru.ke", firstName: "Wanjiru", photoPath: null, photoUrl: null },
  formerUser: false, mine: false, overall: 4.5, criteria: { food: 5, service: 4 }, text: "Grilled tilapia, worth the wait.",
  tags: ["live-music"], customTags: [],
  photos: [
    { id: P1, path: `${PLAN}/a.jpg`, url: "https://storage.test/object/sign/takes/a.jpg?token=r", dishTag: "Tilapia" },
    { id: P2, path: `${PLAN}/b.jpg`, url: "https://storage.test/object/sign/takes/b.jpg?token=r", dishTag: null },
    // Storage not set up: no link, nothing to show.
    { id: P3, path: `${PLAN}/c.jpg`, url: null, dishTag: null },
  ],
  verification: { level: "v2", badge: "Booked with Plansy" }, status: "live",
  reactions: { counts: { yummy: 2, helpful: 1 }, mine: [] }, reply: null, createdAt: T, editedAt: null,
};
const ASK: DidYouGoAsk = { planId: PLAN, title: "Friday dinner", occasion: "dinner", startedAt: T, target: { kind: "place", id: PLACE, name: "Saffron Yard" } };

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const image = (type = "image/jpeg", bytes = 10) => new Response(new Uint8Array(bytes), { status: 200, headers: { "content-type": type, "content-length": String(bytes) } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("mirrored routes and shapes match the API's contract", () => {
  it("each route is the API's, with the same method, path and access", () => {
    for (const [name, def] of Object.entries(takePageRoutes)) {
      const real = (contract.takeRoutes as Record<string, { method: string; path: string; access: string }>)[name];
      expect(real, name).toBeTruthy();
      expect({ method: real!.method, path: real!.path, access: real!.access }).toEqual(def);
    }
  });

  it("the Take and the ask the pages read parse with the real schemas", () => {
    const full = { ...TAKE, language: "en", isSafetyReport: false, commentsOff: false, commentCount: 0 };
    expect(contract.TakeResponse.parse({ take: full }).take.photos).toHaveLength(3);
    expect(contract.DidYouGoResponse.parse({ ask: ASK }).ask?.planId).toBe(PLAN);
    expect(contract.DidYouGoResponse.parse({ ask: null }).ask).toBeNull();
  });
});

describe("loading a Take for its page", () => {
  it("returns the Take, with photos, from the public route", async () => {
    const f = vi.fn(async () => json(200, { take: TAKE }));
    const r = await loadTake(TAKE_ID, BASE, f as never);
    expect(r).toEqual({ kind: "ok", take: TAKE });
    expect(f).toHaveBeenCalledWith(`${BASE}/takes/${TAKE_ID}`, expect.objectContaining({ cache: "no-store" }));
  });

  it("says not found for a 404 or an odd ID (without calling), and error for anything else", async () => {
    const never = vi.fn();
    expect(await loadTake("not-a-uuid", BASE, never as never)).toEqual({ kind: "not_found" });
    expect(never).not.toHaveBeenCalled();
    expect(await loadTake(TAKE_ID, BASE, (async () => json(404, { error: { code: "not_found", message: "No such Take." } })) as never)).toEqual({ kind: "not_found" });
    expect(await loadTake(TAKE_ID, BASE, (async () => json(503, {})) as never)).toEqual({ kind: "error" });
    expect(await loadTake(TAKE_ID, BASE, (async () => { throw new Error("down"); }) as never)).toEqual({ kind: "error" });
    expect(await loadTake(TAKE_ID, BASE, (async () => new Response("<html>", { status: 200 })) as never)).toEqual({ kind: "error" });
  });
});

describe("what the Take page shows", () => {
  it("shows each photo with a signed link, from this site's own photo route, with its dish name", () => {
    const v = takeView(TAKE);
    expect(v.photos).toEqual([
      { id: P1, src: `/takes/${TAKE_ID}/photos/${P1}`, alt: "Photo: Tilapia", dishTag: "Tilapia" },
      { id: P2, src: `/takes/${TAKE_ID}/photos/${P2}`, alt: "Photo from the Take", dishTag: null },
    ]);
    expect(v.who).toBe("Wanjiru");
    expect(v.criteria).toBe("Food 5 · Service 4");
    expect(v.badge).toBe("Booked with Plansy");
    expect(v.reactions).toBe(3);
    expect(v.placeHref).toBe(`/places/${PLACE}`);
    expect(v.tags).toEqual(["live music"]);
  });

  it("names a former user, links an event, and has no photos when none are signed", () => {
    const v = takeView({ ...TAKE, formerUser: true, author: null, target: { kind: "event", eventId: PLACE }, photos: [TAKE.photos[2]!], verification: { level: "v1", badge: null } });
    expect(v.who).toBe("Former user");
    expect(v.placeHref).toBe(`/events/${PLACE}`);
    expect(v.photos).toEqual([]);
    expect(v.badge).toBe("Checked in");
  });
});

describe("the photo route's loader", () => {
  it("fetches the photo from its signed link and passes the image on", async () => {
    const f = vi.fn(async (url: string) => (url.startsWith(BASE) ? json(200, { take: TAKE }) : image("image/jpeg", 12)));
    const r = await loadPhoto(TAKE_ID, P1, BASE, f as never);
    expect(r.kind).toBe("ok");
    if (r.kind === "ok") {
      expect(r.contentType).toBe("image/jpeg");
      expect(r.body.byteLength).toBe(12);
    }
    expect(f).toHaveBeenLastCalledWith(TAKE.photos[0]!.url, expect.anything());
  });

  it("refuses a photo that is not on the Take, has no link, is not an image, or is too big", async () => {
    const withTake = (photo: Response) => (async (url: string) => (url.startsWith(BASE) ? json(200, { take: TAKE }) : photo)) as never;
    expect(await loadPhoto(TAKE_ID, "55555555-5555-4555-8555-555555555555", BASE, withTake(image()))).toEqual({ kind: "not_found" });
    expect(await loadPhoto(TAKE_ID, P3, BASE, withTake(image()))).toEqual({ kind: "not_found" });
    expect(await loadPhoto(TAKE_ID, "nope", BASE, withTake(image()))).toEqual({ kind: "not_found" });
    expect(await loadPhoto(TAKE_ID, P1, BASE, withTake(image("text/html")))).toEqual({ kind: "error" });
    expect(await loadPhoto(TAKE_ID, P1, BASE, withTake(new Response(null, { status: 200, headers: { "content-type": "image/png", "content-length": String(MAX_PHOTO_BYTES + 1) } })))).toEqual({ kind: "error" });
    expect(await loadPhoto(TAKE_ID, P1, BASE, withTake(new Response("gone", { status: 400 })))).toEqual({ kind: "error" });
    expect(await loadPhoto(TAKE_ID, P1, BASE, (async () => json(404, {})) as never)).toEqual({ kind: "not_found" });
  });

  it("the route answers 200 with the image, 404 when not found, 502 when Storage fails", async () => {
    const { GET } = await import("../[takeId]/photos/[photoId]/route");
    const call = (photoId: string) => GET(new Request("http://web.test"), { params: Promise.resolve({ takeId: TAKE_ID, photoId }) });
    let photo: Response = image("image/webp", 8);
    vi.stubGlobal("fetch", (async (url: string) => (String(url).includes("/takes/") && !String(url).includes("storage.test") ? json(200, { take: TAKE }) : photo)) as never);
    const ok = await call(P1);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toBe("image/webp");
    expect(ok.headers.get("x-content-type-options")).toBe("nosniff");
    expect((await call(P3)).status).toBe(404);
    photo = new Response("no", { status: 403 });
    expect((await call(P1)).status).toBe(502);
    expect(photoHref(TAKE_ID, P1)).toBe(`/takes/${TAKE_ID}/photos/${P1}`);
  });
});

describe("the Take page", () => {
  it("renders the Take with its photos, and an error state when the API is down", async () => {
    const { default: TakePage } = await import("../[takeId]/page");
    vi.stubGlobal("fetch", (async () => json(200, { take: TAKE })) as never);
    const html = renderToStaticMarkup(await TakePage({ params: Promise.resolve({ takeId: TAKE_ID }) }));
    expect(html).toContain('data-testid="take-page"');
    expect(html).toContain(`src="/takes/${TAKE_ID}/photos/${P1}"`);
    expect(html).toContain(`src="/takes/${TAKE_ID}/photos/${P2}"`);
    expect(html).not.toContain(P3);
    expect(html).toContain("Grilled tilapia, worth the wait.");
    expect(html).toContain("Tilapia");
    expect(html).toContain('data-testid="take-reactions"');
    expect(html).toContain("Yummy 2");
    expect(html).not.toContain("Your Take is up");

    // Straight after posting (v3 `take-posted`): the Take says it is up, and links to all yours.
    const posted = renderToStaticMarkup(await TakePage({ params: Promise.resolve({ takeId: TAKE_ID }), searchParams: Promise.resolve({ posted: "1" }) }));
    expect(posted).toContain("Your Take is up.");
    expect(posted).toContain('href="/takes?tab=yours"');

    vi.stubGlobal("fetch", (async () => json(503, {})) as never);
    const down = renderToStaticMarkup(await TakePage({ params: Promise.resolve({ takeId: TAKE_ID }) }));
    expect(down).toContain('data-testid="take-error"');
  });

  it("is a 404 for a Take that is gone or not public", async () => {
    const { default: TakePage } = await import("../[takeId]/page");
    vi.stubGlobal("fetch", (async () => json(404, {})) as never);
    await expect(TakePage({ params: Promise.resolve({ takeId: TAKE_ID }) })).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
  });
});

describe("Did you go? on the web", () => {
  it("calls the signed-in routes with the token and device ID, and refuses without a token", async () => {
    const f = vi.fn(async (url: string, _init?: RequestInit) => (url.endsWith("/seen") ? json(200, { ok: true }) : json(200, { ask: ASK })));
    const c = didYouGoCalls(BASE, async () => "tok-1", "web-dev-1", f as never);
    expect((await c.get()).ask?.planId).toBe(PLAN);
    await c.seen(PLAN);
    expect(f.mock.calls.map((x) => [(x[1]!).method, x[0]])).toEqual([["GET", `${BASE}/me/did-you-go`], ["POST", `${BASE}/me/did-you-go/${PLAN}/seen`]]);
    for (const [, init] of f.mock.calls as unknown as [string, RequestInit][]) {
      expect((init.headers as Record<string, string>).authorization).toBe("Bearer tok-1");
      expect((init.headers as Record<string, string>)["x-device-id"]).toBe("web-dev-1");
    }
    await expect(didYouGoCalls(BASE, async () => null, "d", f as never).get()).rejects.toMatchObject({ status: 401 });
    await expect(c.seen("not-a-plan")).rejects.toMatchObject({ status: 400 });
    await expect(didYouGoCalls(BASE, async () => "t", "d", (async () => json(503, { error: { message: "Busy." } })) as never).get()).rejects.toMatchObject({ status: 503, message: "Busy." });
  });

  const draw = (view: View, o: { busy?: "yes" | "no" | null; error?: string | null } = {}) =>
    renderToStaticMarkup(<DidYouGoView view={view} busy={o.busy ?? null} error={o.error ?? null} onRetry={() => undefined} onAnswer={() => undefined} />);

  it("draws every state: loading, error, nothing to ask, the question, saving, a failed No, Yes and No", () => {
    expect(draw({ kind: "loading" })).toContain('aria-label="Loading"');
    expect(draw({ kind: "error" })).toContain('data-testid="dyg-error"');
    expect(draw({ kind: "none" })).toContain("Nothing to ask right now.");
    const q = draw({ kind: "ask", ask: ASK });
    expect(q).toContain("Did you go to Saffron Yard?");
    expect(q).toContain("Yes, I went");
    expect(q).toContain("No, I didn&#x27;t go");
    const saving = draw({ kind: "ask", ask: ASK }, { busy: "no" });
    expect(saving.match(/disabled=""/g)?.length).toBe(2);
    expect(draw({ kind: "ask", ask: ASK }, { error: "We couldn't save that." })).toContain("We couldn&#x27;t save that.");
    const yes = draw({ kind: "yes", ask: ASK });
    expect(yes).toContain(`href="/takes/new?placeId=${PLACE}&amp;planId=${PLAN}"`);
    expect(draw({ kind: "yes", ask: { ...ASK, target: null } })).toContain('href="/takes/new"');
    expect(yes).toContain(`href="/places/${PLACE}"`);
    expect(draw({ kind: "no" })).toContain("we won&#x27;t ask about this one again");
    expect(askLine({ target: null, title: null })).toBe("Did you go?");
    expect(draw({ kind: "ask", ask: { ...ASK, target: null } })).toContain("nothing to review");
  });
});
