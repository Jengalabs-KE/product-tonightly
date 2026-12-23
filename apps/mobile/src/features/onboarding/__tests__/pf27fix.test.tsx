/**
 * PF27 fix round 1 on the phone: a kept plan does not become two, and a new number from Sign in moves nothing
 * until the terms are accepted. Made-up data only.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ApiCallError, type KeptPlan } from "@tonightly/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router, searchParams } from "@/src/shell/__tests__/setup";
import { PlansScreen } from "../../plan/screens/Plans";
import { useOnboarding } from "../Onboarding";
import { keepPhonePlan, movePhonePlans, readPhonePlans } from "../phonePlans";
import { CodeScreen } from "../screens/Code";
import { recordTerms } from "../terms";
import { NameScreen } from "../screens/Name";
import { harness } from "./harness";

vi.setConfig({ testTimeout: 30_000 });
type H = Awaited<ReturnType<typeof harness>>;
const soon = new Date(Date.now() + 5 * 86_400_000);
const kept = (): KeptPlan => ({
  id: "k-1111",
  title: "Made-up Friday",
  occasion: "dinner",
  mode: "open",
  tillyPicks: true,
  planDate: soon.toISOString().slice(0, 10),
  window: { start: soon.toISOString(), end: new Date(soon.getTime() + 3 * 3_600_000).toISOString() },
  cards: [],
  savedAt: new Date().toISOString(),
});

/** Takes the two plan routes off the wire: an account that gets the plan, and can lose its first reply. */
function planServer(h: H, o: { loseReply?: boolean } = {}) {
  const plans: Array<Record<string, unknown>> = [];
  let lose = o.loseReply ?? false;
  const real = h.deps.api.call.bind(h.deps.api);
  vi.spyOn(h.deps.api, "call").mockImplementation((async (route: string, opts: { body?: Record<string, unknown>; query?: unknown }) => {
    if (route === "listPlans") return { plans };
    if (route !== "createPlan") return real(route as never, opts as never);
    const b = opts.body!;
    plans.push({ id: "33333333-3333-4333-8333-333333333333", title: b.title, occasion: b.occasion, planDate: b.planDate, status: "gathering", deadline: null, myRole: "organiser", myState: "in", memberCount: 1 });
    if (lose) {
      lose = false;
      throw new ApiCallError(0, "network", "No reply.");
    }
    return { plan: { id: "33333333-3333-4333-8333-333333333333" } };
  }) as never);
  return plans;
}

beforeEach(() => {
  vi.clearAllMocks();
  router.canGoBack.mockImplementation(() => true);
  for (const k of Object.keys(searchParams)) delete searchParams[k];
});
afterEach(() => cleanup());

describe("major 2: a kept plan does not become two", () => {
  it("after a lost reply, or the app closed, it is not made again without asking", async () => {
    const h = await harness();
    const plans = planServer(h, { loseReply: true });
    await keepPhonePlan(h.kv, kept());
    await movePhonePlans(h.deps.api, h.kv);
    await movePhonePlans(h.deps.api, h.kv);
    expect(plans).toHaveLength(1);
    expect(await readPhonePlans(h.kv)).toHaveLength(1);
  });

  it("Plans says it could not tell, then asks before making another", async () => {
    const h = await harness();
    const plans = planServer(h, { loseReply: true });
    await keepPhonePlan(h.kv, kept());
    render(h.wrap(<PlansScreen />));
    fireEvent.click(await screen.findByTestId("kept-add-k-1111"));
    expect(await screen.findByText("We couldn't tell if that plan was added. Check your plans first.")).toBeTruthy();
    // The list they are told to check is read again.
    expect(vi.mocked(h.deps.api.call).mock.calls.filter((c) => c[0] === "listPlans").length).toBeGreaterThanOrEqual(2);
    fireEvent.click(screen.getByTestId("kept-add-k-1111"));
    expect(await screen.findByText("It may already be in your plans")).toBeTruthy();
    expect(plans).toHaveLength(1);
    fireEvent.click(screen.getByTestId("kept-again"));
    await waitFor(() => expect(plans).toHaveLength(2));
    await waitFor(async () => expect(await readPhonePlans(h.kv)).toEqual([]));
  });
});

describe("major 3: a new number from Sign in", () => {
  it("holds them too when sign-up was left at the name, so the number is no longer new", async () => {
    const h = await harness({ signedIn: false, newAccount: false });
    const plans = planServer(h);
    await keepPhonePlan(h.kv, kept());
    await h.deps.session.startPhone(h.api.phone);
    function Code() {
      const { setPhone, setFlow, phone } = useOnboarding();
      if (!phone) {
        setFlow("signin");
        setPhone(h.api.phone);
      }
      return phone ? <CodeScreen /> : null;
    }
    render(h.wrap(<Code />));
    fireEvent.change(await screen.findByTestId("code-input"), { target: { value: "123456" } });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/name"));
    expect(plans).toEqual([]);
  });

  it("moves nothing until the terms are accepted on the name screen", async () => {
    const h = await harness({ signedIn: false, newAccount: true });
    const plans = planServer(h);
    await keepPhonePlan(h.kv, kept());
    await h.deps.session.startPhone(h.api.phone);
    function Code() {
      const { setPhone, setFlow, phone } = useOnboarding();
      if (!phone) {
        setFlow("signin");
        setPhone(h.api.phone);
      }
      return phone ? <CodeScreen /> : null;
    }
    render(h.wrap(<Code />));
    fireEvent.change(await screen.findByTestId("code-input"), { target: { value: "123456" } });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/name"));
    expect(plans).toEqual([]);
    expect(await readPhonePlans(h.kv)).toHaveLength(1);
    cleanup();

    render(h.wrap(<NameScreen />));
    fireEvent.change(await screen.findByTestId("name-input"), { target: { value: "Amani" } });
    expect(plans).toEqual([]);
    fireEvent.click(await screen.findByTestId("terms-agree"));
    fireEvent.click(screen.getByTestId("next"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/taste"));
    expect(plans).toHaveLength(1);
    expect(await readPhonePlans(h.kv)).toEqual([]);
  });
});

describe("fix 2: the name step after a restart, and Back from the taste pick", () => {
  it("asks for the terms with no address to say so, moves what waited, and a second Next keeps the list", async () => {
    const h = await harness({ newAccount: true });
    const plans = planServer(h);
    await keepPhonePlan(h.kv, kept());
    function Moved() {
      return <span data-testid="moved-count">{useOnboarding().movedPlans.length}</span>;
    }
    render(h.wrap(<><NameScreen /><Moved /></>));
    fireEvent.change(await screen.findByTestId("name-input"), { target: { value: "Amani" } });
    fireEvent.click(await screen.findByTestId("terms-agree"));
    fireEvent.click(screen.getByTestId("next"));
    await waitFor(() => expect(router.push).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId("moved-count").textContent).toBe("1");
    fireEvent.click(screen.getByTestId("next"));
    await waitFor(() => expect(router.push).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId("moved-count").textContent).toBe("1");
    expect(plans).toHaveLength(1);
  });

  it("an account that accepted before a restart is not asked again, and what waited still moves", async () => {
    const h = await harness({ newAccount: true });
    const plans = planServer(h);
    await keepPhonePlan(h.kv, kept());
    const s = h.deps.session.getState() as { user: { id: string } };
    await recordTerms(h.kv, s.user.id, { version: "made-up", acceptedAt: new Date().toISOString() });
    render(h.wrap(<NameScreen />));
    fireEvent.change(await screen.findByTestId("name-input"), { target: { value: "Amani" } });
    await waitFor(() => expect(screen.getByTestId("next").getAttribute("aria-disabled")).not.toBe("true"));
    expect(screen.queryByTestId("terms-line")).toBeNull();
    fireEvent.click(screen.getByTestId("next"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/taste"));
    expect(plans).toHaveLength(1);
  });
});

describe("pxname: Use another number on the name step", () => {
  const WARNING = "This also clears the plans and saves kept on this phone.";
  const signedOutToWelcome = async (h: H) => {
    await waitFor(() => expect(h.deps.session.getState().status).toBe("signedOut"));
    expect(h.api.calls.some((c) => c.path === "/auth/sign-out")).toBe(true);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/welcome"));
  };

  it("with nothing kept: one tap signs out, with no need to agree to anything", async () => {
    const h = await harness({ newAccount: true });
    render(h.wrap(<NameScreen />));
    await screen.findByTestId("terms-line");
    expect(screen.queryByText(WARNING)).toBeNull();
    fireEvent.click(screen.getByText("Use another number"));
    await signedOutToWelcome(h);
    expect(h.api.calls.some((c) => c.path === "/me")).toBe(false);
  });

  it("with a plan kept on the phone: says so, and asks once", async () => {
    const h = await harness({ newAccount: true });
    await keepPhonePlan(h.kv, kept());
    render(h.wrap(<NameScreen />));
    expect(await screen.findByText(WARNING)).toBeTruthy();
    fireEvent.click(screen.getByText("Use another number"));
    fireEvent.click(await screen.findByText("Keep them"));
    expect(h.deps.session.getState().status).toBe("signedIn");
    fireEvent.click(screen.getByText("Use another number"));
    fireEvent.click(await screen.findByText("Clear them and use another number"));
    await signedOutToWelcome(h);
  });

  it("leaves nothing typed or ticked for the next person", async () => {
    const h = await harness({ newAccount: true });
    function Probe() {
      const { phone, termsTickedAt, setPhone, setTermsTickedAt } = useOnboarding();
      return (
        <>
          <button onClick={() => { setPhone(h.api.phone); setTermsTickedAt("2026-12-23T10:00:00Z"); }}>seed</button>
          <span data-testid="probe">{`${phone ?? "none"} ${termsTickedAt ?? "none"}`}</span>
        </>
      );
    }
    render(h.wrap(<><NameScreen /><Probe /></>));
    fireEvent.click(screen.getByText("seed"));
    fireEvent.click(await screen.findByText("Use another number"));
    await waitFor(() => expect(screen.getByTestId("probe").textContent).toBe("none none"));
  });
});
