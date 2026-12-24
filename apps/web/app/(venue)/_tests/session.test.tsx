// The venue page's session: what is kept, when the token is renewed, and what a refused token does.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useVenueSession, VenueSessionProvider, SESSION_KEY } from "../_lib/session";
import { mount, settle, until } from "./dom";
import { VenueArea } from "../_components/VenueArea";

type Sent = { path: string; token: string | undefined };
let sent: Sent[] = [];
let serve: (s: Sent) => { status: number; body: unknown } | Promise<{ status: number; body: unknown }>;

const inMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString();
const session = (token: string, minutes = 60) => ({
  accessToken: token, refreshToken: `r-${token}`, expiresAt: inMinutes(minutes), sessionEndsAt: inMinutes(60 * 24),
  user: { id: "u1", kind: "member", firstName: "Asha" },
});
const refused = { status: 401, body: { error: { code: "unauthorized", message: "Sign in again." } } };
const venues = { status: 200, body: { venues: [] } };

let ctx: ReturnType<typeof useVenueSession>;
function Probe({ on }: { on: (c: typeof ctx) => void }) {
  on(useVenueSession());
  return null;
}
let page: Awaited<ReturnType<typeof mount>>;
async function start(stored: ReturnType<typeof session> | null) {
  page = await mount(null);
  await page.unmount();
  if (stored) localStorage.setItem(SESSION_KEY, JSON.stringify(stored));
  const { render } = await import("./dom");
  page = await render(<VenueSessionProvider mockOn claimsOpen><Probe on={(c) => { ctx = c; }} /></VenueSessionProvider>);
  await until(() => ctx.state.status !== "loading", "the session");
}
const kept = () => JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null") as { accessToken: string } | null;
const paths = () => sent.map((s) => `${s.path} ${s.token ?? "-"}`);

beforeEach(() => {
  sent = [];
  serve = () => venues;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    const s = { path: new URL(url, "http://venue.test/").pathname, token: headers.get("authorization")?.replace("Bearer ", "") };
    sent.push(s);
    const r = await serve(s);
    return new Response(JSON.stringify(r.body), { status: r.status });
  });
});
afterEach(async () => {
  await page.unmount();
  vi.unstubAllGlobals();
});

const API = "/auth";
const MOCK = "/venues/mock-api/me/venues";

describe("what is kept", () => {
  it("is signed out with nothing stored", async () => {
    await start(null);
    expect(ctx.state.status).toBe("signed-out");
    expect(sent).toEqual([]);
  });
  it("takes up a stored session, and drops one past its end", async () => {
    await start(session("a"));
    expect(ctx.state).toMatchObject({ status: "signed-in", me: { id: "u1" } });
    await page.unmount();
    await start({ ...session("a"), sessionEndsAt: inMinutes(-1) });
    expect(ctx.state.status).toBe("signed-out");
    expect(kept()).toBeNull();
  });
  it("is cleared by signing out, with the device id", async () => {
    await start(session("a"));
    serve = () => ({ status: 200, body: { ok: true } });
    await ctx.venue("listMyVenues");
    expect(localStorage.length).toBe(2);
    await ctx.signOut();
    await settle();
    expect(paths().at(-1)).toBe(`${API}/sign-out a`);
    expect(localStorage.length).toBe(0);
    expect(ctx.state.status).toBe("signed-out");
  });
});

describe("renewing", () => {
  it("renews a token about to run out, once for calls made together, and keeps the new one", async () => {
    serve = (s) => (s.path === `${API}/refresh` ? { status: 200, body: session("b") } : venues);
    await start(session("a", 0.5));
    await Promise.all([ctx.venue("listMyVenues"), ctx.venue("listMyVenues")]);
    expect(paths().filter((p) => p.startsWith(API))).toHaveLength(1);
    expect(paths().filter((p) => p === `${MOCK} b`)).toHaveLength(2);
    expect(kept()?.accessToken).toBe("b");
  });
  it("signs out when the renewal is refused", async () => {
    serve = () => refused;
    await start(session("a", 0.5));
    await until(() => ctx.state.status === "signed-out", "sign-out");
    expect(kept()).toBeNull();
  });
  it("keeps the session when the API is down", async () => {
    serve = () => ({ status: 503, body: { error: { code: "unavailable", message: "Down." } } });
    await start(session("a", 0.5));
    await settle();
    expect(ctx.state.status).toBe("signed-in");
    expect(kept()?.accessToken).toBe("a");
  });
});

describe("a refused token", () => {
  it("is renewed once and the call tried again", async () => {
    await start(session("a"));
    serve = (s) => (s.path === `${API}/refresh` ? { status: 200, body: session("b") } : s.token === "a" ? refused : venues);
    await expect(ctx.venue("listMyVenues")).resolves.toEqual({ venues: [] });
    expect(paths()).toEqual([`${MOCK} a`, `${API}/refresh -`, `${MOCK} b`]);
  });
  it("signs out when the new one is refused too", async () => {
    await start(session("a"));
    serve = (s) => (s.path === `${API}/refresh` ? { status: 200, body: session("b") } : refused);
    await expect(ctx.venue("listMyVenues")).rejects.toMatchObject({ status: 401 });
    await settle();
    expect(ctx.state.status).toBe("signed-out");
    expect(kept()).toBeNull();
  });
  it("is compared with the one that was sent: a renewal that happened meanwhile is used, not renewed again", async () => {
    await start(session("a"));
    let answer!: (r: typeof refused) => void;
    serve = (s) => (s.token === "a" ? new Promise((r) => { answer = r; }) : venues);
    const call = ctx.venue("listMyVenues");
    await until(() => sent.length === 1, "the first call");
    ctx.signedIn(session("b") as never); // another call, or tab, renewed while this one was on its way
    answer(refused);
    await expect(call).resolves.toEqual({ venues: [] });
    expect(paths()).toEqual(["/venues/mock-api/me/venues a", "/venues/mock-api/me/venues b"]);
  });
});

// pwalk13 M1: the web server is asked to drop the public page's cached reads, as the signed-in person.
describe("refreshing the public page", () => {
  it("sends the token, and answers whether it worked", async () => {
    await start(session("a"));
    serve = () => ({ status: 200, body: {} });
    expect(await ctx.refreshPublicPage("p1")).toBe(true);
    expect(paths().at(-1)).toBe("/api/places/p1/refresh a");
    serve = () => ({ status: 503, body: {} });
    expect(await ctx.refreshPublicPage("p1")).toBe(false);
  });
});

// pwfix36 (p13n17): an address with no venue says so, and offers the way back.
describe("a venue that is not there", () => {
  const fail = (status: number, code: string, message: string) => ({ status, body: { error: { code, message } } });
  async function open(placeId: string) {
    serve = (s) => {
      if (s.path === "/me/venue-claims") return { status: 200, body: { claims: [] } };
      if (s.path === `/venues/${placeId}/listing`) return placeId === "nope" ? fail(400, "bad_request", "Check the params.") : fail(403, "forbidden", "Claim the venue first.");
      if (s.path === `/places/${placeId}`) return placeId === "nope" ? fail(400, "bad_request", "Check the params.") : fail(404, "not_found", "No such place.");
      return venues;
    };
    await start(session("a"));
    await page.unmount();
    const { render } = await import("./dom");
    page = await render(<VenueSessionProvider mockOn claimsOpen><VenueArea placeId={placeId}>x</VenueArea></VenueSessionProvider>);
    await until(() => document.querySelector("h1") || document.body.textContent?.includes("Try again"), "the answer");
  }
  it.each([["a bad ID", "nope"], ["an unknown ID", "00000000-0000-4000-8000-000000000000"]])("%s shows that page", async (_what, id) => {
    await open(id);
    expect(document.body.textContent).toContain("We can't find that venue");
    expect(document.body.textContent).not.toContain("Claim this venue");
    expect(document.body.textContent).not.toContain("Check the params");
    expect([...document.querySelectorAll("a")].some((a) => a.textContent === "Your venues" && a.getAttribute("href") === "/venues")).toBe(true);
  });
});
