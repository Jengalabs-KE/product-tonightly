// pt5: the testers' feedback button on the web. Made-up person; nothing is sent.
import { FEEDBACK_PICTURE_SCREENS, FEEDBACK_SCREENS, type FeedbackScreen } from "@tonightly/contracts";
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ state: { status: "signed-in", me: { kind: "member" } } as unknown }));
vi.mock("../session/SessionProvider", () => ({
  errorText: (e: unknown) => (e as Error).message,
  useSession: () => ({ state: session.state, api: { call: vi.fn() } }),
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/plans", useRouter: () => ({ push: vi.fn() }) }));

const { FeedbackGate } = await import("./FeedbackGate");
const { FeedbackForm } = await import("./FeedbackButton");
const { feedbackScreen } = await import("./screen");

const whole = async () => {
  const stream = await renderToReadableStream(<FeedbackGate />);
  await stream.allReady;
  return new Response(stream).text();
};
const form = (screen: Parameters<typeof FeedbackForm>[0]["screen"]) =>
  renderToStaticMarkup(<FeedbackForm screen={screen} onClose={() => undefined} />).replace(/&#x27;/g, "'");

describe("who sees the button", () => {
  it("nobody who is not a tester: signed out, loading, a member or a web guest", async () => {
    for (const state of [
      { status: "signed-out", me: null }, { status: "loading", me: null },
      { status: "signed-in", me: { kind: "member" } }, { status: "signed-in", me: { kind: "guest" } }, { status: "signed-in", me: { kind: "member", tester: false } },
    ]) {
      session.state = state;
      expect(await whole(), JSON.stringify(state)).not.toContain("Feedback");
    }
  });

  it("a tester does", async () => {
    session.state = { status: "signed-in", me: { kind: "member", tester: true } };
    expect(await whole()).toContain("Feedback");
  });
});

describe("the form", () => {
  it("asks one question, offers a mood, and shows what it adds before sending", () => {
    const html = form("plan/vote");
    expect(html).toContain("What happened?");
    expect(html).toContain("Mood (optional)");
    expect(html).toContain("We add the screen (Voting) and the app version (web 0.0.0).");
    expect(html).toContain("Only the Plansy team reads it. We keep it for up to 3 years. If you delete your account, it goes too.");
    expect(html).not.toContain("<img");
    expect(html).toMatch(/<button[^>]*disabled[^>]*>(<[^>]+>)*Send feedback/);
  });

  it("offers a picture on the public listing screens only", () => {
    const offered = (Object.keys(FEEDBACK_SCREENS) as FeedbackScreen[]).filter((s) => form(s).includes("Add a picture of the screen"));
    expect(offered.sort()).toEqual(["events", "thing", "trending"]);
  });
});

describe("the screen's name", () => {
  const APP = join(__dirname, "../../../app/(consumer)");
  const pages = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? pages(join(dir, e.name)) : e.name === "page.tsx" ? [dir] : []));
  const address = (dir: string) => `/${relative(APP, dir).split(sep).join("/")}`.replace(/\/\[\[\.\.\..*?\]\]/g, "").replace(/\[[^\]]+\]/g, "abc123");

  it("is known for every consumer page, and never holds an id or a code", () => {
    const found = pages(APP).map((d) => [address(d), feedbackScreen(address(d))] as const);
    expect(found.length).toBeGreaterThan(30);
    // Pages with no name of their own.
    const other = found.filter(([, s]) => s === "other").map(([a]) => a).sort();
    expect(other).toEqual(["/child-safety", "/community-rules", "/delete-account", "/get-the-app", "/sources", "/takedown-policy", "/terms", "/u1/places/abc123/photos", "/u1/places/abc123/sources", "/view-as"].filter((a) => other.includes(a)));
    for (const [, s] of found) expect(Object.keys(FEEDBACK_SCREENS)).toContain(s);
  });

  it("lets a picture be added on these pages and no other", () => {
    const may = pages(APP).map(address).filter((a) => FEEDBACK_PICTURE_SCREENS.includes(feedbackScreen(a)));
    expect(may.sort()).toEqual(["/activities/abc123", "/events", "/trending", "/trending/abc123", "/u1/events"]);
  });

  it("names the main screens", () => {
    expect(["/", "/explore", "/plans", "/activity", "/me", "/plans/abc", "/plans/abc/square-up", "/night/abc", "/seen/invite/tok"].map(feedbackScreen))
      .toEqual(["today", "explore", "plans", "activity", "profile", "plan", "plan/bill_split", "plan/night", "people"]);
  });
});
