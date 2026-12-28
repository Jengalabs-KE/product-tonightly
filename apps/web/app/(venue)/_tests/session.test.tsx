// The venue page's session: what is kept, when the token is renewed, and what a refused token does.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useVenueSession, VenueSessionProvider, SESSION_KEY } from "../_lib/session";
import { act } from "react";
import { button, click, mount, render, settle, type, until } from "./dom";
import { ClaimFlow } from "../_components/claim/ClaimFlow";
import { VenueArea } from "../_components/VenueArea";
import { VenueHome } from "../_components/VenueHome";
import { VENUE_TERMS } from "@tonightly/contracts";

vi.mock("next/navigation", () => ({ usePathname: () => "/venues/p1", useRouter: () => ({ push: () => {} }) }));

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

// A shared computer: one person's refused call must not go out again as the next person.
describe("a refused call, with another account in the tab by then", () => {
  const other = (token: string) => ({ ...session(token), user: { id: "u2", kind: "member", firstName: "Baraka" } });
  /** Every token of the first account is refused; `held` calls wait for `answer`. */
  function hold() {
    const waiting: Array<() => void> = [];
    serve = (s) => (s.token === "a" ? new Promise((r) => { waiting.push(() => r(refused)); }) : venues);
    return { waiting, answer: () => waiting.forEach((go) => go()) };
  }

  it.each([
    ["the venue caller", () => ctx.venue("listMyVenues") as Promise<unknown>],
    ["the shared client", () => ctx.api.call("getMe") as Promise<unknown>],
  ])("%s: is not tried again, and the new person stays signed in", async (_what, run) => {
    await start(session("a"));
    const { waiting, answer } = hold();
    const call = run();
    const failed = expect(call).rejects.toMatchObject({ status: 401 });
    await until(() => waiting.length === 1, "the first call");
    ctx.signedIn(other("b") as never);
    answer();
    await failed;
    await settle();
    expect(sent.map((s) => s.token)).toEqual(["a"]);
    expect(ctx.state).toMatchObject({ status: "signed-in", me: { id: "u2" } });
    expect(kept()?.accessToken).toBe("b");
  });

  it("nor when the other tab changed the account and this one has not heard yet", async () => {
    await start(session("a"));
    const { waiting, answer } = hold();
    const failed = expect(ctx.venue("listMyVenues")).rejects.toMatchObject({ status: 401 });
    await until(() => waiting.length === 1, "the first call");
    localStorage.setItem(SESSION_KEY, JSON.stringify(other("b")));
    answer();
    await failed;
    await settle();
    expect(sent.map((s) => s.token)).toEqual(["a"]);
    expect(kept()?.accessToken).toBe("b");
  });

  it("nor when the account changes during the second try: its refusal does not sign the new person out", async () => {
    await start(session("a"));
    let answer!: (r: typeof refused) => void;
    serve = (s) => (s.path === `${API}/refresh` ? { status: 200, body: session("a2") } : s.token === "a2" ? new Promise((r) => { answer = r; }) : s.token === "a" ? refused : venues);
    const failed = expect(ctx.venue("listMyVenues")).rejects.toMatchObject({ status: 401 });
    await until(() => sent.at(-1)?.token === "a2", "the second try");
    ctx.signedIn(other("b") as never);
    answer(refused);
    await failed;
    await settle();
    expect(ctx.state).toMatchObject({ status: "signed-in", me: { id: "u2" } });
    expect(kept()?.accessToken).toBe("b");
  });

  it("nor a call made while signed out", async () => {
    await start(null);
    let answer!: (r: typeof refused) => void;
    serve = (s) => (s.token ? venues : new Promise((r) => { answer = r; }));
    const failed = expect(ctx.venue("listMyVenues")).rejects.toMatchObject({ status: 401 });
    await until(() => sent.length === 1, "the first call");
    ctx.signedIn(other("b") as never);
    answer(refused);
    await failed;
    expect(sent.map((s) => s.token)).toEqual([undefined]);
    expect(kept()?.accessToken).toBe("b");
  });
});

// A claim not yet sent is kept in the tab for a reload. It goes when the person does.
describe("the unsent claim", () => {
  const LINK = "https://saffron.example/about";
  const place = { id: "p1", name: "Saffron Yard", category: "food", subcategory: null, address: null, isClaimed: false, whatsapp: null, lastVerified: null, source: null };
  const person = (id: string, token: string) => ({ ...session(token), user: { id, kind: "member", firstName: null } });
  const text = () => document.body.textContent ?? "";
  const drafts = () => Array.from({ length: sessionStorage.length }, (_, i) => `${sessionStorage.key(i)} ${sessionStorage.getItem(sessionStorage.key(i)!)}`).join("\n");
  const nameBox = () => document.querySelector<HTMLInputElement>('input[autocomplete="given-name"]')!;
  const otherTab = (next: unknown) => act(async () => {
    if (next) localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    else localStorage.removeItem(SESSION_KEY);
    window.dispatchEvent(new window.StorageEvent("storage", { key: SESSION_KEY }));
  });

  /** Signed in, on the method step, with a link and a first name typed. */
  async function halfway() {
    serve = (s) => (s.path === "/me/venue-claims" ? { status: 200, body: { claims: [] } } : { status: 200, body: { ok: true } });
    await start(person("u1", "a") as never);
    await page.unmount();
    page = await render(<VenueSessionProvider mockOn={false} claimsOpen><Probe on={(c) => { ctx = c; }} /><ClaimFlow place={place} /></VenueSessionProvider>);
    await until(() => text().includes("Yes, it's mine"), "the start");
    await click(button("Yes, it's mine"));
    await type(document.querySelector('input[type="url"]')!, LINK);
    await type(nameBox(), "Asha");
    expect(drafts()).toContain("Asha");
    expect(drafts()).toContain(LINK);
    sessionStorage.setItem("tn.other", "kept");
  }
  const onlyOther = () => expect(drafts()).toBe("tn.other kept");

  it("is cleared by signing out, for every venue, and nothing else in the tab is", async () => {
    await halfway();
    sessionStorage.setItem("tn.venue.claim.v1.u1.p2", JSON.stringify({ firstName: "Asha" }));
    await click(button("Sign out"));
    await until(() => ctx.state.status === "signed-out", "sign-out");
    onlyOther();
    expect(localStorage.length).toBe(0);
  });

  it("also when the API cannot be reached", async () => {
    await halfway();
    serve = () => { throw new TypeError("down"); };
    await click(button("Sign out"));
    await until(() => ctx.state.status === "signed-out", "sign-out");
    onlyOther();
  });

  it("also when another tab signs out", async () => {
    await halfway();
    await otherTab(null);
    expect(ctx.state.status).toBe("signed-out");
    onlyOther();
  });

  it("does not pass to the next person when another tab changes the account", async () => {
    await halfway();
    await otherTab(person("u2", "b"));
    await until(() => text().includes("Yes, it's mine"), "the start, for the next person");
    expect(drafts()).not.toContain("Asha");
    expect(drafts()).not.toContain(LINK);
    await click(button("Yes, it's mine"));
    expect(nameBox().value).toBe("");
  });

  it("stays through a reload and a renewed token", async () => {
    await halfway();
    await act(async () => ctx.signedIn(person("u1", "a2") as never));
    expect(nameBox().value).toBe("Asha");
    await page.unmount();
    page = await render(<VenueSessionProvider mockOn={false} claimsOpen><ClaimFlow place={place} /></VenueSessionProvider>);
    await until(() => nameBox(), "the method step");
    expect(nameBox().value).toBe("Asha");
  });
});

// pxvenue2 round 1, finding 2: a claim is sent in several calls, all for the person who started it.
describe("a claim being sent when the account changes", () => {
  const place = { id: "p1", name: "Saffron Yard", category: "food", subcategory: null, address: null, isClaimed: false, whatsapp: null, lastVerified: null, source: null };
  const person = (id: string, token: string, minutes = 60) => ({ ...session(token, minutes), user: { id, kind: "member", firstName: null } });
  const text = () => document.body.textContent ?? "";
  const me = { id: "00000000-0000-4000-8000-000000000001", kind: "member", firstName: "Asha", handle: null, photoPath: null, cityId: null, language: "en", declared18Plus: false, hasPhone: true, staffRoles: [], createdAt: "2026-12-01T00:00:00Z" };
  const STOPPED = "so the claim was not sent";
  const filed = () => paths().filter((p) => p.startsWith("/venue-claims"));
  const isFinal = VENUE_TERMS.final;
  beforeEach(() => { VENUE_TERMS.final = true; });
  afterEach(() => { VENUE_TERMS.final = isFinal; });

  /** The first person presses "Send my claim"; the answer to the first call (their name) waits for `answer`. */
  async function sending(minutes = 60) {
    let answer!: () => void;
    serve = (s) => {
      if (s.path === "/me/venue-claims") return { status: 200, body: { claims: [] } };
      if (s.path === "/me") return new Promise((r) => { answer = () => r({ status: 200, body: me }); });
      if (s.path === "/venue-claims") return { status: 200, body: { claim: { id: "c1", placeId: "p1", method: "site_link", status: "pending", createdAt: "2026-12-01T00:00:00Z" }, whatsappCode: null } };
      return { status: 200, body: { ok: true } };
    };
    await start(person("u1", "a", minutes) as never);
    await page.unmount();
    page = await render(<VenueSessionProvider mockOn={false} claimsOpen><Probe on={(c) => { ctx = c; }} /><ClaimFlow place={place} /></VenueSessionProvider>);
    await until(() => text().includes("Yes, it's mine"), "the start");
    await click(button("Yes, it's mine"));
    await type(document.querySelector('input[type="url"]')!, "https://saffron.example/about");
    await type(document.querySelector('input[autocomplete="given-name"]')!, "Asha");
    await click(button("Next"));
    await click(document.querySelector('input[type="checkbox"]')!);
    await click(button("Send my claim"));
    await until(() => paths().includes("/me a"), "the first call");
    return async () => { await act(async () => answer()); await settle(); };
  }

  it("goes out whole when nobody else signs in, also with a renewed token", async () => {
    const answer = await sending();
    await act(async () => ctx.signedIn(person("u1", "a2") as never));
    await answer();
    expect(filed()).toEqual(["/venue-claims a2"]);
    expect(text()).not.toContain(STOPPED);
  });

  it("files nothing under the next account, and says so", async () => {
    const answer = await sending();
    await act(async () => ctx.signedIn(person("u2", "b") as never));
    await answer();
    expect(filed()).toEqual([]);
    expect(text()).toContain(STOPPED);
    expect(ctx.state).toMatchObject({ status: "signed-in", me: { id: "u2" } });
    await click(button("Yes, it's mine"));
    expect(text()).not.toContain(STOPPED);
  });

  it("files nothing with no account, and says so", async () => {
    const answer = await sending();
    await act(async () => {
      localStorage.removeItem(SESSION_KEY);
      window.dispatchEvent(new window.StorageEvent("storage", { key: SESSION_KEY }));
    });
    await answer();
    expect(filed()).toEqual([]);
    expect(text()).toContain(STOPPED);
    expect(ctx.state.status).toBe("signed-out");
  });
});

// pxvenue2 round 1, finding 3.
describe("an open page when another tab changes the account", () => {
  const other = { ...session("b"), user: { id: "u2", kind: "member", firstName: "Baraka" } };
  const change = () => act(async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(other));
    window.dispatchEvent(new window.StorageEvent("storage", { key: SESSION_KEY }));
  });
  const listing = { placeId: "p1", name: "Saffron Yard", role: "owner" };

  it("a venue's page starts afresh, with nothing the first person typed", async () => {
    serve = (s) => (s.path === "/me/venue-claims" ? { status: 200, body: { claims: [] } } : { status: 200, body: { listing } });
    await start(session("a"));
    await page.unmount();
    page = await render(<VenueSessionProvider mockOn={false} claimsOpen><VenueArea placeId="p1"><input id="reply" /></VenueArea></VenueSessionProvider>);
    const box = () => document.querySelector<HTMLInputElement>("#reply");
    await until(box, "the page");
    await type(box()!, "Asha's reply");
    await change();
    await until(box, "the page, for the next person");
    expect(box()!.value).toBe("");
  });

  it("Your venues does not keep the first person's list", async () => {
    const mine = { placeId: "p1", name: "Saffron Yard", areaName: null, category: "food", role: "owner" };
    serve = (s) => (s.token === "b" ? new Promise(() => {}) : s.path === "/me/venue-claims" ? { status: 200, body: { claims: [] } } : { status: 200, body: { venues: [mine] } });
    await start(session("a"));
    await page.unmount();
    page = await render(<VenueSessionProvider mockOn claimsOpen><VenueHome /></VenueSessionProvider>);
    await until(() => document.body.textContent?.includes("Saffron Yard"), "the list");
    await change();
    await settle();
    expect(document.body.textContent).toContain("Baraka");
    expect(document.body.textContent).not.toContain("Saffron Yard");
  });
});

// pxvenue2 round 1, findings 4 and 5.
describe("a slow renewal, with the account changed before its answer", () => {
  const other = { ...session("b"), user: { id: "u2", kind: "member", firstName: "Baraka" } };
  type Answer = { status: number; body: unknown };
  /** Signed in with a token about to run out; the renewal waits for `answer`. */
  async function renewing() {
    let go!: (r: Answer) => void;
    serve = (s) => (s.path === `${API}/refresh` ? new Promise<Answer>((r) => { go = r; }) : venues);
    await start(session("a", 0.5));
    await until(() => sent.length === 1, "the renewal");
    return async (r: Answer) => { await act(async () => go(r)); await settle(); };
  }
  const answers: Array<[string, Answer]> = [
    ["a new token", { status: 200, body: session("a2") }],
    ["the API down", { status: 503, body: { error: { code: "unavailable", message: "Down." } } }],
  ];

  it.each(answers)("%s: the new person stays signed in", async (_what, r) => {
    const answer = await renewing();
    await act(async () => ctx.signedIn(other as never));
    await answer(r);
    expect(ctx.state).toMatchObject({ status: "signed-in", me: { id: "u2" } });
    expect(kept()?.accessToken).toBe("b");
  });

  it.each(answers)("%s: a sign-out stays a sign-out", async (_what, r) => {
    const answer = await renewing();
    await act(async () => {
      localStorage.removeItem(SESSION_KEY);
      window.dispatchEvent(new window.StorageEvent("storage", { key: SESSION_KEY }));
    });
    await answer(r);
    expect(ctx.state.status).toBe("signed-out");
    expect(kept()).toBeNull();
  });

  it("a conflict, which waits a moment: a sign-out stays a sign-out", async () => {
    const answer = await renewing();
    await act(async () => {
      localStorage.removeItem(SESSION_KEY);
      window.dispatchEvent(new window.StorageEvent("storage", { key: SESSION_KEY }));
    });
    await answer({ status: 409, body: { error: { code: "conflict", message: "Renewed elsewhere." } } });
    await act(async () => { await new Promise((r) => setTimeout(r, 1300)); });
    expect(ctx.state.status).toBe("signed-out");
  });

  it("a call that waited for it is not sent as the new person", async () => {
    const answer = await renewing();
    const failed = expect(ctx.venue("listMyVenues")).rejects.toMatchObject({ status: 401 });
    await act(async () => ctx.signedIn(other as never));
    await answer({ status: 200, body: session("a2") });
    await failed;
    expect(paths()).toEqual([`${API}/refresh -`]);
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
