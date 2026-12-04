import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CREW_ID } from "@/src/features/plan/__tests__/fakePlanApi";
import { planHarness } from "@/src/features/plan/__tests__/harness";
import { CrewScreen } from "../CrewScreen";
import { FIXTURE_REPLY } from "../fixture";
import { CrewIdeasPortProvider, type CrewIdeasPort } from "../port";

// The group line is switched off in the app. Here the switch is forced on, to prove what the line would say
// and that it still names no person and no reason.
vi.mock("../shared", async (orig) => {
  const real = await orig<typeof import("../shared")>();
  return { ...real, sharedIdeas: (reply: Parameters<typeof real.sharedIdeas>[0], o: Parameters<typeof real.sharedIdeas>[1]) => real.sharedIdeas(reply, { ...o, leftOutOn: true }) };
});
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => ({ crewId: CREW_ID }), useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]), usePathname: () => "/", Stack: Object.assign(() => null, { Screen: () => null }) };
});

afterEach(() => cleanup());

describe("the left-out line, switch forced on", () => {
  it("draws 'N left out for the group's settings' under the cards, from one number, and nothing about who or why", async () => {
    const port: CrewIdeasPort = { ideas: async () => ({ ...FIXTURE_REPLY, leftOutForGroup: 4, leftOut: { diet: 3, age: 1 } }) };
    const h = await planHarness();
    render(h.wrap(<CrewIdeasPortProvider port={port}><CrewScreen /></CrewIdeasPortProvider>));
    await waitFor(() => expect(screen.getByTestId("crew-ideas-left-out")).toBeTruthy());
    expect(screen.getByTestId("crew-ideas-left-out").textContent).toBe("4 left out for the group's settings");
    expect(screen.getByTestId("crew-ideas").textContent).not.toMatch(/diet|age\b|allerg/i);
  });

  it("draws no line when the reply has no group number", async () => {
    const port: CrewIdeasPort = { ideas: async () => ({ ...FIXTURE_REPLY, leftOut: { diet: 3 } }) };
    const h = await planHarness();
    render(h.wrap(<CrewIdeasPortProvider port={port}><CrewScreen /></CrewIdeasPortProvider>));
    await waitFor(() => expect(screen.getByTestId("crew-ideas").textContent).toContain("Lantern House"));
    expect(screen.queryByTestId("crew-ideas-left-out")).toBeNull();
  });
});
