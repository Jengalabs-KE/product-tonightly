/** The Takes feed's older pages: coming back to the screen, and a reaction given while more load. Made-up Takes only. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { b17Harness } from "../../me/__tests__/harness";
import { TakesFeed } from "../Feed";

// The screen's "come back into view" runs, kept so a test can show the screen again.
const onFocus = vi.hoisted(() => new Set<() => void>());
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router } = await import("@/src/shell/__tests__/setup");
  return {
    router,
    useRouter: () => router,
    useLocalSearchParams: () => ({}),
    useFocusEffect: (fn: () => void) => React.useEffect(() => {
      fn();
      onFocus.add(fn);
      return () => void onFocus.delete(fn);
    }, [fn]),
    usePathname: () => "/",
  };
});

vi.setConfig({ testTimeout: 30_000 });
beforeEach(() => onFocus.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const T = (n: number) => `aaaaaaaa-0000-4000-8000-00000000000${n}`;
const card = (n: number) => screen.queryByTestId(`takes-card-${T(n)}`);
const more = () => fireEvent.click(screen.getByText("More Takes"));
const comeBack = () => act(async () => {
  for (const f of [...onFocus]) f();
  await new Promise((r) => setTimeout(r, 100));
});

/** Three pages of one Take each. `hold` keeps the next answer for a page, or for a reaction, waiting until let go. */
async function setup() {
  const h = await b17Harness();
  h.world.seenScript = [[["take", T(1)]], [["take", T(2)]], [["take", T(3)]]];
  const next = globalThis.fetch;
  const gates = new Map<string, Promise<void>>();
  vi.stubGlobal("fetch", (async (url: string, init?: RequestInit) => {
    const u = new URL(url, "http://api.test");
    if (u.pathname.endsWith("/me/seen")) await gates.get(`page ${u.searchParams.get("page") ?? 0}`);
    if (u.pathname.includes("/reactions/")) return new Response(JSON.stringify({ counts: { yummy: 3 }, mine: ["yummy"] }), { status: 200, headers: { "content-type": "application/json" } });
    return next(url, init);
  }) as typeof fetch);
  const hold = (what: string) => {
    let go = () => {};
    gates.set(what, new Promise<void>((r) => (go = r)));
    return () => act(async () => {
      gates.delete(what);
      go();
      await new Promise((r) => setTimeout(r, 100));
    });
  };
  render(h.wrap(<TakesFeed />));
  await screen.findByTestId(`takes-card-${T(1)}`);
  return { h, hold };
}

describe("older friends' Takes", () => {
  it("stay when the screen comes back into view, read again from the top", async () => {
    const { h } = await setup();
    more();
    await screen.findByTestId(`takes-card-${T(2)}`);
    h.world.calls.length = 0;
    await comeBack();
    expect(card(1)).toBeTruthy();
    expect(card(2)).toBeTruthy();
    expect(card(3)).toBeNull();
    expect(h.world.callsTo("GET", "/me/seen")).toHaveLength(2);
  });

  it("stay when the screen comes back while the next page is still on its way", async () => {
    const { hold } = await setup();
    const letPage = hold("page 1");
    more();
    await comeBack();
    await letPage();
    await waitFor(() => expect(card(2)).toBeTruthy());
    expect(card(1)).toBeTruthy();
  });

  it("keep a reaction given while they load", async () => {
    const { hold } = await setup();
    const letPage = hold("page 1");
    more();
    const yummy = () => within(card(1)!).getByRole("button", { name: /Yummy/ });
    await act(async () => {
      fireEvent.click(yummy());
      await new Promise((r) => setTimeout(r, 100));
    });
    expect(yummy().textContent).toContain("3");
    await letPage();
    await waitFor(() => expect(card(2)).toBeTruthy());
    expect(yummy().textContent).toContain("3");
    expect(yummy().getAttribute("aria-selected")).toBe("true");
  });
});
