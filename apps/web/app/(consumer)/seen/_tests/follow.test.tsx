// @vitest-environment jsdom
// A follow can be undone wherever it shows, for people from a plan and people followed by a link; and no page promises
// friends' nights out. The API is a stub; all data is made up.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ call: vi.fn() }));
const accountId = vi.hoisted(() => () => "u-me");
const me = vi.hoisted(() => ({ state: { status: "signed-in", me: { id: "u-me", kind: "member", firstName: "Kip" } } as unknown }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => ({ state: me.state, api, accountId }), deviceId: () => "web-test", errorText: () => "That didn't work." }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }), usePathname: () => "/seen", useSearchParams: () => new URLSearchParams() }));

const { FindFriendsPage, InvitePage, SeenFeedPage } = await import("../_components/SeenPages");
const { _resetTermsChecks } = await import("@/src/consumer/session/termsCheck");
const { default: SeenRoute } = await import("../page");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TOKEN = `${"a".repeat(27)}.${"b".repeat(22)}`;
const mate = { userId: "u-mate", handle: null, firstName: "Testmate", photoPath: null, sharedCrews: 0, sharedPlans: 1, following: true };
const byLink = { id: "u-link", handle: null, firstName: "Testlink", photoPath: null, cityId: null, kind: "member", bio: null, favouriteCuisine: null, persona: null };
const answers: Record<string, () => unknown> = {};
let root: Root | null = null;
const settle = () => act(async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); });
async function open(page: ReactElement) {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root!.render(page));
  await settle();
}
const button = (within: string, label: string) => [...document.querySelectorAll(`${within} button`)].find((b) => b.textContent === label) as HTMLButtonElement | undefined;
const press = async (b: HTMLButtonElement | undefined) => { expect(b).toBeTruthy(); await act(async () => b!.click()); await settle(); };
const words = () => document.body.textContent ?? "";

let feed: unknown;
beforeEach(() => {
  Object.assign(answers, { plannedWith: () => ({ people: [mate] }), listFollowing: () => ({ users: [{ ...byLink, id: "u-mate", firstName: "Testmate" }, byLink] }), follow: () => ({ following: true }), unfollow: () => ({ following: false }), getMe: () => ({}) });
  api.call.mockReset();
  api.call.mockImplementation(async (name: string) => answers[name]!());
  feed = { items: [], coldStart: false, nextPage: null };
  localStorage.setItem("tn.session.v1", JSON.stringify({ accessToken: "t", expiresAt: "2099-01-01T00:00:00Z" }));
  vi.stubGlobal("fetch", async (url: string) =>
    new Response(JSON.stringify(String(url).includes("/seen/invites/") ? { inviter: { id: "u-link", handle: null, firstName: "Testlink", photoPath: null }, expiresAt: "2099-01-01T00:00:00Z", following: true, mine: false } : feed), { status: 200 }));
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("a follow can be undone", () => {
  it("on a person you plan with, and the button turns back into Follow", async () => {
    await open(<FindFriendsPage />);
    const row = '[data-testid="friend-u-mate"]';
    await press(button(row, "Unfollow"));
    expect(api.call).toHaveBeenCalledWith("unfollow", { params: { userId: "u-mate" } });
    expect(button(row, "Unfollow")).toBeUndefined();
    await press(button(row, "Follow"));
    expect(api.call).toHaveBeenCalledWith("follow", { params: { userId: "u-mate" } });
    expect(button(row, "Unfollow")).toBeTruthy();
  });

  it("on a person followed by a link, who is on no plan with you; each person shows once", async () => {
    await open(<FindFriendsPage />);
    expect(document.querySelectorAll('[data-testid="friend-u-mate"]')).toHaveLength(1);
    await press(button('[data-testid="friend-u-link"]', "Unfollow"));
    expect(api.call).toHaveBeenCalledWith("unfollow", { params: { userId: "u-link" } });
    expect(button('[data-testid="friend-u-link"]', "Follow")).toBeTruthy();
  });

  it("stays followed, and says so, when it fails", async () => {
    answers.unfollow = () => { throw new Error("offline"); };
    await open(<FindFriendsPage />);
    await press(button('[data-testid="friend-u-mate"]', "Unfollow"));
    expect(words()).toContain("That didn't work.");
    expect(button('[data-testid="friend-u-mate"]', "Unfollow")).toBeTruthy();
  });

  it("a list of follows that can't be read says so, and the other list still works", async () => {
    answers.listFollowing = () => { throw new Error("offline"); };
    await open(<FindFriendsPage />);
    expect(button('[data-testid="friend-u-mate"]', "Unfollow")).toBeTruthy();
    expect(button("[data-testid=following-list]", "Try again")).toBeTruthy();
  });

  it("on the invite page, straight after following", async () => {
    await open(<InvitePage token={TOKEN} />);
    await press(button("body", "Unfollow"));
    expect(api.call).toHaveBeenCalledWith("unfollow", { params: { userId: "u-link" } });
    expect(button("body", "Follow Testlink")).toBeTruthy();
  });
});

describe("somebody who left the terms step", () => {
  afterEach(() => localStorage.removeItem("tonightly.terms.u-me"));
  const notFollowing = () => vi.stubGlobal("fetch", async () =>
    new Response(JSON.stringify({ inviter: { id: "u-link", handle: null, firstName: "Testlink", photoPath: null }, expiresAt: "2099-01-01T00:00:00Z", following: false, mine: false }), { status: 200 }));

  it("is not offered Follow on an invite page until they have answered", async () => {
    notFollowing();
    localStorage.setItem("tonightly.terms.u-me", JSON.stringify({ note: "ask" }));
    await open(<InvitePage token={TOKEN} />);
    expect(button("body", "Follow Testlink")).toBeUndefined();
    expect(document.querySelector('a[href^="/sign-in?next="]')).toBeTruthy();
  });

  it.each([["with the terms still open", "Kip"], ["with no name either", null]])("is not sent round in a circle while their account waits to be deleted, %s", async (_what, firstName) => {
    notFollowing();
    localStorage.setItem("tonightly.terms.u-me", JSON.stringify({ note: "ask" }));
    const before = me.state;
    me.state = { status: "signed-in", me: { id: "u-me", kind: "member", firstName, deleteAt: "2030-01-05T09:00:00.000Z" } };
    await open(<InvitePage token={TOKEN} />);
    me.state = before;
    // The sign-in page asks such an account nothing, and sends it straight back here.
    expect(document.querySelector('a[href^="/sign-in?next="]')).toBeNull();
  });

  it.each([[false, false], [true, true]])("the API is asked before Follow is offered to somebody with nothing noted here (a record: %s)", async (agreed, offered) => {
    notFollowing();
    _resetTermsChecks();
    let answer!: () => void;
    answers.getMyTerms = () => new Promise((done) => (answer = () => done({ agreed, version: null })));
    await open(<InvitePage token={TOKEN} />);
    expect(button("body", "Follow Testlink")).toBeUndefined();
    expect(document.querySelector('a[href^="/sign-in?next="]')).toBeNull();
    await act(async () => answer());
    await settle();
    delete answers.getMyTerms;
    expect(!!button("body", "Follow Testlink")).toBe(offered);
    expect(!!document.querySelector('a[href^="/sign-in?next="]')).toBe(!offered);
  });

  it("is offered it once nothing is left to answer", async () => {
    notFollowing();
    await open(<InvitePage token={TOKEN} />);
    expect(button("body", "Follow Testlink")).toBeTruthy();
  });
});

describe("no promise of friends' nights out", () => {
  const promise = /night[s]? out|places they go|where (your people|friends)/i;
  it("Seen, empty or signed out, and the invite before and after Follow", async () => {
    await open(<SeenFeedPage />);
    expect(words()).toContain("Nothing new from your people yet.");
    expect(words()).not.toMatch(promise);
    await act(async () => root?.unmount());
    await open(<InvitePage token={TOKEN} />);
    expect(words()).toContain("You follow Testlink. Their Takes show in Seen.");
    expect(words()).not.toMatch(promise);
    await press(button("body", "Unfollow"));
    expect(words()).toContain("Follow Testlink to see their Takes in Seen.");
    expect(words()).not.toMatch(promise);
    me.state = { status: "signed-out", me: null };
    expect(renderToStaticMarkup(<SeenRoute />)).not.toMatch(promise);
    me.state = { status: "signed-in", me: { id: "u-me", kind: "member", firstName: "Kip" } };
  });
});
