// Web Activity, and plans kept in this browser by someone with no account (plan/24 row PF27). Made-up data only.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ApiCallError, type KeptPlan } from "@tonightly/contracts";
import { LINK_PLANS_KEY, LINK_PLANS_MAX, markLinkPlanGone, parseLinkPlans, readLinkPlans, rememberLinkPlan, removeLinkPlan, type LinkStore } from "../../../app/(guest)/_lib/linkPlans";
import { activityAgo, addPage, markAllRead, notServed, webHref, type ActivityItem, type ModNotice } from "../activity/model";
import { cardLine, failedLine } from "../activity/linkState";
import { BROWSER_PLANS_KEY, keepPlan, moveBrowserPlans, readKeptPlans, removeKeptPlan } from "../kept/browserPlans";
import { BROWSER_SAVES_KEY } from "../session/browserKept";

const session = vi.hoisted(() => ({ state: { status: "signed-out" } as { status: string; me?: unknown } }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined, replace: () => undefined }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/activity",
}));
vi.mock("@/src/consumer/session/SessionProvider", () => ({
  useSession: () => ({ state: session.state, api: { call: () => new Promise(() => undefined) }, getToken: async () => null, signedIn: () => undefined, setMe: () => undefined }),
  errorText: () => "Something went wrong.",
  deviceId: () => "device-1",
}));
const { pruneBrowserPlans } = await import("../kept/pruneKept");
const { Activity } = await import("../activity/Activity");
const { NoAccountActivity } = await import("../activity/NoAccountActivity");
const { KeptRows, LinkPlanRows, NoAccountPlans } = await import("../plan/KeptPlans");
const { NewPlan } = await import("../plan/NewPlan");
const { NoAccountMe } = await import("../me/NoAccountMe");
const { moveEverything, moveLine } = await import("../session/SignIn");

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const draw = (node: React.ReactElement) => text(renderToStaticMarkup(node));

function memory(seed: Record<string, string> = {}): LinkStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(seed));
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

const soon = new Date(Date.now() + 5 * 86_400_000);
const kept = (over: Partial<KeptPlan> = {}): KeptPlan => ({
  id: "k-1111",
  title: "Made-up Friday",
  occasion: "dinner",
  mode: "open",
  tillyPicks: false,
  planDate: soon.toISOString().slice(0, 10),
  window: { start: soon.toISOString(), end: new Date(soon.getTime() + 3 * 3_600_000).toISOString() },
  cards: [],
  savedAt: new Date().toISOString(),
  ...over,
});
const old = () => kept({ id: "k-old0", title: "Old one", planDate: "2026-01-02", window: { start: "2026-01-02T16:00:00Z", end: "2026-01-02T19:00:00Z" } });

const item = (over: Partial<ActivityItem> = {}): ActivityItem => ({
  id: "00000000-0000-4000-8000-000000000001",
  type: "vote_opened",
  title: "Voting is open",
  body: "Pick where you're going.",
  url: "tonightly://plan/11111111-1111-4111-8111-111111111111",
  at: new Date(Date.now() - 7_200_000).toISOString(),
  opened: false,
  ...over,
} as ActivityItem);

describe("plan links opened in this browser", () => {
  it("remembers newest first, moves a link up when opened again, and keeps no names", () => {
    const s = memory();
    rememberLinkPlan({ code: "abcdef12", title: "Made-up dinner", date: "2026-12-26" }, s, new Date("2026-12-22T10:00:00Z"));
    rememberLinkPlan({ code: "ghijkl34", title: "Made-up drinks", date: null }, s);
    rememberLinkPlan({ code: "abcdef12", title: "Made-up dinner", date: "2026-12-26" }, s);
    expect(readLinkPlans(s).map((p) => p.code)).toEqual(["abcdef12", "ghijkl34"]);
    expect(Object.keys(readLinkPlans(s)[0]!).sort()).toEqual(["code", "date", "openedAt", "title"]);
  });

  it("marks a dead link, removes one, and empties the key when none is left", () => {
    const s = memory();
    rememberLinkPlan({ code: "abcdef12", title: "A", date: null }, s);
    markLinkPlanGone("abcdef12", s);
    expect(readLinkPlans(s)[0]!.gone).toBe(true);
    removeLinkPlan("abcdef12", s);
    expect(s.data.has(LINK_PLANS_KEY)).toBe(false);
  });

  it("refuses a code that is not one, junk, and more than it keeps", () => {
    const s = memory();
    rememberLinkPlan({ code: "../../me", title: "A", date: null }, s);
    expect(s.data.size).toBe(0);
    expect(parseLinkPlans("not json")).toEqual([]);
    expect(parseLinkPlans('[{"code":"x"}]')).toEqual([]);
    for (let i = 0; i < LINK_PLANS_MAX + 3; i++) rememberLinkPlan({ code: `code${String(i).padStart(4, "0")}`, title: "A", date: null }, s);
    expect(readLinkPlans(s)).toHaveLength(LINK_PLANS_MAX);
  });
});

describe("plans kept in this browser", () => {
  it("keeps up to five, says when full or when storage is off, and removes one", () => {
    const s = memory();
    for (let i = 0; i < 5; i++) expect(keepPlan(s, kept({ id: `k-000${i}` }))).toBe("kept");
    expect(keepPlan(s, kept({ id: "k-0009" }))).toBe("full");
    removeKeptPlan(s, "k-0002");
    expect(readKeptPlans(s).map((p) => p.id)).toEqual(["k-0004", "k-0003", "k-0001", "k-0000"]);
    expect(keepPlan(null, kept())).toBe("failed");
    expect(keepPlan({ ...memory(), setItem: () => { throw new Error("blocked"); } }, kept())).toBe("failed");
  });

  it("moves them into the account and forgets each one that moved", async () => {
    const s = memory();
    keepPlan(s, old());
    keepPlan(s, kept());
    const call = vi.fn(async () => ({ plan: { id: "p1" } }));
    const r = await moveBrowserPlans({ call: call as never }, s);
    expect(call).toHaveBeenCalledTimes(1);
    expect(r.moved.map((m) => m.planId)).toEqual(["p1"]);
    expect(readKeptPlans(s).map((p) => p.id)).toEqual(["k-old0"]);
  });

  it("signing up moves plans and saves, and names them", async () => {
    const s = memory({ [BROWSER_SAVES_KEY]: JSON.stringify([{ target: { kind: "place", placeId: "p1" }, name: "Rooftop A", savedAt: "2026-12-20T10:00:00Z" }]) });
    keepPlan(s, kept());
    const routes: string[] = [];
    const call = vi.fn(async (route: string) => { routes.push(route); return { plan: { id: "p1" } }; });
    expect(await moveEverything({ call: call as never }, s)).toEqual(["Plan: Made-up Friday", "Rooftop A"]);
    expect(routes).toEqual(["createPlan", "createSave"]);
    expect(s.data.has(BROWSER_PLANS_KEY)).toBe(false);
  });

  it("says what will move", () => {
    expect(moveLine(0, 2)).toBe("Your 2 saves in this browser move to your account.");
    expect(moveLine(1, 0)).toBe("Your 1 plan in this browser moves to your account.");
    expect(moveLine(2, 1)).toBe("Your 2 plans and 1 save in this browser move to your account.");
  });

  it("lists them with Remove, and only offers to add one whose time is still ahead", () => {
    const t = draw(<KeptRows plans={[kept(), old()]} header="Still in this browser" onAdd={() => undefined} />);
    expect(t).toContain("Made-up Friday");
    expect(t).toContain("This time has passed");
    const html = renderToStaticMarkup(<KeptRows plans={[kept(), old()]} header="Still in this browser" onAdd={() => undefined} />);
    expect(html).toContain('aria-label="Add Made-up Friday to my account"');
    expect(html).not.toContain('aria-label="Add Old one to my account"');
    expect(html).toContain('aria-label="Remove Old one"');
  });

  it("links back to an opened plan and can remove it", () => {
    const plans = [{ code: "abcdef12", title: "Made-up dinner", date: null, openedAt: "2026-12-22T10:00:00Z" }];
    const html = renderToStaticMarkup(<LinkPlanRows plans={plans} lines={{ abcdef12: "Voting is open" }} />);
    expect(html).toContain('href="/p/abcdef12"');
    expect(html).toContain('aria-label="Remove Made-up dinner"');
    expect(text(html)).toContain("Voting is open");
    expect(text(html)).toContain("This browser only.");
  });

  it("Plans with no account asks for one, offers to start a plan, and never says it can be shared", () => {
    const html = renderToStaticMarkup(<NoAccountPlans />);
    expect(text(html)).toContain("Start one now. You can keep it here without an account.");
    expect(html).toContain('href="/sign-in?mode=create&amp;next=%2Fplans"');
    expect(html).toContain('href="/sign-in?next=%2Fplans"');
  });

  it("the New plan form, kept here, has no crew, approval or voting time", () => {
    const html = renderToStaticMarkup(<NewPlan keep />);
    const t = text(html);
    expect(t).toContain("No account yet: this plan stays in this browser.");
    expect(t).toContain("Keep it in this browser");
    expect(t).not.toContain("Ask me before someone joins");
    expect(t).not.toContain("When voting closes");
    expect(t).not.toContain("Start the plan");
    const signed = draw(<NewPlan />);
    expect(signed).toContain("Ask me before someone joins");
    expect(signed).toContain("Start the plan");
  });

  it("Me without an account lists the kept plans", () => {
    const html = renderToStaticMarkup(<NoAccountMe initial={[]} initialPlans={[kept()]} />);
    expect(text(html)).toContain("Plans · 1");
    expect(text(html)).toContain("Made-up Friday");
    expect(html).toContain('href="/plans"');
  });
});

describe("where an opened plan stands", () => {
  const card = (status: string, cutoff: string | null = null) => ({ status, cutoff, winner: { pitchId: "1", name: "Rooftop A", meta: null, photoUrl: null, why: null } }) as never;
  it("says it in one line", () => {
    expect(cardLine(card("gathering"))).toBe("Picking places");
    expect(cardLine(card("voting"))).toBe("Voting is open");
    expect(cardLine(card("voting", "2026-01-01T10:00:00Z"))).toBe("Vote closed · Waiting for the organiser");
    expect(cardLine(card("locked"))).toBe("It's on · Rooftop A");
    expect(cardLine(card("happened"))).toBe("Done · Rooftop A");
    expect(cardLine(card("cancelled"))).toBe("This plan was called off");
    expect(cardLine(card("expired"))).toBe("This link is not working any more");
  });
  it("only gives up on a link that is gone", () => {
    expect(failedLine("link_gone")).toEqual({ line: "This link is not working any more", gone: true });
    expect(failedLine("guest_token_invalid").gone).toBe(false);
    expect(failedLine("network")).toEqual({ line: "Couldn't check just now", gone: false });
  });
});

describe("web Activity has the phone's content and states", () => {
  const feed = (items: ActivityItem[], nextBefore: string | null = null) => ({ items, nextBefore });

  it("loading, opens soon, failed with Try again, and nothing at all", () => {
    expect(renderToStaticMarkup(<Activity />)).toContain("Loading");
    expect(draw(<Activity initial={{ status: "not-served" }} />)).toContain("Activity opens soon. Plan updates still reach you as notifications.");
    const failed = draw(<Activity initial={{ status: "failed", error: "Something went wrong." }} />);
    expect(failed).toContain("Something went wrong.");
    expect(failed).toContain("Try again");
    const empty = draw(<Activity initial={{ status: "ready", feed: feed([]) }} />);
    expect(empty).toContain("Nothing needs you");
    expect(empty).toContain("Invites, votes and plan updates show up here.");
    expect(empty).toContain("Start a plan");
  });

  it("lists Needs you, then Earlier, with Mark all read and Show more", () => {
    const html = renderToStaticMarkup(
      <Activity initial={{ status: "ready", feed: feed([item(), item({ id: "00000000-0000-4000-8000-000000000002", type: "take_like", title: "Liked your Take", url: "", opened: true })], "2026-12-01T00:00:00Z") }} />,
    );
    const t = text(html);
    expect(t.indexOf("Needs you")).toBeGreaterThan(-1);
    expect(t.indexOf("Earlier")).toBeGreaterThan(t.indexOf("Needs you"));
    expect(t).toContain("Mark all read");
    expect(t).toContain("Show more");
    expect(t).toContain("Pick where you're going. · 2h ago");
    expect(html).toContain('href="/plans/11111111-1111-4111-8111-111111111111"');
    expect(html).toContain('aria-label="New. Voting is open. Pick where you\'re going."'.replace("'", "&#x27;"));
    expect(html).toContain('aria-label="Liked your Take.');
  });

  it("shows what our team removed, with one Appeal", () => {
    const notice = { id: "n1", action: "remove_content", message: "We removed a made-up Take.", createdAt: new Date().toISOString(), appeal: { canAppeal: true, status: "none" } } as unknown as ModNotice;
    const t = draw(<Activity initial={{ status: "ready", feed: feed([]), notices: [notice] }} />);
    expect(t).toContain("We removed a made-up Take.");
    expect(t).toContain("Appeal");
  });

  it("with no account, says what the phone says", () => {
    const t = draw(<NoAccountActivity />);
    expect(t).toContain("Nothing here yet.");
    expect(t).toContain("Sign in to see votes, plan updates and replies to your Takes.");
    expect(t).toContain("Sign in");
  });

  it("opens only pages the web has", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    expect(webHref(`tonightly://plan/${id}`)).toBe(`/plans/${id}`);
    // The Square up that knows the shared split: your own part and who to pay (M1, pwalk4).
    expect(webHref(`tonightly://plan/${id}/square-up`)).toBe(`/night/${id}/square-up`);
    expect(webHref(`tonightly://plan/${id}/booking`)).toBe(`/plans/${id}/booking`);
    expect(webHref(`plansy://take/${id}/comments`)).toBe(`/takes/${id}`);
    expect(webHref(`tonightly://plan/${id}/here`)).toBe(`/night/${id}`);
    expect(webHref(`tonightly://plan/${id}/walk-in`)).toBe(`/plans/${id}`);
    expect(webHref(`tonightly://plan/${id}/help-book`)).toBe(`/plans/${id}`);
    expect(webHref(`tonightly://crew/${id}/new-plan`)).toBe("/plans/new");
    expect(webHref("tonightly://plan/abc")).toBeNull();
    expect(webHref("/explore")).toBe("/explore");
    expect(webHref("https://example.com/x")).toBeNull();
    expect(webHref("//example.com/x")).toBeNull();
    expect(webHref("tonightly://party/abc")).toBeNull();
  });

  it("says how long ago as the phone does, adds pages without repeats, and marks all read", async () => {
    const now = Date.parse("2026-12-22T12:00:00Z");
    expect(activityAgo("2026-12-22T11:59:40Z", now)).toBe("Just now");
    expect(activityAgo("2026-12-22T09:00:00Z", now)).toBe("3h ago");
    const one = item();
    expect(addPage(feed([one]), feed([one, item({ id: "00000000-0000-4000-8000-000000000003" })])).items).toHaveLength(2);
    const call = vi.fn(async (_r: string, o: { params: { notificationId: string } }) => { if (o.params.notificationId.endsWith("3")) throw new Error("no"); return {}; });
    const r = await markAllRead({ call: call as never }, [one, item({ id: "00000000-0000-4000-8000-000000000003" }), item({ id: "00000000-0000-4000-8000-000000000004", opened: true })]);
    expect([...r.done]).toEqual([one.id]);
    expect(r.failed).toBeTruthy();
    expect(call).toHaveBeenCalledTimes(2);
    expect(notServed(new ApiCallError(404, "not_found", "No such endpoint."))).toBe(true);
    expect(notServed(new ApiCallError(404, "not_found", "No such plan."))).toBe(false);
    expect(notServed(new ApiCallError(500, "unavailable" as never, "x"))).toBe(false);
  });
});

describe("a kept plan and a listing that was removed (pxdrill)", () => {
  const PLACE = "00000000-0000-4000-8000-0000000000a1";
  const EVENT = "00000000-0000-4000-8000-0000000000a2";
  const THING = "00000000-0000-4000-8000-0000000000a3";
  const api = (gone: string[], status = 404, code = "not_found") => ({
    call: async (_: string, o: { params: Record<string, string> }) => {
      if (Object.values(o.params).some((id) => gone.includes(id))) throw Object.assign(new Error("no"), { status, code });
      return {};
    },
  }) as unknown as Parameters<typeof pruneBrowserPlans>[0];
  const seeded = () => {
    const s = memory();
    keepPlan(s, kept({ id: "k-open", title: undefined, targetName: "Made-up Open Bar", cards: [{ placeId: PLACE }] }));
    keepPlan(s, kept({ id: "k-gone", title: undefined, targetName: "Made-up Gone Night", cards: [{ eventId: EVENT }], sentAt: "2026-12-22T10:00:00.000Z" }));
    keepPlan(s, kept({ id: "k-mine", title: "Our Friday", targetName: "Made-up Gone Walk", cards: [{ activityId: THING }] }));
    return s;
  };

  it("its name leaves the browser; the plan, the person's own words and the open ones stay", async () => {
    const s = seeded();
    await pruneBrowserPlans(api([EVENT, THING]), s);
    expect(s.data.get(BROWSER_PLANS_KEY)).not.toMatch(/Gone/);
    expect(readKeptPlans(s).map((p) => [p.id, p.title, p.targetName, p.cards.length, !!p.sentAt])).toEqual([
      ["k-mine", "Our Friday", undefined, 0, false], ["k-gone", undefined, undefined, 0, true], ["k-open", undefined, "Made-up Open Bar", 1, false],
    ]);
  });
  it("offline, or a 404 that is not our own answer, changes nothing", async () => {
    const s = seeded();
    const before = s.data.get(BROWSER_PLANS_KEY);
    await pruneBrowserPlans(api([EVENT, THING], 503), s);
    await pruneBrowserPlans(api([EVENT, THING], 404, "unknown"), s);
    await pruneBrowserPlans(api([EVENT]), null);
    expect(s.data.get(BROWSER_PLANS_KEY)).toBe(before);
  });
  it("a plan removed while we ask stays removed", async () => {
    const s = seeded();
    const slow = { call: async () => { removeKeptPlan(s, "k-gone"); throw Object.assign(new Error("no"), { status: 404, code: "not_found" }); } } as unknown as Parameters<typeof pruneBrowserPlans>[0];
    await pruneBrowserPlans(slow, s);
    expect(readKeptPlans(s).map((p) => p.id)).toEqual(["k-mine", "k-open"]);
  });
});
