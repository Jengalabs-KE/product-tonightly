// @vitest-environment jsdom
// The web Takes feed as it runs: what stays on screen, what a tap says and where focus goes. The API is a stub; all data
// is made up.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({ token: "tok-made-up", search: "", me: "u1" }));
const api = { call: async (): Promise<never> => { throw new Error("unavailable"); } };
const getToken = async () => s.token;
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => ({ state: { status: "signed-in", me: { id: s.me, kind: "member", firstName: "Kip" } }, api, getToken }), deviceId: () => "web-test", errorText: () => "error" }));
const router = { push: vi.fn(), replace: vi.fn(), back: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, useSearchParams: () => new URLSearchParams(s.search), usePathname: () => "/takes" }));

const { TakesFeed } = await import("../_components/TakesFeed");
const { Composer } = await import("../_components/Composer");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const id = (n: number) => `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, "0")}`;
const take = (n: number, o: object = {}) => ({
  id: id(n), target: { kind: "place", placeId: "8aae4e99-d26a-5382-8c56-7474b0ac7af4" }, author: { id: "a1", handle: null, firstName: "Testfriend", photoPath: null }, formerUser: false,
  mine: false, overall: 4, criteria: {}, text: `Words ${n}.`, tags: [], customTags: [], photos: [], verification: { level: "v0", badge: null }, status: "live",
  reactions: { counts: {}, mine: [] }, reply: null, createdAt: "2026-12-14T18:00:00Z", editedAt: null, ...o,
});

/** Calls waiting to be let go, by "METHOD path". */
let gates = new Map<string, Promise<void>>();
let calls: string[] = [];
let failing = new Set<string>();
function hold(what: string) {
  let go = () => {};
  gates.set(what, new Promise<void>((r) => (go = r)));
  return async () => {
    gates.delete(what);
    go();
    await settle();
  };
}
async function answer(url: string, method: string): Promise<Response> {
  const u = new URL(url, "http://api.test");
  const path = u.pathname.replace(/^.*?(?=\/(me|takes|places)\b)/, "");
  const key = `${method} ${path}${u.searchParams.get("page") === "1" ? "?page=1" : ""}`;
  calls.push(key);
  await gates.get(key);
  if (failing.has(key)) return json(500, { error: { code: "internal", message: "Something went wrong." } });
  if (path === "/me/seen") {
    const n = u.searchParams.get("page") === "1" ? 2 : 1;
    return json(200, { items: [{ kind: "take", id: id(n), take: take(n), name: "Saffron Yard" }], nextPage: n === 1 ? 1 : null });
  }
  if (path.endsWith("/tags")) return json(200, { groups: [] });
  if (path.endsWith("/criteria") || path.endsWith("/dishes")) return json(503, {});
  if (path === "/takes" && method === "POST") return json(201, { take: take(9, { mine: true }) });
  if (path.includes("/reactions/")) return json(200, { counts: { yummy: 3 }, mine: ["yummy"] });
  if (path === "/me/takes") return json(200, { takes: [take(7, { mine: true }), take(8, { mine: true })] });
  if (path.startsWith("/places/")) return json(200, { place: { name: "Saffron Yard" } });
  return json(200, { ok: true });
}

let root: Root | null = null;
const settle = () => act(async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); });
const card = (n: number) => document.querySelector<HTMLElement>(`[data-testid="takes-card-${id(n)}"]`);
const button = (within: ParentNode, name: RegExp) => [...within.querySelectorAll("button")].find((b) => name.test(b.getAttribute("aria-label") ?? b.textContent ?? ""))!;
const click = async (el: HTMLElement) => {
  await act(async () => { el.focus(); el.click(); });
  await settle();
};
async function open(page = <TakesFeed />) {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root!.render(page));
  await settle();
}
const again = async (page = <TakesFeed />) => {
  await act(async () => root!.render(page));
  await settle();
};
/** A browser takes the focus from a button that is switched off; the test page does not, so it is done by hand. */
const dropFocus = () => act(async () => (document.activeElement as HTMLElement).blur());
const escape = async () => {
  await act(async () => { (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
  await settle();
};
let signIn = 0;

beforeEach(() => {
  gates = new Map();
  calls = [];
  failing = new Set();
  // A new sign-in each time, so nothing kept from the test before comes back.
  localStorage.setItem("tn.session.v1", JSON.stringify({ accessToken: s.token, expiresAt: "2099-01-01T00:00:00Z", user: { id: `u${++signIn}` } }));
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => answer(String(url), init?.method ?? "GET"));
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("older friends' Takes", () => {
  it("keep a reaction given while they load", async () => {
    await open();
    const letPage = hold("GET /me/seen?page=1");
    await click(button(document, /^More Takes$/));
    await click(button(card(1)!, /Yummy/));
    expect(button(card(1)!, /Yummy/).getAttribute("aria-label")).toBe("Yummy, 3");
    await letPage();
    expect(card(2)).toBeTruthy();
    expect(button(card(1)!, /Yummy/).getAttribute("aria-label")).toBe("Yummy, 3");
    expect(button(card(1)!, /Yummy/).getAttribute("aria-pressed")).toBe("true");
  });
});

describe("a second reaction while the first is still sending", () => {
  it("says on that Take that it did not count, and the next tap does", async () => {
    await open();
    const put = `PUT /takes/${id(1)}/reactions/yummy`;
    const letFirst = hold(put);
    await click(button(card(1)!, /Yummy/));
    expect(card(1)!.textContent).not.toContain("still sending");
    await click(button(card(1)!, /Helpful/));
    expect(card(1)!.textContent).toContain("That tap didn't count: your last reaction was still sending.");
    expect(card(1)!.querySelector('[role="status"]')?.textContent).toContain("didn't count");
    expect(calls.filter((c) => c.includes("/reactions/helpful"))).toEqual([]);
    await letFirst();
    await click(button(card(1)!, /Helpful/));
    expect(card(1)!.textContent).not.toContain("still sending");
    expect(calls.filter((c) => c.includes("/reactions/helpful"))).toHaveLength(1);
  });
});

describe("focus after Undo", () => {
  it("lands on the form that came back, not on the page", async () => {
    s.search = "placeId=8aae4e99-d26a-5382-8c56-7474b0ac7af4";
    await open(<Composer />);
    await click(document.querySelector<HTMLElement>('[data-testid="star-4"]')!);
    await click(button(document, /Post Take/));
    expect(document.activeElement).toBe(document.querySelector('[data-testid="take-undo"]'));
    await click(document.querySelector<HTMLElement>('[data-testid="take-undo"]')!);
    expect(document.querySelector('[data-testid="take-posted"]')).toBeNull();
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement?.textContent).toContain("How was Saffron Yard?");
    s.search = "";
  });
});

const goAndDelete = async (n: number) => {
  await click(button(card(n)!, /^More for/));
  await click(button(card(n)!, /^Delete$/));
  await click(button(card(n)!, /^Delete Take$/));
};

describe("focus after deleting from your Take's menu", () => {
  it("moves to the next Take's menu button, and to the Yours tab when none is left", async () => {
    await open();
    await click(button(document, /^Yours$/));
    await goAndDelete(7);
    expect(card(7)).toBeNull();
    expect(document.activeElement).toBe(button(card(8)!, /^More for/));
    await goAndDelete(8);
    expect(card(8)).toBeNull();
    expect(document.activeElement?.getAttribute("role")).toBe("tab");
    expect(document.activeElement?.textContent).toBe("Yours");
  });
});

describe("focus after a failed Undo", () => {
  it("goes back to Undo", async () => {
    s.search = "placeId=8aae4e99-d26a-5382-8c56-7474b0ac7af4";
    await open(<Composer />);
    await click(document.querySelector<HTMLElement>('[data-testid="star-4"]')!);
    await click(button(document, /Post Take/));
    const del = `DELETE /takes/${id(9)}`;
    failing.add(del);
    const letGo = hold(del);
    await click(document.querySelector<HTMLElement>('[data-testid="take-undo"]')!);
    await dropFocus();
    await letGo();
    expect(document.body.textContent).toContain("We couldn't undo it");
    expect(document.activeElement).toBe(document.querySelector('[data-testid="take-undo"]'));
    s.search = "";
  });
});

describe("the delete question on your Take's menu", () => {
  it("takes the focus, and its button gets it back after a failure", async () => {
    await open();
    await click(button(document, /^Yours$/));
    await click(button(card(7)!, /^More for/));
    await click(button(card(7)!, /^Delete$/));
    expect(document.activeElement?.textContent).toContain("Delete this Take?");
    const del = `DELETE /takes/${id(7)}`;
    failing.add(del);
    const letGo = hold(del);
    await click(button(card(7)!, /^Delete Take$/));
    await dropFocus();
    await letGo();
    expect(card(7)!.textContent).toContain("We couldn't delete it.");
    expect(document.activeElement).toBe(button(card(7)!, /^Delete Take$/));
  });

  it("drops the old error when the menu is opened again", async () => {
    await open();
    await click(button(document, /^Yours$/));
    failing.add(`DELETE /takes/${id(7)}`);
    await goAndDelete(7);
    expect(card(7)!.textContent).toContain("We couldn't delete it.");
    await click(button(card(7)!, /^More for/));
    await click(button(card(7)!, /^More for/));
    await click(button(card(7)!, /^Delete$/));
    expect(card(7)!.textContent).toContain("Delete this Take?");
    expect(card(7)!.textContent).not.toContain("We couldn't delete it.");
  });
});

describe("a browser tab that goes straight to another account", () => {
  it("starts the list again", async () => {
    await open();
    expect(card(1)).toBeTruthy();
    const letPage = hold("GET /me/seen");
    localStorage.setItem("tn.session.v1", JSON.stringify({ accessToken: s.token, expiresAt: "2099-01-01T00:00:00Z", user: { id: "u2-other" } }));
    s.me = "u2-other";
    await again();
    expect(card(1)).toBeNull();
    await letPage();
    expect(card(1)).toBeTruthy();
    s.me = "u1";
  });
});

describe("Escape on your Take's menu", () => {
  it("with two menus open closes only the one in use", async () => {
    await open();
    await click(button(document, /^Yours$/));
    await click(button(card(8)!, /^More for/));
    await click(button(card(7)!, /^More for/));
    await escape();
    expect(button(card(7)!, /^More for/).getAttribute("aria-expanded")).toBe("false");
    expect(button(card(8)!, /^More for/).getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(button(card(7)!, /^More for/));

    // With the focus in neither, one press still closes just one.
    await click(button(card(7)!, /^More for/));
    await dropFocus();
    await escape();
    expect([7, 8].filter((n) => button(card(n)!, /^More for/).getAttribute("aria-expanded") === "true")).toHaveLength(1);
  });

  const menu = () => button(card(7)!, /^More for/);

  it("closes it, from the first choices and from the question, and focus goes back to the … button", async () => {
    await open();
    await click(button(document, /^Yours$/));
    await click(menu());
    await escape();
    expect(menu().getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(menu());

    await click(menu());
    await click(button(card(7)!, /^Delete$/));
    // The button that was pressed has gone, so the key comes from the page.
    await escape();
    expect(menu().getAttribute("aria-expanded")).toBe("false");
    expect(card(7)!.textContent).not.toContain("Delete this Take?");
    expect(document.activeElement).toBe(menu());
    expect(calls.filter((c) => c.startsWith("DELETE"))).toEqual([]);
  });

  it("leaves it open while the delete is on its way, so a failure can be read", async () => {
    await open();
    await click(button(document, /^Yours$/));
    await click(menu());
    await click(button(card(7)!, /^Delete$/));
    failing.add(`DELETE /takes/${id(7)}`);
    const letGo = hold(`DELETE /takes/${id(7)}`);
    await click(button(card(7)!, /Delete Take/));
    await escape();
    expect(menu().getAttribute("aria-expanded")).toBe("true");
    await letGo();
    expect(card(7)!.textContent).toContain("We couldn't delete it.");
  });
});
