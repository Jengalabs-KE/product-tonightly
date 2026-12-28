// Somebody who leaves the terms step without an answer is asked again at the next opening, from a link and from any other
// page; the tick ends it, with or without a connection. The real services (bootShell) on the fake API. Made-up people.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OnboardingProvider } from "@/src/features/onboarding/Onboarding";
import { AgreeScreen } from "@/src/features/onboarding/screens/Agree";
import { termsKey } from "@/src/features/onboarding/terms";
import { AppTheme } from "../AppTheme";
import { dropLink, noteLink, readReturn, useArrivals } from "../arrival";
import { TERMS_VERSION } from "../config";
import { Gate, useTermsGate } from "../Gate";
import { memoryKv } from "../kv.web";
import { redirectSystemPath } from "../nativeIntent";
import { bootShell, ShellProvider, type ShellDeps } from "../Shell";
import { fakeApi } from "./fakeApi";
import { router } from "./setup";
import { wired } from "./wired";

const at = vi.hoisted(() => ({ path: "/tonight" }));
vi.mock("expo-router", async () => {
  const { router: r } = await import("./setup");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => ({}), usePathname: () => at.path, Redirect: ({ href }: { href: string }) => `redirect:${href}` };
});

const PLAN = "/plan/3f2b8c1e-5d4a-4e6b-9c7d-1a2b3c4d5e6f";
const RECORD = `terms_of_use ${TERMS_VERSION}`;
type Api = ReturnType<typeof fakeApi>;
type Phone = { api: Api; kv: ReturnType<typeof memoryKv>; deps: ShellDeps; id: string };

const open = (api: Api, kv: Phone["kv"], fetch = api.fetch) => bootShell({ kv, fetch, baseUrl: "http://api.test" });
/** Signed in with a code, and left there: the app is closed before anything else happens. */
async function signedIn(askTerms: boolean | undefined, over: { firstName?: string; deleteAt?: string } = {}): Promise<Phone> {
  const api = fakeApi({ newAccount: false, firstName: "Amani", askTerms, ...over });
  const kv = memoryKv();
  const deps = await open(api, kv);
  await deps.session.startPhone(api.phone);
  await deps.session.verifyPhone(api.phone, "123456");
  return { api, kv, deps, id: deps.session.accountId()! };
}
const wrap = (deps: ShellDeps, ui: React.ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    <AppTheme theme="light" fonts="system"><ShellProvider deps={deps}><OnboardingProvider>{ui}</OnboardingProvider></ShellProvider></AppTheme>
  </SafeAreaProvider>
);
function Root() {
  useArrivals();
  useTermsGate();
  return null;
}
const opensAt = async (deps: ShellDeps) => {
  render(wrap(deps, <Gate />));
  return (await waitFor(() => screen.getByText(/^redirect:/))).textContent!.slice("redirect:".length);
};
const quiet = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });
const tick = async (deps: ShellDeps) => {
  render(wrap(deps, <AgreeScreen />));
  wired();
  fireEvent.click(screen.getByTestId("terms-agree"));
  wired();
  fireEvent.click(screen.getByTestId("next"));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/tonight"));
  router.replace.mockClear();
  cleanup();
};

beforeEach(() => {
  at.path = "/tonight";
  dropLink();
  vi.clearAllMocks();
});
afterEach(cleanup);

describe("somebody who left the terms step without an answer", () => {
  it("is asked at the next opening, and nothing is sent", async () => {
    const p = await signedIn(true);
    expect(await opensAt(await open(p.api, p.kv))).toBe("/agree");
    expect(p.api.callsTo("/me/terms")).toHaveLength(0);
  });

  it("is asked with no connection too, gets on with a tick, and is not asked again; the tick goes later", async () => {
    const p = await signedIn(true);
    const off = (async () => { throw new TypeError("Network request failed"); }) as unknown as typeof fetch;
    const deps = await open(p.api, p.kv, off);
    expect(await opensAt(deps)).toBe("/agree");
    cleanup();
    await tick(deps);
    render(wrap(deps, <Root />));
    await quiet();
    expect(router.replace).not.toHaveBeenCalled();
    cleanup();
    expect(await opensAt(await open(p.api, p.kv))).toBe("/tonight");
    await waitFor(() => expect(p.api.terms()).toEqual([RECORD]));
  });

  it("who opens the app from a link is asked first, and the link opens after the tick", async () => {
    const p = await signedIn(true);
    const deps = await open(p.api, p.kv);
    noteLink(PLAN);
    expect(await opensAt(deps)).toBe("/agree");
    expect(await readReturn(p.kv)).toBe(PLAN);
    cleanup();
    await tick(deps);
    expect(router.push.mock.calls).toEqual([[PLAN]]);
  });

  it("a link while the app runs: it waits on the terms step, and leads there from any other page", async () => {
    const p = await signedIn(true);
    for (const [on, goes] of [["/agree", null], ["/tonight", "/agree"]] as const) {
      at.path = on;
      render(wrap(p.deps, <Root />));
      expect(await redirectSystemPath({ path: `tonightly://${PLAN.slice(1)}`, initial: false })).toBe(goes);
      expect(await readReturn(p.kv)).toBe(PLAN);
      cleanup();
    }
  });

  it.each([["/tonight", true], [PLAN, true], ["/me", true], ["/agree", false], ["/code", false], ["/settings", false], ["/", false]])("on %s is brought back: %s", async (path, back) => {
    at.path = path;
    const p = await signedIn(true);
    render(wrap(p.deps, <Root />));
    await quiet();
    expect(router.replace.mock.calls).toEqual(back ? [["/agree"]] : []);
  });

  it("is not sent round in a circle by a phone that keeps nothing new", async () => {
    const p = await signedIn(true);
    vi.spyOn(p.kv, "set").mockRejectedValue(new Error("full"));
    vi.spyOn(p.kv, "remove").mockRejectedValue(new Error("full"));
    await tick(p.deps);
    expect(p.api.terms()).toEqual([RECORD]);
    render(wrap(p.deps, <Root />));
    await quiet();
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe("the note", () => {
  it("is kept before the app sees the sign-in", async () => {
    const p = await signedIn(true);
    await p.deps.session.signOut();
    const order: string[] = [];
    const set = p.kv.set.bind(p.kv);
    vi.spyOn(p.kv, "set").mockImplementation(async (k, v) => { order.push(k); return set(k, v); });
    p.deps.session.subscribe(() => order.push("seen"));
    await p.deps.session.startPhone(p.api.phone);
    await p.deps.session.verifyPhone(p.api.phone, "123456");
    expect(order.indexOf(termsKey(p.id))).toBeGreaterThanOrEqual(0);
    expect(order.indexOf(termsKey(p.id))).toBeLessThan(order.indexOf("seen"));
  });

  it("goes at sign-out, and stands for one account only", async () => {
    const p = await signedIn(true);
    await p.deps.session.signOut();
    expect(await p.kv.get(termsKey(p.id))).toBeNull();
    const q = await signedIn(undefined);
    await q.kv.set(termsKey("somebody-else"), JSON.stringify({ note: "ask" }));
    expect(await opensAt(await open(q.api, q.kv))).toBe("/tonight");
  });
});

describe("nobody else is asked", () => {
  it.each([["with a record", false], ["with an API that says nothing", undefined]])("somebody %s", async (_who, says) => {
    const p = await signedIn(says);
    render(wrap(p.deps, <Root />));
    await quiet();
    expect(router.replace).not.toHaveBeenCalled();
    cleanup();
    expect(await opensAt(await open(p.api, p.kv))).toBe("/tonight");
  });

  it("somebody signed in from before the note goes on as before", async () => {
    const p = await signedIn(true);
    await p.kv.remove(termsKey(p.id));
    expect(await opensAt(await open(p.api, p.kv))).toBe("/tonight");
  });

  it("an account waiting to be deleted goes to Keep my account first; one with no name to the name step", async () => {
    const gone = await signedIn(true, { deleteAt: "2030-01-05T09:00:00.000Z" });
    expect(await opensAt(await open(gone.api, gone.kv))).toBe("/settings?page=delete");
    cleanup();
    const unnamed = await signedIn(true, { firstName: undefined });
    expect(await opensAt(await open(unnamed.api, unnamed.kv))).toBe("/name");
  });
});
