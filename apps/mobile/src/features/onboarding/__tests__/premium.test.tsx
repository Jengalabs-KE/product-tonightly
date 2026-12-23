/**
 * Premium feel, group P8, the onboarding half: M3-03 (Reduce Motion fades the steps), M3-17 (a selection tick on the
 * choice tiles) and M8-07 (first open holds at most 600 ms and hands over with one fade).
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { HapticsProvider, ReduceMotionProvider, type HapticKind } from "@tonightly/ui-native/v2";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { OnboardingLayout } from "../Layout";
import { AllergenTile, Checkbox, ChoiceCard } from "../parts";
import { FIRST_OPEN_MS, FirstOpenScreen } from "../screens/FirstOpen";
import { TasteTile } from "../v3";
import { harness } from "./harness";

type Options = { animation?: string; animationDuration?: number; presentation?: string };
const stack = vi.hoisted(() => ({ all: {} as Options, screens: {} as Record<string, Options | undefined> }));
vi.mock("expo-router", async () => {
  const s = await import("@/src/shell/__tests__/setup");
  const Stack = Object.assign(
    ({ screenOptions, children }: { screenOptions: Options; children: ReactNode }) => {
      stack.all = screenOptions;
      return <>{children}</>;
    },
    { Screen: ({ name, options }: { name: string; options?: Options }) => { stack.screens[name] = options; return null; } },
  );
  return { router: s.router, useRouter: () => s.router, useLocalSearchParams: () => s.searchParams, usePathname: () => "/", Redirect: () => null, Stack };
});

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("M3-03: the steps obey Reduce Motion", () => {
  it("slide from the right with motion on", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<OnboardingLayout />));
    expect(stack.all.animation).toBe("slide_from_right");
  });

  it("fade over 150 ms under Reduce Motion, the food consent sheet too", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<ReduceMotionProvider on><OnboardingLayout /></ReduceMotionProvider>));
    expect(stack.all).toMatchObject({ animation: "fade", animationDuration: 150 });
    // No step of its own asks for a slide back.
    for (const o of Object.values(stack.screens)) expect(o?.animation ?? "fade").toBe("fade");
  });
});

describe("M8-07: first open", () => {
  it("goes on at 600 ms, and welcome arrives with a fade", async () => {
    expect(FIRST_OPEN_MS).toBeLessThanOrEqual(600);
    const h = await harness({ signedIn: false });
    render(h.wrap(<OnboardingLayout />));
    expect(stack.screens.welcome).toEqual({ animation: "fade" });
    cleanup();

    vi.useFakeTimers();
    render(h.wrap(<FirstOpenScreen />));
    act(() => void vi.advanceTimersByTime(FIRST_OPEN_MS - 1));
    expect(router.replace).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    expect(router.replace).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith("/welcome");
  });

  it("a tap goes on at once", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<FirstOpenScreen />));
    fireEvent.click(screen.getByTestId("first-open"));
    expect(router.replace).toHaveBeenCalledWith("/welcome");
  });
});

describe("M3-17: choosing gives a selection tick", () => {
  const draw = async (ui: ReactNode) => {
    const felt: HapticKind[] = [];
    const h = await harness({ signedIn: false });
    render(h.wrap(<HapticsProvider engine={(k) => felt.push(k)}>{ui}</HapticsProvider>));
    return felt;
  };

  it("on a taste tile, an allergen tile, a choice card and the tick box", async () => {
    const onPress = vi.fn();
    const felt = await draw(
      <>
        <TasteTile label="Rooftops" icon="sparkle" selected={false} onPress={onPress} testID="taste" />
        <AllergenTile label="Nuts" selected={false} onPress={onPress} />
        <ChoiceCard title="Planner" detail="I set it up" icon="sparkle" tone="primary" selected={false} onPress={onPress} testID="choice" />
        <Checkbox checked={false} onChange={onPress} label="I agree" testID="box" />
      </>,
    );
    for (const id of ["taste", "allergen-Nuts", "choice", "box"]) fireEvent.click(screen.getByTestId(id));
    expect(felt).toEqual(["selection", "selection", "selection", "selection"]);
    expect(onPress).toHaveBeenCalledTimes(4);
  });

  it("not on a choice that is already made", async () => {
    const felt = await draw(<ChoiceCard title="Planner" detail="I set it up" icon="sparkle" tone="primary" selected onPress={vi.fn()} testID="choice" />);
    fireEvent.click(screen.getByTestId("choice"));
    expect(felt).toEqual([]);
  });
});
