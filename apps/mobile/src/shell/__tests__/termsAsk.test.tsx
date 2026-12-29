// The app asks the API once whether there is a record of the terms, before it asks the person or lets them through with
// nothing noted on the phone. The real services (bootShell) on the fake API. Made-up people.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OnboardingProvider } from "@/src/features/onboarding/Onboarding";
import { AgreeScreen } from "@/src/features/onboarding/screens/Agree";
import { readTerms, recordTerms, termsKey } from "@/src/features/onboarding/terms";
import { AppTheme } from "../AppTheme";
import { dropLink, noteLink, readReturn } from "../arrival";
import { TERMS_VERSION } from "../config";
import { Gate, useKeptAccountTerms, useTermsGate } from "../Gate";
import { memoryKv } from "../kv.web";
import { forgetPerson } from "../personMemory";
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
const READ = "GET /me/terms";
const OLD_COPY = JSON.stringify({ version: TERMS_VERSION, acceptedAt: "2026-12-08T09:00:00.000Z" });
type Api = ReturnType<typeof fakeApi>;
type Phone = { api: Api; kv: ReturnType<typeof memoryKv>; deps: ShellDeps; id: string };

/** The app is closed and opened again: nothing in memory is left. */
const open = (api: Api, kv: Phone["kv"], fetch = api.fetch) => {
  forgetPerson();
  return bootShell({ kv, fetch, baseUrl: "http://api.test" });
};
/** Signed in with a code from before the note: the phone holds `note`, or nothing. */
async function signedIn(note: string | null = null, over: Parameters<typeof fakeApi>[0] = {}): Promise<Phone> {
  const api = fakeApi({ newAccount: false, firstName: "Amani", termsRead: true, ...over });
  const kv = memoryKv();
  const deps = await open(api, kv);
  await deps.session.startPhone(api.phone);
  await deps.session.verifyPhone(api.phone, "123456");
  const id = deps.session.accountId()!;
  if (note) await kv.set(termsKey(id), note);
  return { api, kv, deps, id };
}
const ASK = JSON.stringify({ note: "ask" });
const noted = async (p: Phone) => JSON.parse((await p.kv.get(termsKey(p.id))) ?? "null") as unknown;
const wrap = (deps: ShellDeps, ui: React.ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    <AppTheme theme="light" fonts="system"><ShellProvider deps={deps}><OnboardingProvider>{ui}</OnboardingProvider></ShellProvider></AppTheme>
  </SafeAreaProvider>
);
function Root() {
  const asking = useTermsGate();
  useKeptAccountTerms();
  return asking ? "page covered" : null;
}
const landing = async (timeout = 1000) => (await waitFor(() => screen.getByText(/^redirect:/), { timeout })).textContent!.slice("redirect:".length);
const opensAt = async (deps: ShellDeps) => {
  render(wrap(deps, <Gate />));
  const to = await landing();
  cleanup();
  return to;
};
const quiet = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });

beforeEach(() => {
  at.path = "/tonight";
  dropLink();
  vi.clearAllMocks();
});
afterEach(cleanup);

describe("a phone with no note about the terms", () => {
  it.each([["nothing", null], ["a copy from an older build", OLD_COPY]])("that holds %s: a record is noted, nobody is asked, and the API is not asked again", async (_what, note) => {
    const p = await signedIn(note);
    p.api.agreeElsewhere();
    expect(await opensAt(await open(p.api, p.kv))).toBe("/tonight");
    expect(await noted(p)).toEqual({ note: "has" });
    expect(p.api.termsAsked()).toBe(1);
    expect(await opensAt(await open(p.api, p.kv))).toBe("/tonight");
    expect(p.api.termsAsked()).toBe(1);
    expect(p.api.callsTo("/me/terms")).toHaveLength(0);
  });

  it.each([["nothing", null], ["a copy from an older build", OLD_COPY]])("that holds %s: with no record the terms step comes, and only the tick is recorded", async (_what, note) => {
    const p = await signedIn(note);
    const deps = await open(p.api, p.kv);
    expect(await opensAt(deps)).toBe("/agree");
    expect(p.api.terms()).toEqual([]);
    expect(p.api.callsTo("/me/terms")).toHaveLength(0);
    render(wrap(deps, <AgreeScreen />));
    wired();
    fireEvent.click(screen.getByTestId("terms-agree"));
    wired();
    fireEvent.click(screen.getByTestId("next"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/tonight"));
    await waitFor(() => expect(p.api.terms()).toEqual([`terms_of_use ${TERMS_VERSION}`]));
    cleanup();
    expect(await opensAt(await open(p.api, p.kv))).toBe("/tonight");
    expect(p.api.termsAsked()).toBe(1);
  });

  it("a link that opens the app waits for the tick, or opens at once with a record", async () => {
    const p = await signedIn();
    noteLink(PLAN);
    expect(await opensAt(await open(p.api, p.kv))).toBe("/agree");
    expect(await readReturn(p.kv)).toBe(PLAN);
    const q = await signedIn();
    q.api.agreeElsewhere();
    noteLink(PLAN);
    expect(await opensAt(await open(q.api, q.kv))).toBe(PLAN);
  });

  it("a page reached without the start screen asks too, once for all pages", async () => {
    for (const record of [false, true]) {
      router.replace.mockClear();
      const p = await signedIn();
      if (record) p.api.agreeElsewhere();
      const deps = await open(p.api, p.kv);
      for (const path of ["/tonight", "/me"]) {
        at.path = path;
        render(wrap(deps, <Root />));
        await quiet();
        cleanup();
      }
      expect(router.replace.mock.calls).toEqual(record ? [] : [["/agree"], ["/agree"]]);
      expect(p.api.termsAsked()).toBe(1);
    }
  });

  it("with no name yet: a record is noted before the name step, so that step does not ask", async () => {
    const p = await signedIn(null, { firstName: undefined });
    p.api.agreeElsewhere();
    expect(await opensAt(await open(p.api, p.kv))).toBe("/name");
    expect(await noted(p)).toEqual({ note: "has" });
  });
});

describe("somebody who left the terms step here and agreed on another device", () => {
  it("is not asked again", async () => {
    const p = await signedIn(ASK);
    p.api.agreeElsewhere();
    expect(await opensAt(await open(p.api, p.kv))).toBe("/tonight");
    expect(await noted(p)).toEqual({ note: "has" });
  });

  it("is not asked again by a phone that keeps nothing new", async () => {
    const p = await signedIn(ASK);
    p.api.agreeElsewhere();
    const deps = await open(p.api, p.kv);
    const set = p.kv.set.bind(p.kv);
    vi.spyOn(p.kv, "set").mockImplementation(async (k, v) => { if (k === termsKey(p.id)) throw new Error("full"); return set(k, v); });
    expect(await opensAt(deps)).toBe("/tonight");
  });

  it("nor once an account that waited to be deleted is kept", async () => {
    for (const record of [true, false]) {
      router.push.mockClear();
      at.path = "/settings";
      const p = await signedIn(ASK, { deleteAt: "2030-01-05T09:00:00.000Z" });
      if (record) p.api.agreeElsewhere();
      render(wrap(p.deps, <Root />));
      await quiet();
      expect(p.api.termsAsked()).toBe(0);
      const s = p.deps.session.getState();
      if (s.status !== "signedIn") throw new Error("signed out");
      await act(() => p.deps.session.setUser({ ...s.user, deleteAt: null }));
      await quiet();
      expect(router.push.mock.calls).toEqual(record ? [] : [["/agree"]]);
      cleanup();
    }
  });
});

describe("no clear answer is neither a yes nor a no", () => {
  const broken = (api: Api, answer: () => Response): typeof fetch => (async (url: string, init?: RequestInit) =>
    String(url).endsWith("/me/terms") && (init?.method ?? "GET") === "GET" ? answer() : api.fetch(url, init)) as typeof fetch;
  const says = (status: number, body: unknown) => () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const FAILS: [string, () => Response][] = [
    ["an API from before", says(404, { error: { code: "not_found", message: "No." } })],
    ["an API that is down", says(503, { error: { code: "unavailable", message: "Try again." } })],
    ["a refusal", says(403, { error: { code: "forbidden", message: "No." } })],
    ["no connection", () => { throw new TypeError("Network request failed"); }],
    ["an answer that is not ours", says(200, { hello: "sign in to the wifi" })],
  ];

  it.each(FAILS)("%s: on as before, nothing is noted or recorded, and the next opening asks again", async (_what, answer) => {
    const p = await signedIn();
    expect(await opensAt(await open(p.api, p.kv, broken(p.api, answer)))).toBe("/tonight");
    expect(await noted(p)).toBeNull();
    expect(p.api.terms()).toEqual([]);
    expect(p.deps.session.accountId()).toBe(p.id);
    expect(await opensAt(await open(p.api, p.kv))).toBe("/agree");
  });

  it.each(FAILS)("%s, for somebody who left the terms step here: asked, as before", async (_what, answer) => {
    const p = await signedIn(ASK);
    expect(await opensAt(await open(p.api, p.kv, broken(p.api, answer)))).toBe("/agree");
    expect(await noted(p)).toEqual({ note: "ask" });
  });

  it.each([[false, "/agree"], [true, "/tonight"]])("a slow answer holds nobody up for long; it is noted when it comes and counts from the next opening (a record: %s)", async (record, next) => {
    const p = await signedIn();
    if (record) p.api.agreeElsewhere();
    const answer = p.api.hold(READ);
    const deps = await open(p.api, p.kv);
    render(wrap(deps, <Gate />));
    expect(await landing(6000)).toBe("/tonight");
    cleanup();
    await act(async () => answer());
    render(wrap(deps, <Root />));
    await quiet();
    expect(router.replace).not.toHaveBeenCalled();
    expect(await noted(p)).toEqual({ note: record ? "has" : "ask" });
    // Another page of the same opening does not ask either.
    cleanup();
    at.path = "/me";
    render(wrap(deps, <Root />));
    await quiet();
    expect(router.replace).not.toHaveBeenCalled();
    cleanup();
    // The next opening does, also when every answer is slow or none comes.
    const down = broken(p.api, () => { throw new TypeError("Network request failed"); });
    expect(await opensAt(await open(p.api, p.kv, down))).toBe(next);
    expect(p.api.terms()).toEqual(record ? [`terms_of_use ${TERMS_VERSION}`] : []);
  }, 15_000);
});

describe("a page that opens without the start screen", () => {
  const covered = () => screen.queryByText("page covered") !== null;

  it.each([["nothing", null], ["that the terms step was left", ASK]])("is covered while the API is asked, by a phone that holds %s", async (_what, note) => {
    for (const record of [false, true]) {
      router.replace.mockClear();
      const p = await signedIn(note);
      if (record) p.api.agreeElsewhere();
      const deps = await open(p.api, p.kv);
      const answer = p.api.hold(READ);
      render(wrap(deps, <Root />));
      await waitFor(() => expect(covered()).toBe(true));
      expect(router.replace).not.toHaveBeenCalled();
      await act(async () => answer());
      await quiet();
      expect(covered()).toBe(false);
      expect(router.replace.mock.calls).toEqual(record ? [] : [["/agree"]]);
      cleanup();
    }
  });

  it("is free again when no answer comes in time", async () => {
    const p = await signedIn();
    const deps = await open(p.api, p.kv);
    p.api.hold(READ);
    render(wrap(deps, <Root />));
    await waitFor(() => expect(covered()).toBe(true));
    await waitFor(() => expect(covered()).toBe(false), { timeout: 6000 });
    expect(router.replace).not.toHaveBeenCalled();
  }, 15_000);

  it("is not left covered when a sign-in ends while the phone reads its note, and the same person signs in again", async () => {
    // This API says at sign-in whether it has a record, so the second sign-in notes it and asks nothing more.
    const p = await signedIn(null, { askTerms: true });
    const deps = await open(p.api, p.kv);
    // The phone's next read of its note waits until the test lets it go.
    const get = p.kv.get.bind(p.kv);
    let letGo!: () => void;
    const held = new Promise<void>((r) => (letGo = r));
    let reading = false;
    vi.spyOn(p.kv, "get").mockImplementation(async (k) => {
      if (k === termsKey(p.id) && !reading) {
        reading = true;
        await held;
      }
      return get(k);
    });
    render(wrap(deps, <Root />));
    await waitFor(() => expect(reading).toBe(true));
    await act(() => deps.session.signOut());
    await act(async () => letGo());
    await quiet();
    p.api.agreeElsewhere();
    await act(async () => {
      await deps.session.startPhone(p.api.phone);
      await deps.session.verifyPhone(p.api.phone, "123456");
    });
    expect(deps.session.accountId()).toBe(p.id);
    await quiet();
    expect(covered()).toBe(false);
  });

  it("is not covered for somebody with a record, nor on the steps and pages that stay open", async () => {
    const p = await signedIn(JSON.stringify({ note: "has" }));
    render(wrap(await open(p.api, p.kv), <Root />));
    await quiet();
    expect(covered()).toBe(false);
    cleanup();
    const q = await signedIn();
    const deps = await open(q.api, q.kv);
    q.api.hold(READ);
    render(wrap(deps, <Gate />));
    await waitFor(() => expect(q.api.termsAsked()).toBe(1));
    for (const path of ["/", "/settings", "/agree"]) {
      at.path = path;
      const page = render(wrap(deps, <Root />));
      await quiet();
      expect([path, covered()]).toEqual([path, false]);
      page.unmount();
    }
  });
});

describe("the answer counts for the one who was signed in", () => {
  it("somebody else who signs in meanwhile gets their own", async () => {
    const p = await signedIn();
    p.api.agreeElsewhere();
    const deps = await open(p.api, p.kv);
    const answer = p.api.hold(READ);
    render(wrap(deps, <Root />));
    await waitFor(() => expect(p.api.termsAsked()).toBe(1));
    await act(() => deps.session.signOut());
    p.api.nextPerson();
    await act(async () => {
      await deps.session.startPhone(p.api.phone);
      await deps.session.verifyPhone(p.api.phone, "123456");
      const s = deps.session.getState();
      if (s.status === "signedIn") await deps.session.setUser({ ...s.user, firstName: "Wanjiru" });
    });
    const next = deps.session.accountId()!;
    expect(next).not.toBe(p.id);
    await act(async () => answer());
    await waitFor(() => expect(router.replace.mock.calls).toEqual([["/agree"]]));
    expect(p.api.termsAsked()).toBe(2);
    expect(JSON.parse((await p.kv.get(termsKey(next)))!)).toEqual({ note: "ask" });
    expect(await p.kv.get(termsKey(p.id))).toBeNull();
  });

  it("a tick made while the question is out stands", async () => {
    const p = await signedIn();
    const answer = p.api.hold(READ);
    render(wrap(p.deps, <Root />));
    await waitFor(() => expect(p.api.termsAsked()).toBe(1));
    await recordTerms(p.kv, p.id, { version: TERMS_VERSION, acceptedAt: "2026-12-29T09:00:00.000Z" });
    await act(async () => answer());
    await quiet();
    expect((await readTerms(p.kv, p.id))?.sent).toBe(false);
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe("the API is not asked", () => {
  it("for an account that waits to be deleted", async () => {
    const p = await signedIn(null, { deleteAt: "2030-01-05T09:00:00.000Z" });
    const deps = await open(p.api, p.kv);
    expect(await opensAt(deps)).toBe("/settings?page=delete");
    render(wrap(deps, <Root />));
    await quiet();
    expect(p.api.termsAsked()).toBe(0);
  });

  it.each([["has a record noted", JSON.stringify({ note: "has" })], ["ticked here", JSON.stringify({ version: TERMS_VERSION, acceptedAt: "2026-12-08T09:00:00.000Z", sent: true })]])("for somebody who %s, nor for somebody signed out", async (_who, note) => {
    const p = await signedIn(note);
    expect(await opensAt(await open(p.api, p.kv))).toBe("/tonight");
    const deps = await open(p.api, p.kv);
    await deps.session.signOut();
    expect(await opensAt(deps)).toBe("/tonight");
    expect(p.api.termsAsked()).toBe(0);
  });
});
