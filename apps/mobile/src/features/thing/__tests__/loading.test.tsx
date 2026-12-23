// pfp4 M9-03: a thing to do loads as the shape of its page, not one spinner. Made-up data.
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { THING } from "../../plan/__tests__/fakePlanApi";
import { planHarness } from "../../plan/__tests__/harness";
import { ThingScreen } from "../ThingScreen";

vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => ({ activityId: THING.id }), useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]), usePathname: () => "/", Stack: Object.assign(() => null, { Screen: () => null }) };
});

afterEach(() => cleanup());

describe("a thing to do, loading", () => {
  it("shows the page's shape under Back, then the page", async () => {
    const h = await planHarness();
    const real = h.client.call.bind(h.client);
    let go: () => void = () => {};
    vi.spyOn(h.client, "call").mockImplementation(((name: string, ...rest: unknown[]) => {
      if (name !== "getActivity") return (real as (...a: unknown[]) => Promise<unknown>)(name, ...rest);
      return new Promise((res, rej) => { go = () => (real as (...a: unknown[]) => Promise<unknown>)(name, ...rest).then(res, rej); });
    }) as never);
    render(h.wrap(<ThingScreen />));
    expect(screen.getByRole("progressbar", { name: "Loading" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
    await act(async () => go());
    await screen.findByTestId("thing");
    expect(screen.queryByRole("progressbar", { name: "Loading" })).toBeNull();
  });
});
