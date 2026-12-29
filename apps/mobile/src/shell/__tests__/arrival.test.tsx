// Where a link or a tapped notification lands, for every kind of link and every kind of person, and that an
// invite to a plan still ends at its plan after sign-in and sign-up. Made-up IDs; the fake API.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useFinish } from "@/src/features/onboarding/finish";
import { NameScreen } from "@/src/features/onboarding/screens/Name";
import { PlanFrame } from "@/src/features/plan/ui/parts";
import type { UsePlan } from "@/src/features/plan/data/usePlan";
import { CodeScreen } from "@/src/features/onboarding/screens/Code";
import { SignInScreen } from "@/src/features/onboarding/screens/Phone";
import { WelcomeScreen } from "@/src/features/onboarding/screens/Welcome";
import { useOnboarding } from "@/src/features/onboarding/Onboarding";
import { harness } from "@/src/features/onboarding/__tests__/harness";
import { noteSignIn } from "@/src/features/onboarding/terms";
import { dropLink, land, readReturn, RETURN_HOURS, useArrivals, type Who } from "../arrival";
import { Gate } from "../Gate";
import { redirectSystemPath } from "../nativeIntent";
import { router } from "./setup";

const at = vi.hoisted(() => ({ path: "/tonight" }));
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("./setup");
  return {
    router: r,
    useRouter: () => r,
    useLocalSearchParams: () => ({}),
    useFocusEffect: (fn: () => void | (() => void)) => React.useEffect(fn, [fn]),
    usePathname: () => at.path,
    Redirect: ({ href }: { href: string }) => `redirect:${href}`,
    Stack: Object.assign(() => null, { Screen: () => null }),
  };
});

const ID = "3f2b8c1e-5d4a-4e6b-9c7d-1a2b3c4d5e6f";
const PLAN = `/plan/${ID}`;
const WHO = ["ready", "signed-out", "first-open", "name", "taste"] as const;

/** Each link, then where each kind of person lands, in WHO's order. */
const TABLE: Array<[string, string, string, string, string, string]> = [
  [PLAN, PLAN, PLAN, "/first-open", "/name", "/taste"],
  [`${PLAN}/vote`, `${PLAN}/vote`, `${PLAN}/vote`, "/first-open", "/name", "/taste"],
  [`/crew/${ID}/new-plan`, `/crew/${ID}/new-plan`, `/crew/${ID}/new-plan`, "/first-open", "/name", "/taste"],
  [`/place/${ID}`, `/place/${ID}`, `/place/${ID}`, "/first-open", "/name", "/taste"],
  [`/event/${ID}`, `/event/${ID}`, `/event/${ID}`, "/first-open", "/name", "/taste"],
  [`/thing/${ID}`, `/thing/${ID}`, `/thing/${ID}`, "/first-open", "/name", "/taste"],
  [`/party/${ID}`, `/party/${ID}`, "/welcome", "/first-open", "/name", "/taste"],
  ["/party/new", "/party/new", "/welcome", "/first-open", "/name", "/taste"],
  ["/parties", "/parties", "/welcome", "/first-open", "/name", "/taste"],
  ["/save-link", "/save-link", "/save-link", "/first-open", "/name", "/taste"],
  ["/tonight", "/tonight", "/tonight", "/first-open", "/name", "/taste"],
  ["/explore", "/explore", "/explore", "/first-open", "/name", "/taste"],
  ["/sign-in", "/sign-in", "/sign-in", "/first-open", "/name", "/taste"],
];

type H = Awaited<ReturnType<typeof harness>>;

/** A phone in one of the five states. */
async function phoneOf(who: Who): Promise<H> {
  if (who === "signed-out" || who === "first-open") {
    const h = await harness({ signedIn: false, newAccount: false, firstName: "Amani" });
    if (who === "signed-out") await h.deps.prefs.markFirstOpenSeen();
    return h;
  }
  const h = await harness({ firstName: who === "name" ? undefined : "Amani" });
  const s = h.deps.session.getState();
  if (who === "taste" && s.status === "signedIn") await h.deps.prefs.setOnboardingPending(s.user.id);
  return h;
}

const link = (path: string) => `tonightly://${path.slice(1)}`;
const redirected = async () => (await waitFor(() => screen.getByText(/^redirect:/))).textContent!.slice("redirect:".length);

/** The root layout's part: links that reach a running app come through here. */
let arrive: ReturnType<typeof useArrivals>;
const hold = (a: typeof arrive) => void (arrive = a);
function Root() {
  const a = useArrivals();
  React.useEffect(() => hold(a), [a]);
  return null;
}

beforeEach(() => {
  at.path = "/tonight";
  dropLink();
  vi.clearAllMocks();
});
afterEach(cleanup);

describe("the table", () => {
  it.each(TABLE)("%s", (path, ...want) => {
    expect(WHO.map((who) => land(path, who).go)).toEqual(want);
  });
});

describe("a link that starts the app", () => {
  it.each(TABLE)("%s lands as the table says", async (path, ...want) => {
    for (const [i, who] of WHO.entries()) {
      cleanup();
      dropLink();
      const h = await phoneOf(who);
      // The router is sent to the start screen, which decides.
      expect(redirectSystemPath({ path: link(path), initial: true })).toBe("/");
      render(h.wrap(<Gate />));
      expect(await redirected(), who).toBe(want[i]);
    }
  });

  it("no link: the start screen as before", async () => {
    const h = await phoneOf("ready");
    expect(redirectSystemPath({ path: "tonightly://", initial: true })).toBe("/");
    render(h.wrap(<Gate />));
    expect(await redirected()).toBe("/tonight");
  });
});

describe("a link while the app is running", () => {
  it.each(TABLE)("%s lands as the table says", async (path, ...want) => {
    for (const [i, who] of WHO.entries()) {
      cleanup();
      const h = await phoneOf(who);
      render(h.wrap(<Root />));
      expect(await redirectSystemPath({ path: link(path), initial: false }), who).toBe(want[i]);
    }
  });

  it("part-way through sign-up, the screen they are on stays and the plan waits", async () => {
    for (const [who, on] of [["first-open", "/code"], ["signed-out", "/sign-in"], ["name", "/name"], ["taste", "/needs"]] as const) {
      cleanup();
      at.path = on;
      const h = await phoneOf(who);
      render(h.wrap(<Root />));
      expect(await redirectSystemPath({ path: link(PLAN), initial: false }), who).toBeNull();
      expect(await readReturn(h.kv), who).toBe(PLAN);
    }
  });

  it("a tap that leads to Today while the terms or the name step is open does not open that step again", async () => {
    for (const [who, on] of [["name", "/name"], ["name", "/agree"]] as const) {
      cleanup();
      at.path = on;
      const h = await phoneOf(who);
      if (on === "/agree") {
        const session = h.deps.session.getState();
        if (session.status !== "signedIn") throw new Error("not signed in");
        await h.deps.session.setUser({ ...session.user, firstName: "Amani" });
        await noteSignIn(h.kv, { askTerms: true, user: { id: session.user.id } });
      }
      render(h.wrap(<Root />));
      expect(await redirectSystemPath({ path: link("/tonight"), initial: false }), on).toBeNull();
    }
  });

  it("while the start screen is still deciding, it takes the link over", async () => {
    at.path = "/";
    const h = await phoneOf("first-open");
    render(h.wrap(<><Root /><Gate /></>));
    await act(async () => void (await arrive(PLAN)));
    await waitFor(() => expect(screen.getByText("redirect:/first-open")).toBeTruthy());
    expect(await readReturn(h.kv)).toBe(PLAN);
  });
});

describe("what waits for sign-in", () => {
  it("is not replaced by a page anyone can see, but is by a newer invite, and goes when they are ready", async () => {
    const h = await phoneOf("signed-out");
    render(h.wrap(<Root />));
    await arrive(PLAN);
    await arrive(`/place/${ID}`);
    expect(await readReturn(h.kv)).toBe(PLAN);
    await arrive(`/party/${ID}`);
    expect(await readReturn(h.kv)).toBe(`/party/${ID}`);
    cleanup();
    const ready = await phoneOf("ready");
    await ready.kv.set("plansy.return-to", h.kv.data["plansy.return-to"]!);
    render(ready.wrap(<Root />));
    await arrive(`/place/${ID}`);
    expect(await readReturn(ready.kv)).toBeNull();
  });

  it("goes stale, and a value that is no link of ours is ignored", async () => {
    const h = await phoneOf("signed-out");
    const old = Date.now() - (RETURN_HOURS * 3600_000 + 1000);
    await h.kv.set("plansy.return-to", JSON.stringify({ path: PLAN, at: old }));
    expect(await readReturn(h.kv)).toBeNull();
    await h.kv.set("plansy.return-to", JSON.stringify({ path: "/(dev)/kit", at: Date.now() }));
    expect(await readReturn(h.kv)).toBeNull();
  });
});

/** The number screen, then the code screen, then the end of sign-up, as the router would show them. */
function SignIn() {
  const { phone } = useOnboarding();
  return phone ? <CodeScreen /> : <SignInScreen />;
}
function Finish() {
  const finish = useFinish();
  return <button onClick={() => void finish()}>finish</button>;
}
async function enterCode(h: H) {
  fireEvent.change(screen.getByTestId("phone-input"), { target: { value: h.api.phone.slice(4) } });
  fireEvent.click(screen.getByTestId("send-code"));
  fireEvent.change(await screen.findByTestId("code-input"), { target: { value: "123456" } });
}

describe("an invite ends at its plan", () => {
  it("signed out: after sign-in, the plan opens over Today", async () => {
    const h = await phoneOf("signed-out");
    render(h.wrap(<><Root /><SignIn /></>));
    await arrive(PLAN);
    await enterCode(h);
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(PLAN));
    expect(router.replace).toHaveBeenCalledWith("/tonight");
    expect(router.replace.mock.invocationCallOrder.at(-1)!).toBeLessThan(router.push.mock.invocationCallOrder.at(-1)!);
    expect(await readReturn(h.kv)).toBeNull();
  });

  it("first open or a half-finished start: at the end of sign-up, the plan opens over Today", async () => {
    for (const who of ["name", "taste"] as const) {
      cleanup();
      vi.clearAllMocks();
      const h = await phoneOf(who);
      render(h.wrap(<><Root /><Finish /></>));
      await arrive(PLAN);
      fireEvent.click(screen.getByText("finish"));
      await waitFor(() => expect(router.push, who).toHaveBeenCalledWith(PLAN));
      expect(router.dismissTo).toHaveBeenCalledWith("/tonight");
      expect(await readReturn(h.kv)).toBeNull();
    }
  });

  it("killed before the end: the next start still finishes sign-up, then, if it was done, opens the plan", async () => {
    const h = await phoneOf("taste");
    await h.kv.set("plansy.return-to", JSON.stringify({ path: PLAN, at: Date.now() }));
    render(h.wrap(<Gate />));
    expect(await redirected()).toBe("/taste");
    cleanup();
    const done = await phoneOf("ready");
    await done.kv.set("plansy.return-to", JSON.stringify({ path: PLAN, at: Date.now() }));
    render(done.wrap(<Gate />));
    expect(await redirected()).toBe(PLAN);
    expect(await readReturn(done.kv)).toBeNull();
  });

  it("looking around first opens the plan page, which asks them to sign in, and keeps the plan", async () => {
    const h = await phoneOf("first-open");
    await h.kv.set("plansy.return-to", JSON.stringify({ path: PLAN, at: Date.now() }));
    router.canGoBack.mockReturnValueOnce(false);
    render(h.wrap(<WelcomeScreen />));
    fireEvent.click(screen.getByTestId("look-around"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(PLAN));
    expect(router.replace).toHaveBeenCalledWith("/tonight");
    expect(await readReturn(h.kv)).toBe(PLAN);
  });
});

describe("the plan is not forgotten", () => {
  it("when they go back to use another number", async () => {
    const h = await phoneOf("name");
    render(h.wrap(<><Root /><NameScreen /></>));
    await arrive(PLAN);
    fireEvent.click(screen.getByTestId("another-number"));
    await waitFor(() => expect(h.deps.session.getState().status).toBe("signedOut"));
    await waitFor(async () => expect(await readReturn(h.kv)).toBe(PLAN));
  });

  it("when a plan page itself asks them to sign in", async () => {
    at.path = `${PLAN}/result`;
    const h = await phoneOf("signed-out");
    render(h.wrap(<PlanFrame q={{} as UsePlan} back="/plans" title="Plan">{() => null}</PlanFrame>));
    fireEvent.click(screen.getByText("Sign in"));
    expect(router.push).toHaveBeenCalledWith("/welcome");
    await waitFor(async () => expect(await readReturn(h.kv)).toBe(`${PLAN}/result`));
  });
});
