/**
 * pf27: a plan kept on the phone by someone with no account. It is there when the app is opened again, can be
 * removed, and becomes a real plan at sign-up. Made-up data only.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ApiCallError, KEPT_PLANS_MAX, type Client, type KeptPlan } from "@tonightly/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bootShell } from "@/src/shell/Shell";
import { memoryKv } from "@/src/shell/kv.web";
import { fakeApi } from "@/src/shell/__tests__/fakeApi";
import { router, searchParams } from "@/src/shell/__tests__/setup";
import { NewPlanScreen } from "../../plan/screens/NewPlan";
import { PlansScreen } from "../../plan/screens/Plans";
import { NoAccountMe } from "../NoAccountMe";
import { useOnboarding } from "../Onboarding";
import { clearPhonePlans, keepPhonePlan, movePhonePlans, onPhoneLine, prunePhonePlans, readPhonePlans, removePhonePlan } from "../phonePlans";
import { CodeScreen } from "../screens/Code";
import { MovedScreen } from "../screens/Moved";
import { WelcomeScreen } from "../screens/Welcome";
import { harness } from "./harness";

vi.setConfig({ testTimeout: 30_000 });
type H = Awaited<ReturnType<typeof harness>>;
const soon = new Date(Date.now() + 5 * 86_400_000);
const kept = (over: Partial<KeptPlan> = {}): KeptPlan => ({
  id: "k-1111",
  title: "Made-up Friday",
  occasion: "dinner",
  mode: "open",
  tillyPicks: true,
  planDate: soon.toISOString().slice(0, 10),
  window: { start: soon.toISOString(), end: new Date(soon.getTime() + 3 * 3_600_000).toISOString() },
  cards: [],
  savedAt: new Date().toISOString(),
  ...over,
});

/** Takes `createPlan` off the wire (its full answer is the plan's whole page) and records what was sent. */
function takeCreatePlan(h: H) {
  const sent: unknown[] = [];
  const real = h.deps.api.call.bind(h.deps.api);
  vi.spyOn(h.deps.api, "call").mockImplementation(((route: string, opts: { body?: unknown }) => {
    if (route !== "createPlan") return real(route as never, opts as never);
    sent.push(opts.body);
    return Promise.resolve({ plan: { id: "33333333-3333-4333-8333-333333333333" } });
  }) as never);
  return sent;
}

beforeEach(() => {
  vi.clearAllMocks();
  router.canGoBack.mockImplementation(() => true);
  for (const k of Object.keys(searchParams)) delete searchParams[k];
});
afterEach(() => cleanup());

describe("the phone's kept plans", () => {
  it("keeps up to five, one key each, newest first, and removes one or all", async () => {
    const kv = memoryKv();
    for (let i = 0; i < KEPT_PLANS_MAX; i++) expect(await keepPhonePlan(kv, kept({ id: `k-000${i}`, savedAt: `2026-12-22T10:0${i}:00.000Z` }))).toBe("kept");
    expect(await keepPhonePlan(kv, kept({ id: "k-0009" }))).toBe("full");
    expect(Object.values(kv.data).every((v) => v.length < 2048)).toBe(true);
    await removePhonePlan(kv, "k-0002");
    expect((await readPhonePlans(kv)).map((p) => p.id)).toEqual(["k-0004", "k-0003", "k-0001", "k-0000"]);
    await clearPhonePlans(kv);
    expect(kv.data).toEqual({});
  });

  it("says when the phone would not store it, and skips anything broken", async () => {
    const kv = memoryKv({ "tonightly.phone.plan.0": "not json" });
    expect(await readPhonePlans(kv)).toEqual([]);
    expect(await keepPhonePlan({ ...kv, set: async () => { throw new Error("no"); } }, kept())).toBe("failed");
  });

  it("moves them into the account and forgets each one that moved", async () => {
    const kv = memoryKv();
    await keepPhonePlan(kv, kept());
    const call = vi.fn(async () => ({ plan: { id: "p1" } }));
    const r = await movePhonePlans({ call: call as never }, kv);
    expect(r.moved.map((m) => m.planId)).toEqual(["p1"]);
    expect(await readPhonePlans(kv)).toEqual([]);
  });

  it("says what will move", () => {
    expect(onPhoneLine(0, 0)).toBeNull();
    expect(onPhoneLine(0, 1)).toBe("You have 1 save on this phone. It moves to your account.");
    expect(onPhoneLine(2, 1)).toBe("You have 2 plans and 1 save on this phone. They move to your account.");
  });
});

describe("starting a plan with no account", () => {
  it("keeps it on the phone, sends nothing, and asks nobody to invite", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<NewPlanScreen />));
    expect(await screen.findByText("No account yet: this plan stays on this phone. Make an account to invite friends and vote.")).toBeTruthy();
    for (const id of ["pick-crew", "new-plan-next", "deadline-text", "join-pitch-until", "not-tonight"]) expect(screen.queryByTestId(id)).toBeNull();
    // Tomorrow, so the start time is never already gone when this runs late at night.
    fireEvent.click(screen.getByText("Tomorrow"));
    fireEvent.click(screen.getByTestId("new-plan-keep"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/plans"));
    const plans = await readPhonePlans(h.kv);
    expect(plans).toHaveLength(1);
    expect(plans[0]).toMatchObject({ occasion: "dinner", mode: "open", cards: [] });
    expect(h.api.writes()).toEqual([]);
    expect(h.api.calls.filter((c) => c.path === "/crews")).toEqual([]);
  });

  it("offers Create account beside it", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<NewPlanScreen />));
    fireEvent.click(await screen.findByTestId("new-plan-account"));
    expect(router.push).toHaveBeenCalledWith("/phone");
  });
});

describe("Plans with no account", () => {
  it("finds the plan when the app is opened again, and removes it after asking", async () => {
    const first = await harness({ signedIn: false });
    await keepPhonePlan(first.kv, kept());
    const again = await harness({ signedIn: false });
    Object.assign(again.kv.data, first.kv.data);
    render(again.wrap(<PlansScreen />));
    expect(await screen.findByText("Made-up Friday")).toBeTruthy();
    expect(screen.getByText("On this phone only")).toBeTruthy();
    fireEvent.click(screen.getByTestId("kept-remove-k-1111"));
    expect(await readPhonePlans(again.kv)).toHaveLength(1);
    fireEvent.click(await screen.findByTestId("kept-remove-confirm"));
    await waitFor(() => expect(screen.queryByText("Made-up Friday")).toBeNull());
    expect(await readPhonePlans(again.kv)).toEqual([]);
    expect(await screen.findByText("No plans on this phone")).toBeTruthy();
  });

  it("leads to Create account and Sign in", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<PlansScreen />));
    fireEvent.click(await screen.findByTestId("plans-create-account"));
    fireEvent.click(screen.getByTestId("plans-sign-in"));
    expect(router.push.mock.calls.map((c) => c[0])).toEqual(["/phone", "/sign-in"]);
  });

  it("Me and Welcome count the kept plan", async () => {
    const h = await harness({ signedIn: false });
    await keepPhonePlan(h.kv, kept());
    render(h.wrap(<NoAccountMe />));
    expect((await screen.findByTestId("me-phone-plans")).getAttribute("aria-label")).toBe("Plans, 1");
    cleanup();
    render(h.wrap(<WelcomeScreen />));
    expect(await screen.findByText("You have 1 plan on this phone. It moves to your account.")).toBeTruthy();
  });
});

describe("signing up keeps it", () => {
  it("makes the plan in the new account, takes it off the phone, and names it on Moved", async () => {
    const h = await harness({ signedIn: false, newAccount: true });
    await keepPhonePlan(h.kv, kept());
    const sent = takeCreatePlan(h);
    await h.deps.session.startPhone(h.api.phone);
    function Flow() {
      const { setPhone, setTermsTickedAt, phone, movedPlans } = useOnboarding();
      if (!phone) {
        setPhone(h.api.phone);
        setTermsTickedAt("2026-12-22T09:00:00.000Z");
      }
      if (movedPlans.length) return <MovedScreen />;
      return phone ? <CodeScreen /> : null;
    }
    render(h.wrap(<Flow />));
    fireEvent.change(await screen.findByTestId("code-input"), { target: { value: "123456" } });
    await waitFor(() => expect(screen.getByTestId("moved-list")).toBeTruthy());
    expect(sent).toEqual([expect.objectContaining({ occasion: "dinner", mode: "open", title: "Made-up Friday", proposedWindow: expect.any(Object) })]);
    expect(screen.getByText("Moved · 1 plan")).toBeTruthy();
    expect(screen.getByText("Made-up Friday")).toBeTruthy();
    expect(await readPhonePlans(h.kv)).toEqual([]);
  });

  it("offers to add one that did not move, once signed in", async () => {
    const h = await harness();
    await keepPhonePlan(h.kv, kept());
    const sent = takeCreatePlan(h);
    render(h.wrap(<PlansScreen />));
    fireEvent.click(await screen.findByTestId("kept-add-k-1111"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/plan/33333333-3333-4333-8333-333333333333"));
    expect(sent).toHaveLength(1);
    expect(await readPhonePlans(h.kv)).toEqual([]);
  });

  it("signing out leaves none for the next person on this phone", async () => {
    const api = fakeApi();
    const kv = memoryKv();
    const shell = await bootShell({ kv, fetch: api.fetch, baseUrl: "http://api.test" });
    await shell.session.startPhone(api.phone);
    await shell.session.verifyPhone(api.phone, "123456");
    await keepPhonePlan(kv, kept());
    await shell.session.signOut();
    expect(await readPhonePlans(kv)).toEqual([]);
  });
});

describe("a kept plan and a listing that was removed (pxdrill)", () => {
  const PLACE = "00000000-0000-4000-8000-0000000000a1";
  const EVENT = "00000000-0000-4000-8000-0000000000a2";
  const THING = "00000000-0000-4000-8000-0000000000a3";
  const api = (gone: string[], status = 404, code = "not_found") => ({
    call: async (_: string, o: { params: Record<string, string> }) => {
      if (Object.values(o.params).some((id) => gone.includes(id))) throw new ApiCallError(status, code as "not_found", "No such listing.");
      return {};
    },
  }) as unknown as Client;
  const seeded = async () => {
    const kv = memoryKv();
    await keepPhonePlan(kv, kept({ id: "k-open", title: undefined, targetName: "Made-up Open Bar", cards: [{ placeId: PLACE }], savedAt: "2026-12-22T10:01:00.000Z" }));
    await keepPhonePlan(kv, kept({ id: "k-gone", title: undefined, targetName: "Made-up Gone Night", cards: [{ eventId: EVENT }], savedAt: "2026-12-22T10:02:00.000Z" }));
    await keepPhonePlan(kv, kept({ id: "k-mine", title: "Our Friday", targetName: "Made-up Gone Walk", cards: [{ activityId: THING }], savedAt: "2026-12-22T10:03:00.000Z" }));
    return kv;
  };

  it("its name leaves the phone; the plan, the person's own words and the open ones stay", async () => {
    const kv = await seeded();
    const list = await prunePhonePlans(api([EVENT, THING]), kv);
    expect(list.map((p) => [p.id, p.title, p.targetName, p.cards.length])).toEqual([
      ["k-mine", "Our Friday", undefined, 0], ["k-gone", undefined, undefined, 0], ["k-open", undefined, "Made-up Open Bar", 1],
    ]);
    expect(await readPhonePlans(kv)).toEqual(list);
  });
  it("offline, or a 404 that is not our own answer, changes nothing", async () => {
    const kv = await seeded();
    const before = await readPhonePlans(kv);
    expect(await prunePhonePlans(api([EVENT, THING], 503), kv)).toEqual(before);
    expect(await prunePhonePlans(api([EVENT, THING], 404, "unknown"), kv)).toEqual(before);
  });
});
