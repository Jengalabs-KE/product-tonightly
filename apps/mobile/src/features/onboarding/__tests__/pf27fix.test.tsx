/**
 * PF27 fix round 1 on the phone: a kept plan does not become two, and a new number from Sign in moves nothing
 * until the terms are accepted. Made-up data only.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ApiCallError, type KeptPlan } from "@tonightly/contracts";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppTheme } from "@/src/shell/AppTheme";
import { Gate } from "@/src/shell/Gate";
import { memoryKv } from "@/src/shell/kv.web";
import { bootShell, ShellProvider } from "@/src/shell/Shell";
import { fakeApi } from "@/src/shell/__tests__/fakeApi";
import { router, searchParams } from "@/src/shell/__tests__/setup";
import { PlansScreen } from "../../plan/screens/Plans";
import { OnboardingProvider, useOnboarding, type Flow } from "../Onboarding";
import { keepPhonePlan, movePhonePlans, readPhonePlans } from "../phonePlans";
import { CodeScreen } from "../screens/Code";
import { recordTerms } from "../terms";
import { NameScreen } from "../screens/Name";
import { harness } from "./harness";
import { wired } from "@/src/shell/__tests__/wired";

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
    // The button was off while the plan was sent: let it take a tap again.
    wired();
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
    await waitFor(() => expect(screen.getByTestId("moved-count").textContent).toBe("1"));
    // Next is busy until the first tap is done with.
    await waitFor(() => expect(screen.getByTestId("next").getAttribute("aria-disabled")).not.toBe("true"));
    wired();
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

// PXNAME review 1, finding 1: leaving clears what was kept and the sign-up mark, so nothing but the missing name says
// that sign-up was never finished. The app's real services (bootShell) on the stand-in API.
describe("pxname fix 1: back with the same number after leaving the name step", () => {
  async function booted(o: { firstName?: string } = {}) {
    // As the API: an account with no terms record is told so at every sign-in. One with a name has its record.
    const api = fakeApi({ newAccount: false, firstName: o.firstName, askTerms: !o.firstName });
    const kv = memoryKv();
    const boot = () => bootShell({ kv, fetch: api.fetch, baseUrl: "http://api.test" });
    const deps = await boot();
    const wrap = (ui: ReactNode, d = deps) => (
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <AppTheme theme="light" fonts="system"><ShellProvider deps={d}><OnboardingProvider>{ui}</OnboardingProvider></ShellProvider></AppTheme>
      </SafeAreaProvider>
    );
    return { api, kv, boot, deps, wrap };
  }
  /** The code screen, reached by one of the two doors. */
  function codeFrom(door: Flow, phoneNumber: string) {
    return function Code() {
      const { setPhone, setFlow, setTermsTickedAt, phone } = useOnboarding();
      if (!phone) {
        setFlow(door);
        setPhone(phoneNumber);
        setTermsTickedAt(door === "signup" ? "2026-12-23T10:00:00.000Z" : null);
      }
      return phone ? <CodeScreen /> : null;
    };
  }
  const enterCode = async (b: Awaited<ReturnType<typeof booted>>, door: Flow) => {
    await b.deps.session.startPhone(b.api.phone);
    const Code = codeFrom(door, b.api.phone);
    render(b.wrap(<Code />));
    fireEvent.change(await screen.findByTestId("code-input"), { target: { value: "123456" } });
  };

  it.each(["signin", "signup"] as const)("through %s: the name step again, also after a restart", async (door) => {
    const b = await booted();
    // The first time: signed in, a plan kept, then out by the button.
    await b.deps.session.startPhone(b.api.phone);
    await b.deps.session.verifyPhone(b.api.phone, "123456");
    await keepPhonePlan(b.kv, kept());
    render(b.wrap(<NameScreen />));
    fireEvent.click(await screen.findByText("Use another number"));
    fireEvent.click(await screen.findByText("Clear them and use another number"));
    await waitFor(() => expect(b.deps.session.getState().status).toBe("signedOut"));
    expect(await readPhonePlans(b.kv)).toEqual([]);
    cleanup();
    router.replace.mockClear();

    await enterCode(b, door);
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(router.replace.mock.calls).toEqual([["/name"]]);
    cleanup();

    // Closed and opened again: the start screen goes back to it.
    const again = await b.boot();
    const start = render(b.wrap(<Gate />, again));
    await waitFor(() => expect(start.container.textContent).toBe("redirect:/name"));
    start.unmount();

    // With the name given, the next start goes on with the rest of sign-up.
    render(b.wrap(<NameScreen />, again));
    fireEvent.change(await screen.findByTestId("name-input"), { target: { value: "Amani" } });
    if (door === "signin") fireEvent.click(await screen.findByTestId("terms-agree"));
    else expect(screen.queryByTestId("terms-line")).toBeNull();
    await waitFor(() => expect(screen.getByTestId("next").getAttribute("aria-disabled")).not.toBe("true"));
    fireEvent.click(screen.getByTestId("next"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/taste"));
    cleanup();
    const third = render(b.wrap(<Gate />, await b.boot()));
    await waitFor(() => expect(third.container.textContent).toBe("redirect:/taste"));
  });

  it("an account that has its name still goes straight to Tonight", async () => {
    const b = await booted({ firstName: "Amani" });
    await enterCode(b, "signin");
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/tonight"));
    cleanup();
    const start = render(b.wrap(<Gate />, await b.boot()));
    await waitFor(() => expect(start.container.textContent).toBe("redirect:/tonight"));
  });
});
