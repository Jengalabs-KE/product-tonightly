import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CREW_ID } from "@/src/features/plan/__tests__/fakePlanApi";
import { planHarness } from "@/src/features/plan/__tests__/harness";
import { router } from "@/src/shell/__tests__/setup";
import { CrewScreen } from "../CrewScreen";
import { TillyPicksForPlan } from "../CrewIdeas";
import { FIXTURE_CARDS, FIXTURE_REPLY, fixtureIdeas } from "../fixture";
import { CrewIdeasPortProvider, planIdeasRequest, unavailablePort, type CrewIdeasPort, type IdeasTarget } from "../port";
import type { PlanIdeasReply } from "../shared";

const env = vi.hoisted(() => ({ params: {} as Record<string, string> }));
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return {
    router: r,
    useRouter: () => r,
    useLocalSearchParams: () => env.params,
    useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]),
    usePathname: () => "/",
    Stack: Object.assign(() => null, { Screen: () => null }),
  };
});

vi.setConfig({ testTimeout: 20_000 });

beforeEach(() => {
  vi.clearAllMocks();
  env.params = { crewId: CREW_ID };
});
afterEach(() => cleanup());

const byId = (t: string) => screen.getByTestId(t);
const maybe = (t: string) => screen.queryByTestId(t);

/** The three personal things a bad reply could carry, and the member names the fake crew has. */
const PERSONAL_TEXT = ["Matches your love of rooftops", "Two friends are going", "12 minutes from you", "Fits the diet of one of you", "Nut-free for one member", "Wanjiru went"];

function hostile(names: string[]): PlanIdeasReply {
  return {
    window: { label: "Tonight, Sat 5 Dec, 17:00 to 05:00" },
    personalised: true,
    leftOut: { diet: 4, age: 2 },
    leftOutForGroup: 4,
    cards: FIXTURE_CARDS.slice(0, 3).map((c, i) => ({
      ...c,
      id: `bad-${i}`,
      title: `Venue ${i}`,
      reasons: [
        { code: "taste.matches", text: PERSONAL_TEXT[0] },
        { code: "friends.going", text: PERSONAL_TEXT[1] },
        { code: "distance.minutes", text: PERSONAL_TEXT[2] },
        { code: "diet.fits", text: PERSONAL_TEXT[3] },
        { code: "limit.allergy", text: PERSONAL_TEXT[4] },
        { code: "group.fits", text: `Takes groups of 6, ${names[0]} can eat there` },
        { code: "time.open_till", text: "Open till 23:00" },
        { code: "price.under_budget", text: "Under KES 2,000 a head" },
      ],
      social: { people: names.map((name) => ({ name })), text: `${names[0]} went` },
    })),
  };
}

function spyPort(reply: PlanIdeasReply | Error | "never"): CrewIdeasPort & { calls: IdeasTarget[] } {
  const calls: IdeasTarget[] = [];
  return {
    calls,
    ideas(target) {
      calls.push(target);
      if (reply === "never") return new Promise<PlanIdeasReply>(() => undefined);
      return reply instanceof Error ? Promise.reject(reply) : Promise.resolve(reply);
    },
  };
}

async function open(port: CrewIdeasPort) {
  const h = await planHarness();
  const view = render(h.wrap(<CrewIdeasPortProvider port={port}><CrewScreen /></CrewIdeasPortProvider>));
  return { h, view };
}

describe("the crew page", () => {
  it("normal: the crew, then 'Ideas for <crew>' with 3 cards, each with at most 2 shared reasons", async () => {
    await open(fixtureIdeas());
    await waitFor(() => expect(maybe("crew-ideas")).not.toBeNull());
    expect(byId("crew-page").textContent).toContain("Friday crew");
    expect(byId("crew-ideas").textContent).toContain("Ideas for Friday crew");
    expect(byId("crew-ideas").textContent).toContain("Picked to fit everyone in the crew.");
    await waitFor(() => expect(byId("crew-ideas").textContent).toContain("Lantern House"));
    const text = byId("crew-ideas").textContent!;
    for (const t of ["Lantern House", "Jazz in the Garden", "Ngong Hills sunset walk"]) expect(text).toContain(t);
    expect(text).not.toContain("Kiko's Kitchen");
    expect(text).toContain("Open till 23:00");
    expect(text).toContain("Takes groups of 6");
    // The third reason of the first card is not drawn: two at most.
    expect(text).not.toContain("Under KES 2,000 a head, ");
  });

  it("asks for ideas for this crew once, with no person in the ask", async () => {
    const port = spyPort(FIXTURE_REPLY);
    await open(port);
    await waitFor(() => expect(byId("crew-ideas").textContent).toContain("Lantern House"));
    expect(port.calls).toEqual([{ crewId: CREW_ID }]);
    // The request a live port sends is `for: plan`, and carries nothing about a person.
    expect(planIdeasRequest("plan-1")).toEqual({ window: "tonight", for: { plan: "plan-1" }, limit: 3, source: "plan" });
  });

  it("the Tilly button is in the nav bar, one only, and it opens Tilly", async () => {
    await open(fixtureIdeas());
    await waitFor(() => expect(maybe("crew-ideas")).not.toBeNull());
    const buttons = screen.getAllByRole("button", { name: "Ask Tilly" });
    expect(buttons).toHaveLength(1);
    expect(byId("screen-header").contains(buttons[0]!)).toBe(true);
    fireEvent.click(buttons[0]!);
    await waitFor(() => expect(screen.getByText("What's on now near me")).toBeTruthy());
  });

  it("no personal reason, no member name and no limit word reaches the screen, whatever the reply holds", async () => {
    const h = await planHarness();
    const { crew } = await h.client.call("getCrew", { params: { crewId: CREW_ID } });
    const names = crew.members.map((m) => m.firstName!).filter(Boolean);
    expect(names.length).toBeGreaterThanOrEqual(2);
    render(h.wrap(<CrewIdeasPortProvider port={spyPort(hostile(names))}><CrewScreen /></CrewIdeasPortProvider>));
    await waitFor(() => expect(byId("crew-ideas").textContent).toContain("Venue 0"));
    const shelf = byId("crew-ideas").textContent!;
    const html = byId("crew-ideas").innerHTML;
    for (const t of PERSONAL_TEXT) expect(shelf).not.toContain(t);
    for (const code of ["taste.", "friends.", "distance.minutes", "diet.fits", "limit.allergy"]) expect(html).not.toContain(code);
    for (const n of names) expect(shelf).not.toContain(n);
    expect(shelf).not.toMatch(/allerg|diet|halal|vegan|nut-free|gluten/i);
    // The server's counts are never drawn, and the switched-off group line is not either.
    expect(shelf).not.toMatch(/left out/i);
    expect(maybe("crew-ideas-left-out")).toBeNull();
    // Public reasons still show, and the card has at most two.
    expect(shelf).toContain("Open till 23:00");
    expect(shelf).toContain("Under KES 2,000 a head");
  });

  it("loading: three skeleton cards and no ideas yet", async () => {
    await open(spyPort("never"));
    await waitFor(() => expect(maybe("crew-ideas-loading")).not.toBeNull());
    expect(byId("crew-ideas-loading").getAttribute("aria-busy")).toBe("true");
    expect(byId("crew-ideas").textContent).not.toContain("Lantern House");
  });

  it("empty: says nothing fits and shows the reply's sentence", async () => {
    await open(fixtureIdeas("empty"));
    await waitFor(() => expect(maybe("crew-ideas-empty")).not.toBeNull());
    expect(byId("crew-ideas-empty").textContent).toContain("No ideas for this time");
    expect(byId("crew-ideas-empty").textContent).toContain("Nothing fits the whole crew tonight. Try tomorrow.");
  });

  it("error: says so and Try again asks again", async () => {
    let fail = true;
    const port: CrewIdeasPort = { ideas: (t, s) => (fail ? Promise.reject(new Error("down")) : fixtureIdeas().ideas(t, s)) };
    await open(port);
    await waitFor(() => expect(maybe("crew-ideas-error")).not.toBeNull());
    expect(byId("crew-ideas-error").textContent).toContain("Couldn't load ideas. Try again.");
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(byId("crew-ideas").textContent).toContain("Lantern House"));
    expect(maybe("crew-ideas-error")).toBeNull();
  });

  it("no route behind the port yet: the shelf is not drawn, and the page and Tilly still work", async () => {
    await open(unavailablePort);
    await waitFor(() => expect(byId("crew-page").textContent).toContain("Friday crew"));
    await waitFor(() => expect(maybe("crew-ideas")).toBeNull());
    expect(screen.getAllByRole("button", { name: "Ask Tilly" })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Plan with this crew" })).toBeTruthy();
  });

  it("the left-out line for the group's settings is off: a count in the reply is not drawn", async () => {
    await open(spyPort({ ...FIXTURE_REPLY, leftOutForGroup: 4, leftOut: { budget: 4 } }));
    await waitFor(() => expect(byId("crew-ideas").textContent).toContain("Lantern House"));
    expect(byId("crew-ideas").textContent).not.toMatch(/left out/i);
  });

  it("a place card opens the place, an event card opens the event, a thing to do has no page yet", async () => {
    await open(fixtureIdeas());
    await waitFor(() => expect(byId("crew-ideas").textContent).toContain("Lantern House"));
    fireEvent.click(screen.getByText("Lantern House"));
    expect(router.push).toHaveBeenLastCalledWith("/place/fx-lantern-house");
    fireEvent.click(screen.getByText("Jazz in the Garden"));
    expect(router.push).toHaveBeenLastCalledWith("/event/fx-jazz-garden");
    vi.mocked(router.push).mockClear();
    fireEvent.click(screen.getByText("Ngong Hills sunset walk"));
    expect(router.push).not.toHaveBeenCalled();
  });

  it("Plan with this crew starts the plan for this crew", async () => {
    await open(fixtureIdeas());
    const b = await screen.findByRole("button", { name: "Plan with this crew" });
    fireEvent.click(b);
    expect(router.push).toHaveBeenCalledWith(`/crew/${CREW_ID}/new-plan`);
  });

  it("a crew that is not yours, or a bad link, says so and asks for no ideas", async () => {
    const port = spyPort(FIXTURE_REPLY);
    env.params = { crewId: "00000000-0000-4000-8000-000000000000" };
    await open(port);
    await waitFor(() => expect(screen.getByText("This crew isn't open to you")).toBeTruthy());
    cleanup();
    env.params = { crewId: "not-a-crew" };
    await open(port);
    await waitFor(() => expect(screen.getByText("This crew isn't open to you")).toBeTruthy());
    expect(port.calls).toEqual([]);
    expect(maybe("crew-ideas")).toBeNull();
  });
});

describe("Tilly's picks for a plan: the same rule", () => {
  it("shows 'Tilly's picks' with shared reasons only, asks for the plan, and names no member", async () => {
    const h = await planHarness();
    const port = spyPort(hostile(["Wanjiru", "Otieno"]));
    render(h.wrap(<CrewIdeasPortProvider port={port}><TillyPicksForPlan planId="plan-1" memberNames={["Wanjiru", "Otieno"]} /></CrewIdeasPortProvider>));
    await waitFor(() => expect(byId("tilly-picks-plan").textContent).toContain("Venue 0"));
    const shelf = byId("tilly-picks-plan").textContent!;
    expect(shelf).toContain("Tilly's picks");
    expect(port.calls).toEqual([{ planId: "plan-1" }]);
    for (const t of PERSONAL_TEXT) expect(shelf).not.toContain(t);
    expect(shelf).not.toMatch(/Wanjiru|Otieno|left out|allerg|diet/i);
    expect(shelf).toContain("Open till 23:00");
  });
});
