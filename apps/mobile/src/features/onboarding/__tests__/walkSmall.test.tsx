/**
 * Small findings of the walk through the first open and sign-up (pwalk8): the headline face, where "change it
 * later" points, opening again after closing half-way, a save that did not move, and a code asked for twice.
 * Made-up people, the fake API.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Gate } from "@/src/shell/Gate";
import { accountKeys } from "@/src/shell/prefs";
import { router, searchParams } from "@/src/shell/__tests__/setup";
import { readPhoneSaves, togglePhoneSave } from "../phoneKept";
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
  // Figtree, the kit's display face, is not in the app: a browser draws a Times-like face in its place.
  it("on Welcome is drawn in the phone's own face", async () => {
    // Opened first: no page under it, so the headline is there.
    router.canGoBack.mockImplementation(() => false);
    const h = await harness({ signedIn: false });
    render(h.wrap(<WelcomeScreen />));
    expect(getComputedStyle(screen.getByText("Everyone's in.")).fontFamily).not.toContain("Figtree");
  });

  it("on the last sign-up page is drawn in the phone's own face", async () => {
    const h = await harness({ firstName: "Amani" });
    render(h.wrap(<MovedScreen />));
    expect(getComputedStyle(screen.getByText("You're set, Amani.")).fontFamily).not.toContain("Figtree");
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
