/**
 * Small findings of the walk through the first open and sign-up (pwalk8): the headline face, where "change it
 * later" points, opening again after closing half-way, a save that did not move, and a code asked for twice.
 * Made-up people, the fake API.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { KeptPlan } from "@tonightly/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Gate } from "@/src/shell/Gate";
import { accountKeys } from "@/src/shell/prefs";
import { BRAND_FONT } from "@/src/shell/AppTheme";
import { router, searchParams } from "@/src/shell/__tests__/setup";
import { PHONE_SAVES_KEY, readPhoneSaves, togglePhoneSave } from "../phoneKept";
import { keepPhonePlan } from "../phonePlans";
import { CodeScreen } from "../screens/Code";
import { MovedScreen } from "../screens/Moved";
import { NeedsScreen } from "../screens/Needs";
import { PhoneScreen } from "../screens/Phone";
import { TasteScreen } from "../screens/Taste";
import { WelcomeScreen } from "../screens/Welcome";
import { harness } from "./harness";

type H = Awaited<ReturnType<typeof harness>>;
const PLACE = "0b8c6f6e-1111-4222-8333-444455556666";

const byTestId = (id: string) => screen.getByTestId(id);
const redirected = async () => (await screen.findByText(/^redirect:/)).textContent!.slice("redirect:".length);
const userId = (h: H) => {
  const s = h.deps.session.getState();
  if (s.status !== "signedIn") throw new Error("signed out");
  return s.user.id;
};
const sent = (h: H, path: string, method: string) => h.api.calls.filter((c) => c.path === path && c.method === method);

beforeEach(() => {
  vi.clearAllMocks();
  router.canGoBack.mockImplementation(() => true);
  for (const k of Object.keys(searchParams)) delete searchParams[k];
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the big headlines", () => {
  // The app carries the brand's one letter (shell/RootLayout.tsx): under its own loaded name, never the bare "Figtree" that
  // a browser would draw as a Times-like face.
  it("on Welcome is drawn in the brand's letter", async () => {
    // Opened first: no page under it, so the headline is there.
    router.canGoBack.mockImplementation(() => false);
    const h = await harness({ signedIn: false });
    render(h.wrap(<WelcomeScreen />));
    expect(getComputedStyle(screen.getByText("Everyone's in.")).fontFamily).toBe(BRAND_FONT);
  });

  it("on the last sign-up page is drawn in the brand's letter", async () => {
    const h = await harness({ firstName: "Amani" });
    render(h.wrap(<MovedScreen />));
    expect(getComputedStyle(screen.getByText("You're set, Amani.")).fontFamily).toBe(BRAND_FONT);
  });
});

it("the taste page says where in Me the picks are changed", async () => {
  const h = await harness({ firstName: "Amani" });
  render(h.wrap(<TasteScreen />));
  expect(screen.getByText("Pick a few. Change it any time in Me, Interests.")).toBeTruthy();
});

describe("sign-up closed half-way", () => {
  /** A new account part-way through, with picks already kept on the phone. */
  async function partWay() {
    const h = await harness({ firstName: "Amani" });
    await h.deps.prefs.setOnboardingPending(userId(h));
    await h.kv.set(accountKeys.onboardingDraft(userId(h)), JSON.stringify({ tastes: ["food"], budget: "1000_2000" }));
    return h;
  }
  const kept = async (h: H) => JSON.parse((await h.kv.get(accountKeys.onboardingDraft(userId(h)))) ?? "{}") as { step?: string; tastes?: string[]; budget?: string };
  async function reopen(h: H) {
    cleanup();
    render(h.wrap(<Gate />));
    return redirected();
  }

  it("opens at the food needs again, not at the taste pick, and keeps the picks", async () => {
    const h = await partWay();
    render(h.wrap(<NeedsScreen />));
    await waitFor(async () => expect((await kept(h)).step).toBe("limits"));
    expect(await kept(h)).toMatchObject({ tastes: ["food"], budget: "1000_2000" });
    // What the phone keeps never names food needs.
    expect(await h.kv.get(accountKeys.onboardingDraft(userId(h)))).not.toMatch(/needs/i);
    expect(await reopen(h)).toBe("/needs");
  });

  it("opens at the last page again, and at the taste pick after going back to it", async () => {
    const h = await partWay();
    render(h.wrap(<MovedScreen />));
    await waitFor(async () => expect((await kept(h)).step).toBe("moved"));
    expect(await reopen(h)).toBe("/moved");

    cleanup();
    render(h.wrap(<TasteScreen />));
    await waitFor(async () => expect((await kept(h)).step).toBe("taste"));
    expect(await reopen(h)).toBe("/taste");
  });
});

describe("a save that did not move", () => {
  it("is tried again when the app is next opened, only for an account that has finished its name", async () => {
    const unnamed = await harness();
    await togglePhoneSave(unnamed.kv, { placeId: PLACE }, "Leaf Garden");
    render(unnamed.wrap(<Gate />));
    expect(await redirected()).toBe("/name");
    expect(sent(unnamed, "/me/saves", "PUT")).toHaveLength(0);
    cleanup();

    const h = await harness({ firstName: "Amani" });
    await togglePhoneSave(h.kv, { placeId: PLACE }, "Leaf Garden");
    render(h.wrap(<Gate />));
    expect(await redirected()).toBe("/tonight");
    await waitFor(async () => expect(await readPhoneSaves(h.kv)).toEqual([]));
    expect(sent(h, "/me/saves", "PUT").map((c) => c.body)).toEqual([{ placeId: PLACE }]);
  });
});

describe("\"You're set\", opened again", () => {
  const READY = "Your account is ready.";
  const ALL = "Your account is ready. Saves and plans now go with you to any phone.";
  const plan = (over: Partial<KeptPlan> = {}): KeptPlan => {
    const start = new Date(Date.now() + 5 * 86_400_000);
    return {
      id: "k-1111",
      title: "Made-up Friday",
      occasion: "dinner",
      mode: "open",
      tillyPicks: true,
      planDate: start.toISOString().slice(0, 10),
      window: { start: start.toISOString(), end: new Date(start.getTime() + 3 * 3_600_000).toISOString() },
      cards: [],
      savedAt: new Date().toISOString(),
      ...over,
    };
  };
  const open = async (put: (h: H) => Promise<unknown>) => {
    const h = await harness({ firstName: "Amani" });
    await put(h);
    render(h.wrap(<MovedScreen />));
    return h;
  };
  /** The one line under the headline, and no claim that everything goes along. */
  async function onlyReady(line: string) {
    expect(await screen.findByText(line)).toBeTruthy();
    expect(screen.getByText(READY)).toBeTruthy();
    expect(screen.queryByText(ALL)).toBeNull();
  }

  it("says a plan is still on this phone", async () => {
    await open((h) => keepPhonePlan(h.kv, plan()));
    await onlyReady("1 plan didn't move. It is still on this phone.");
  });

  it("says it could not check a plan that was sent and never answered", async () => {
    await open((h) => keepPhonePlan(h.kv, plan({ sentAt: new Date().toISOString() })));
    await onlyReady("We couldn't check that 1 plan moved. It is still on this phone.");
  });

  it("says a save is still on this phone", async () => {
    await open((h) => togglePhoneSave(h.kv, { placeId: PLACE }, "Leaf Garden"));
    await onlyReady("1 save didn't move. It is still on this phone.");
  });

  it("says both are still on this phone", async () => {
    await open(async (h) => {
      await keepPhonePlan(h.kv, plan());
      await togglePhoneSave(h.kv, { placeId: PLACE }, "Leaf Garden");
    });
    await onlyReady("1 plan and 1 save didn't move. They are still on this phone.");
  });

  it("says nothing of saves or plans while it looks, and all go along once it finds nothing", async () => {
    const h = await harness({ firstName: "Amani" });
    let answer = () => {};
    const gate = new Promise<void>((r) => (answer = r));
    const get = h.kv.get;
    h.kv.get = async (key) => {
      if (key === PHONE_SAVES_KEY) await gate;
      return get(key);
    };
    render(h.wrap(<MovedScreen />));
    expect(screen.getByText(READY)).toBeTruthy();
    expect(screen.queryByText(/on this phone|plans now go/)).toBeNull();
    answer();
    expect(await screen.findByText(ALL)).toBeTruthy();
    expect(screen.queryByTestId("not-moved")).toBeNull();
  });

  it("says only that the account is ready when the look fails", async () => {
    const h = await harness({ firstName: "Amani" });
    const get = h.kv.get;
    const failed = vi.fn();
    h.kv.get = async (key) => {
      if (key !== PHONE_SAVES_KEY) return get(key);
      failed();
      throw new Error("made-up: the store is shut");
    };
    render(h.wrap(<MovedScreen />));
    await waitFor(() => expect(failed).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.getByText(READY)).toBeTruthy();
    expect(screen.queryByText(ALL)).toBeNull();
    expect(screen.queryByTestId("not-moved")).toBeNull();
  });

  it("waits for the saves being tried again at this opening before it counts them", async () => {
    const h = await harness({ firstName: "Amani" });
    await h.deps.prefs.setOnboardingPending(userId(h));
    await togglePhoneSave(h.kv, { placeId: PLACE }, "Leaf Garden");
    let answer = () => {};
    const gate = new Promise<void>((r) => (answer = r));
    const call = h.deps.api.call.bind(h.deps.api);
    vi.spyOn(h.deps.api, "call").mockImplementation((async (route: string, o: never) => {
      if (route === "createSave") await gate;
      return call(route as never, o);
    }) as never);
    render(h.wrap(<Gate />));
    await redirected();
    cleanup();
    render(h.wrap(<MovedScreen />));
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByText(/on this phone/)).toBeNull();
    answer();
    expect(await screen.findByText(ALL)).toBeTruthy();
    expect(screen.queryByTestId("not-moved")).toBeNull();
  });
});

describe("a code that is used up", () => {
  const WRONG = "That code isn't right or has run out. Check the SMS, or ask for a new one.";
  /** The number screen, then the code screen it opens, over the same answers. */
  function Both({ at }: { at: "number" | "code" }) {
    return at === "number" ? <PhoneScreen /> : <CodeScreen />;
  }
  async function toCode() {
    const h = await harness({ signedIn: false });
    const page = render(h.wrap(<Both at="number" />));
    const show = (at: "number" | "code") => page.rerender(h.wrap(<Both at={at} />));
    fireEvent.change(byTestId("phone-input"), { target: { value: h.api.phone.slice(4) } });
    fireEvent.click(byTestId("terms-agree"));
    fireEvent.click(byTestId("send-code"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/code"));
    show("code");
    return { h, show };
  }
  async function wrong(h: H, n: number, status = 400, code = "code_wrong") {
    h.api.failNext(status, code, WRONG);
    fireEvent.change(byTestId("code-input"), { target: { value: `00000${n}` } });
    await waitFor(() => expect(h.api.callsTo("/auth/otp/verify")).toHaveLength(n));
    await screen.findByTestId("code-error-text");
  }
  /** Change, then Send code with the same number, inside the wait: the API refuses. */
  function askAgain(h: H, show: (at: "number" | "code") => void) {
    show("number");
    vi.mocked(router.push).mockClear();
    h.api.failNext(429, "rate_limited", "Too many tries. Wait a little and try again.");
    fireEvent.change(byTestId("phone-input"), { target: { value: h.api.phone.slice(4) } });
    fireEvent.click(byTestId("terms-agree"));
    fireEvent.click(byTestId("send-code"));
  }
  async function stays() {
    expect(await screen.findByText(/Too many tries/)).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  }

  it("after the fifth refusal is not offered again, and a newly sent one is", async () => {
    const { h, show } = await toCode();
    for (let n = 1; n <= 5; n += 1) await wrong(h, n);
    askAgain(h, show);
    await stays();

    // A new code from the code page, once the wait is over, is one that was just sent.
    show("code");
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 31_000);
    fireEvent.click(await screen.findByTestId("resend-code"));
    await waitFor(() => expect(h.api.callsTo("/auth/otp/start")).toHaveLength(3));
    askAgain(h, show);
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/code"));
  });

  it("when a check is refused for too many tries is not offered again", async () => {
    const { h, show } = await toCode();
    await wrong(h, 1, 429, "rate_limited");
    askAgain(h, show);
    await stays();
  });

  it("after four refusals is still the one just sent", async () => {
    const { h, show } = await toCode();
    for (let n = 1; n <= 4; n += 1) await wrong(h, n);
    askAgain(h, show);
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/code"));
  });
});

describe("a code asked for again at once", () => {
  async function ask(h: H) {
    fireEvent.change(byTestId("phone-input"), { target: { value: h.api.phone.slice(4) } });
    fireEvent.click(byTestId("terms-agree"));
    fireEvent.click(byTestId("send-code"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/code"));
    vi.mocked(router.push).mockClear();
  }
  const refuse = (h: H) => h.api.failNext(429, "rate_limited", "Too many tries. Wait a little and try again.");

  it("goes to the code page for the code just sent, and says so for another number or after the wait", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<PhoneScreen />));
    await ask(h);
    refuse(h);
    fireEvent.click(byTestId("send-code"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/code"));
    expect(screen.queryByText(/Too many tries/)).toBeNull();
    vi.mocked(router.push).mockClear();

    // The wait is over: the refusal is some other limit, and no newer code is out.
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 31_000);
    refuse(h);
    fireEvent.click(byTestId("send-code"));
    expect(await screen.findByText(/Too many tries/)).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
    vi.restoreAllMocks();

    fireEvent.change(byTestId("phone-input"), { target: { value: "712 000 111" } });
    fireEvent.click(byTestId("terms-agree"));
    refuse(h);
    fireEvent.click(byTestId("send-code"));
    expect(await screen.findByText(/Too many tries/)).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });
});
