// The venue page's session: what is kept, when the token is renewed, and what a refused token does.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useVenueSession, VenueSessionProvider, SESSION_KEY } from "../_lib/session";
import { mount, settle, until } from "./dom";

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
function Probe() {
  ctx = useVenueSession();
  return null;
}
let page: Awaited<ReturnType<typeof mount>>;
async function start(stored: ReturnType<typeof session> | null) {
  page = await mount(null);
  await page.unmount();
  if (stored) localStorage.setItem(SESSION_KEY, JSON.stringify(stored));
  const { render } = await import("./dom");
  page = await render(<VenueSessionProvider mockOn><Probe /></VenueSessionProvider>);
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

describe("a refused token", () => {
  it("is compared with the one that was sent: a renewal that happened meanwhile is used, not renewed again", async () => {
    await start(session("a"));
    let answer!: (r: typeof refused) => void;
    serve = (s) => (s.token === "a" ? new Promise((r) => { answer = r; }) : venues);
    const call = ctx.venue("listMyVenues");
    await until(() => sent.length === 1, "the first call");
    ctx.signedIn(session("b") as never); // another call, or tab, renewed while this one was on its way
    answer(refused);
    await expect(call).resolves.toEqual({ venues: [] });
    expect(paths()).toEqual(["/me/venues a", "/me/venues b"]);
  });
});
