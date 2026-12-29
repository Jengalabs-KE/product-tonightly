// The v3 account screens on the web: Create account (terms box) and Sign in, the account ask on
// pages that need one, and Me without an account (what is kept in this browser).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ params: new URLSearchParams(), path: "/plans/new" }));
const session = vi.hoisted(() => ({ state: { status: "signed-out" } as { status: string; me?: unknown } }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined, replace: () => undefined }),
  useSearchParams: () => nav.params,
  usePathname: () => nav.path,
}));
vi.mock("@/src/consumer/session/SessionProvider", () => ({
  useSession: () => ({ state: session.state, api: { call: () => new Promise(() => undefined) }, signedIn: () => undefined, setMe: () => undefined }),
  errorText: () => "error",
  deviceId: () => "device-1",
}));
const { SignIn } = await import("@/src/consumer/session/SignIn");
const { RequireSignIn } = await import("@/src/consumer/session/RequireSignIn");
const { NoAccountMe } = await import("@/src/consumer/me/NoAccountMe");

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/\s+/g, " ");

describe("Create account and Sign in", () => {
  it("Create account asks for the number with an unticked terms box, and offers Sign in", () => {
    nav.params = new URLSearchParams("mode=create&next=/plans/new");
    const html = renderToStaticMarkup(<SignIn />);
    const t = text(html);
    expect(t).toContain("Create your account");
    expect(t).toContain("I agree to the terms of use .");
    expect(t).not.toContain("18 or older");
    expect(html).toMatch(/type="checkbox"(?![^>]*checked)/);
    expect(html).toContain('href="/sign-in?next=%2Fplans%2Fnew"');
    expect(t).toContain("Look around first, no account");
    expect(t).toContain("privacy at a glance");
  });

  it("Sign in says welcome back, has no terms box, and links to Create account", () => {
    nav.params = new URLSearchParams("next=/me");
    const html = renderToStaticMarkup(<SignIn />);
    const t = text(html);
    expect(t).toContain("Welcome back");
    expect(html).not.toContain('data-testid="terms"');
    expect(html).toContain('href="/sign-in?mode=create&amp;next=%2Fme"');
  });
});

describe("account ask on pages that need an account", () => {
  it("offers Create account and Sign in, both back to this page", () => {
    session.state = { status: "signed-out" };
    nav.path = "/plans/new";
    nav.params = new URLSearchParams();
    const html = renderToStaticMarkup(<RequireSignIn title="Start a plan with friends?"><p>secret</p></RequireSignIn>);
    expect(text(html)).toContain("Start a plan with friends?");
    expect(html).toContain('href="/sign-in?mode=create&amp;next=%2Fplans%2Fnew"');
    expect(html).toContain('href="/sign-in?next=%2Fplans%2Fnew"');
    expect(html).not.toContain("secret");
  });

  it("a page can show its own no-account view instead; signed in, the page itself", () => {
    session.state = { status: "signed-out" };
    expect(renderToStaticMarkup(<RequireSignIn signedOut={<p>kept here</p>}><p>page</p></RequireSignIn>)).toContain("kept here");
    session.state = { status: "signed-in", me: { id: "u1", kind: "member", firstName: "A" } };
    // With a record of the terms noted here: without one the API is asked before the page is drawn (terms-check.test.tsx).
    vi.stubGlobal("localStorage", { getItem: () => JSON.stringify({ note: "has" }) });
    expect(renderToStaticMarkup(<RequireSignIn><p>page</p></RequireSignIn>)).toContain("page");
    vi.unstubAllGlobals();
  });
});

describe("Me without an account", () => {
  it("says saves are in this browser only and lists them", () => {
    const html = renderToStaticMarkup(
      <NoAccountMe initial={[
        { target: { kind: "place", placeId: "p1" }, name: "Rooftop A", savedAt: "2026-12-13T18:00:00Z" },
        { target: { kind: "event", eventId: "e1" }, name: "Gig B", savedAt: "2026-12-13T18:00:00Z" },
        { target: { kind: "activity", activityId: "a1" }, name: "Pottery C", savedAt: "2026-12-13T18:00:00Z" },
      ]} />,
    );
    const t = text(html);
    expect(t).toContain("In this browser only.");
    expect(t).toContain("Want to go · 3");
    expect(html).toContain('href="/places/p1"');
    expect(html).toContain('href="/events/e1"');
    expect(html).toContain('href="/activities/a1"');
    expect(html).toContain('href="/sign-in?mode=create&amp;next=%2Fme"');
  });

  it("with nothing saved, says how to save", () => {
    expect(text(renderToStaticMarkup(<NoAccountMe initial={[]} />))).toContain("Tap Save on a place or event");
  });
});
