/**
 * "Did you go?" on the phone: the card (Tonight, Activity) and the question on `/plan/<id>/take`.
 * Asked once, after a Plan; "Yes" opens the composer, "No" is kept and nothing is posted.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { b17Harness } from "../../me/__tests__/harness";
import { PLACE, PLAN, take } from "../../me/__tests__/b17Fake";
import { acceptRulesFor } from "../../rules-gate/testing";
import { DidYouGoCard } from "../DidYouGo";
import { askLine, askSub, makeDidYouGoClient, type DidYouGoAsk } from "../didYouGoClient";
import { PlanTake } from "../PlanTake";
import { photoSrc } from "../photos";
import { TakeBlock } from "../TakeBlock";

vi.setConfig({ testTimeout: 20_000 });

const press = (el: HTMLElement) => fireEvent.click(el);
const ASK: DidYouGoAsk = {
  planId: PLAN, title: "Friday dinner", occasion: "dinner", startedAt: "2026-12-01T17:00:00.000Z",
  target: { kind: "place", id: PLACE, name: "Saffron Yard" },
};

type Call = { method: string; path: string; body?: unknown };

/**
 * The API's "Did you go?" and night routes in front of the harness's fake: asks once (after `seen`
 * the question is gone), keeps the night's answer, and can be told to fail or stall.
 */
function didYouGoApi(o: { ask?: DidYouGoAsk | null; went?: boolean | null; fail?: Partial<Record<"get" | "went" | "night", boolean>>; stall?: boolean } = {}) {
  const calls: Call[] = [];
  const seen = new Set<string>();
  let went: boolean | null = o.went ?? null;
  const next = globalThis.fetch;
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const broke = () => json(503, { error: { code: "unavailable", message: "Busy. Try again." } });
  const f = (async (url: string, init?: RequestInit) => {
    const path = new URL(url, "http://api.test").pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    let m: RegExpExecArray | null;
    if (path === "/me/did-you-go" && method === "GET") {
      calls.push({ method, path });
      if (o.stall) return new Promise<Response>(() => undefined);
      if (o.fail?.get) return broke();
      const a = o.ask === undefined ? ASK : o.ask;
      return json(200, { ask: a && !seen.has(a.planId) && went === null ? a : null });
    }
    if ((m = /^\/me\/did-you-go\/([^/]+)\/seen$/.exec(path)) && method === "POST") {
      calls.push({ method, path });
      seen.add(m[1]!);
      return json(200, { ok: true });
    }
    if ((m = /^\/plans\/([^/]+)\/night(\/went)?$/.exec(path))) {
      calls.push({ method, path, body });
      if ((m[2] ? o.fail?.went : o.fail?.night)) return broke();
      if (m[2]) went = (body as { went: boolean }).went;
      return json(200, { planId: m[1], here: [], homeSafe: [], went: { yes: went ? 1 : 0, no: went === false ? 1 : 0 }, me: { hereAt: null, homeSafeAt: null, went } });
    }
    return next(url, init);
  }) as typeof fetch;
  vi.stubGlobal("fetch", f);
  return { calls, seen, get went() { return went; }, callsTo: (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path) };
}

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the words", () => {
  it("names the place the Plan chose, or says there is nothing to review", () => {
    expect(askLine(ASK)).toBe("Did you go to Saffron Yard?");
    expect(askSub(ASK)).toMatch(/20 seconds/);
    expect(askLine({ target: null, title: "Friday dinner" })).toBe("Did you go? (Friday dinner)");
    expect(askLine({ target: null, title: null })).toBe("Did you go?");
    expect(askSub({ target: null })).toMatch(/nothing to review/);
  });
});

describe("the client", () => {
  it("sends the routes with the session's token and device ID", async () => {
    const h = await b17Harness();
    const fake = didYouGoApi();
    const seenHeaders: Record<string, string>[] = [];
    const inner = globalThis.fetch;
    vi.stubGlobal("fetch", (async (url: string, init?: RequestInit) => {
      seenHeaders.push(init?.headers as Record<string, string>);
      return inner(url, init);
    }) as typeof fetch);
    const c = makeDidYouGoClient(h.deps.session, h.deps.deviceId, "http://api.test");
    expect((await c.get()).ask?.planId).toBe(PLAN);
    await c.seen(PLAN);
    expect((await c.went(PLAN, true)).me.went).toBe(true);
    expect(fake.calls.map((x) => `${x.method} ${x.path}`)).toEqual([
      "GET /me/did-you-go", `POST /me/did-you-go/${PLAN}/seen`, `PUT /plans/${PLAN}/night/went`,
    ]);
    expect(fake.callsTo("PUT", `/plans/${PLAN}/night/went`)[0]!.body).toEqual({ went: true });
    for (const hd of seenHeaders) {
      expect(hd.authorization).toMatch(/^Bearer access-/);
      expect(hd["x-device-id"]).toBe("device-abc-123");
    }
  });
});

describe("the Did you go? card", () => {
  it("asks once after a Plan: shown means seen, and it does not come back", async () => {
    const h = await b17Harness();
    const fake = didYouGoApi();
    const first = render(h.wrap(<DidYouGoCard />));
    expect((await screen.findByTestId("did-you-go-question")).textContent).toBe("Did you go to Saffron Yard?");
    await waitFor(() => expect(fake.callsTo("POST", `/me/did-you-go/${PLAN}/seen`)).toHaveLength(1));
    first.unmount();
    render(h.wrap(<DidYouGoCard />));
    await waitFor(() => expect(fake.callsTo("GET", "/me/did-you-go")).toHaveLength(2));
    expect(screen.queryByTestId("did-you-go")).toBeNull();
    expect(fake.callsTo("POST", `/me/did-you-go/${PLAN}/seen`)).toHaveLength(1);
  });

  it("Yes keeps the answer and opens the Take composer for the Plan", async () => {
    const h = await b17Harness();
    const fake = didYouGoApi();
    render(h.wrap(<DidYouGoCard />));
    press(await screen.findByTestId("did-you-go-yes"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/plan/${PLAN}/take`));
    expect(fake.went).toBe(true);
    expect(screen.queryByTestId("did-you-go")).toBeNull();
  });

  it("Yes still opens the composer when the answer can't be saved", async () => {
    const h = await b17Harness();
    didYouGoApi({ fail: { went: true } });
    render(h.wrap(<DidYouGoCard />));
    press(await screen.findByTestId("did-you-go-yes"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/plan/${PLAN}/take`));
  });

  it("No keeps the answer, posts nothing and says thanks", async () => {
    const h = await b17Harness();
    const fake = didYouGoApi();
    render(h.wrap(<DidYouGoCard />));
    press(await screen.findByTestId("did-you-go-no"));
    expect(await screen.findByTestId("did-you-go-thanks")).toBeTruthy();
    expect(fake.went).toBe(false);
    expect(router.push).not.toHaveBeenCalled();
    expect(h.world.callsTo("POST", "/takes")).toHaveLength(0);
  });

  it("No that can't be saved says so and lets the person try again", async () => {
    const h = await b17Harness();
    didYouGoApi({ fail: { went: true } });
    render(h.wrap(<DidYouGoCard />));
    press(await screen.findByTestId("did-you-go-no"));
    expect(await screen.findByText(/couldn't save that/)).toBeTruthy();
    expect(screen.getByTestId("did-you-go")).toBeTruthy();
    expect(screen.getByTestId("did-you-go-no").getAttribute("aria-disabled")).not.toBe("true");
  });

  it("a Plan that chose nothing: Yes thanks the person instead of opening an empty composer", async () => {
    const h = await b17Harness();
    didYouGoApi({ ask: { ...ASK, target: null } });
    render(h.wrap(<DidYouGoCard />));
    expect((await screen.findByTestId("did-you-go-question")).textContent).toBe("Did you go? (Friday dinner)");
    press(screen.getByTestId("did-you-go-yes"));
    expect(await screen.findByTestId("did-you-go-thanks")).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("shows nothing while loading, when there is nothing to ask, or when the API is down", async () => {
    for (const o of [{ stall: true }, { ask: null }, { fail: { get: true } }]) {
      const h = await b17Harness();
      const fake = didYouGoApi(o);
      const r = render(h.wrap(<DidYouGoCard />));
      await waitFor(() => expect(fake.callsTo("GET", "/me/did-you-go")).toHaveLength(1));
      await new Promise((res) => setTimeout(res, 50));
      expect(screen.queryByTestId("did-you-go")).toBeNull();
      expect(fake.callsTo("POST", `/me/did-you-go/${PLAN}/seen`)).toHaveLength(0);
      r.unmount();
      vi.unstubAllGlobals();
    }
  });

  it("Not now closes it; it was still asked", async () => {
    const h = await b17Harness();
    const fake = didYouGoApi();
    render(h.wrap(<DidYouGoCard />));
    press((await screen.findAllByLabelText("Not now"))[0]!);
    await waitFor(() => expect(screen.queryByTestId("did-you-go")).toBeNull());
    expect(fake.seen.has(PLAN)).toBe(true);
    expect(fake.went).toBeNull();
  });
});

describe("Did you go? on the Plan's Take screen (/plan/<id>/take)", () => {
  it("shows loading first, then asks, tells the API it asked, and Yes opens the composer", async () => {
    const h = await b17Harness();
    await acceptRulesFor(h.deps);
    const fake = didYouGoApi();
    render(h.wrap(<PlanTake planId={PLAN} />));
    expect(screen.getByLabelText("Loading")).toBeTruthy();
    expect((await screen.findByTestId("did-you-go-question")).textContent).toBe("Did you go to Saffron Yard?");
    await waitFor(() => expect(fake.seen.has(PLAN)).toBe(true));
    press(screen.getByTestId("did-you-go-yes"));
    expect(await screen.findByText("How was Saffron Yard?")).toBeTruthy();
    expect(fake.went).toBe(true);
    press(screen.getByTestId("star-4"));
    press(screen.getByTestId("post-take"));
    await waitFor(() => expect(h.world.callsTo("POST", "/takes")[0]?.body).toEqual({ placeId: PLACE, overall: 4, planId: PLAN }));
  });

  it("No keeps the answer and posts nothing", async () => {
    const h = await b17Harness();
    const fake = didYouGoApi();
    render(h.wrap(<PlanTake planId={PLAN} />));
    press(await screen.findByTestId("did-you-go-no"));
    expect(await screen.findByTestId("plan-take-didnt")).toBeTruthy();
    expect(fake.went).toBe(false);
    expect(h.world.callsTo("POST", "/takes")).toHaveLength(0);
  });

  it("No that can't be saved shows the error and keeps the question", async () => {
    const h = await b17Harness();
    didYouGoApi({ fail: { went: true } });
    render(h.wrap(<PlanTake planId={PLAN} />));
    press(await screen.findByTestId("did-you-go-no"));
    expect(await screen.findByText(/couldn't save that/)).toBeTruthy();
    expect(screen.getByTestId("plan-take-ask")).toBeTruthy();
  });

  it("goes straight to the composer when the person already said they went, or the night can't be read", async () => {
    for (const o of [{ went: true }, { fail: { night: true } }]) {
      const h = await b17Harness();
      const fake = didYouGoApi(o);
      const r = render(h.wrap(<PlanTake planId={PLAN} />));
      expect(await screen.findByText("How was Saffron Yard?")).toBeTruthy();
      expect(screen.queryByTestId("did-you-go")).toBeNull();
      expect(fake.seen.size).toBe(0);
      r.unmount();
      vi.unstubAllGlobals();
    }
  });

  it("a Plan that chose nothing never asks", async () => {
    const h = await b17Harness();
    const fake = didYouGoApi();
    render(h.wrap(<PlanTake planId="77777777-7777-4777-8777-000000000099" />));
    expect(await screen.findByTestId("plan-take-none")).toBeTruthy();
    expect(fake.seen.size).toBe(0);
  });
});

describe("Take photos on the phone", () => {
  it("shows the API's signed link first, then the public base, else nothing", () => {
    expect(photoSrc({ path: "u/a.jpg", url: "https://storage.test/object/sign/takes/u/a.jpg?token=r" }, undefined)).toMatch(/object\/sign/);
    expect(photoSrc({ path: "u/a.jpg", url: null }, "https://cdn.test/takes/")).toBe("https://cdn.test/takes/u/a.jpg");
    expect(photoSrc({ path: "u/a.jpg" }, undefined)).toBeNull();
  });

  it("a saved Take with photos shows each one from its signed link", async () => {
    const h = await b17Harness();
    const t = take({
      id: "33333333-3333-4333-8333-000000000077",
      photos: [
        { id: "44444444-4444-4444-8444-000000000001", path: "u/a.jpg", url: "https://storage.test/object/sign/takes/u/a.jpg?token=r", dishTag: "Tilapia" },
        { id: "44444444-4444-4444-8444-000000000002", path: "u/b.jpg", url: "https://storage.test/object/sign/takes/u/b.jpg?token=r", dishTag: null },
      ],
    });
    render(h.wrap(<TakeBlock take={t} />));
    const imgs = await screen.findAllByLabelText("Photo from the Take");
    expect(imgs).toHaveLength(2);
    const html = imgs.map((i) => i.outerHTML).join(" ");
    expect(html).toContain("object/sign/takes/u/a.jpg");
    expect(html).toContain("object/sign/takes/u/b.jpg");
  });
});
