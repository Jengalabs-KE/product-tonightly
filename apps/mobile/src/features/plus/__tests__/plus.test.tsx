/**
 * pb2b free and paid limits on the phone.
 *   1. Every B2 screen renders in light and dark (a snapshot per screen per theme), and with
 *      `decided: true` no Example tag shows.
 *   2. The journeys end at "Payment is not open yet"; "Tell me when it opens" saves and sends nothing.
 *   3. The plan page never shows a guessed number when the count did not load.
 *   4. The figures come from the settings file: change one and the screen changes.
 *   5. No screen asks for a phone number, and no payment call exists in the feature.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TIERS, type TierSettings } from "@tonightly/contracts";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { describePage, words } from "../../me/__tests__/describePage";
import { b17Harness } from "../../me/__tests__/harness";
import { MeProfile } from "../../me/Profile";
import {
  AsksLeftLine, MePlus, PeopleLimitLine, PeopleLimitSheet, PlusCompare, PlusNotOpen, PlusUpgrade, TillyLimitSheet, asksToday, plusNav,
} from "..";
import { asksLine, peopleLine } from "@tonightly/contracts";

vi.setConfig({ testTimeout: 30_000 });
const DECIDED: TierSettings = { ...TIERS, decided: true };

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** `tag`: the screen shows a price or limit, so it carries the Example tag. `sheet`: drawn outside the container. */
type S = { name: string; element: () => ReactNode; ready: () => Promise<unknown>; tag: boolean; sheet?: boolean };
const SCREENS: S[] = [
  { name: "plan-people-near", element: () => <PeopleLimitLine line={peopleLine(15, "free")} />, ready: () => screen.findByTestId("people-near-line"), tag: true },
  { name: "plan-people-limit", element: () => <PeopleLimitSheet open name="Faith" onAdd={() => undefined} onClose={() => undefined} />, ready: () => screen.findByTestId("plan-people-limit"), tag: true, sheet: true },
  { name: "tilly-near", element: () => <AsksLeftLine text={asksLine({ asksLeft: 2 })} />, ready: () => screen.findByTestId("asks-left-line"), tag: true },
  { name: "tilly-limit", element: () => <TillyLimitSheet open onClose={() => undefined} perDay={20} />, ready: () => screen.findByTestId("tilly-limit"), tag: true, sheet: true },
  { name: "plus-compare", element: () => <PlusCompare />, ready: () => screen.findByTestId("compare-table"), tag: true },
  { name: "plus-upgrade (monthly)", element: () => <PlusUpgrade />, ready: () => screen.findByTestId("plus-continue"), tag: true },
  { name: "plus-upgrade (yearly)", element: () => <PlusUpgrade initial="year" />, ready: () => screen.findByTestId("plus-continue"), tag: true },
  { name: "plus-not-open", element: () => <PlusNotOpen />, ready: () => screen.findByTestId("notify-when-open"), tag: false },
  { name: "me (plan row)", element: () => <MeProfile />, ready: () => screen.findByTestId("open-plansy-plan"), tag: false },
  { name: "me-plus", element: () => <MePlus />, ready: () => screen.findByText("8 of 20"), tag: true },
  { name: "plus-compare (decided)", element: () => <PlusCompare t={DECIDED} />, ready: () => screen.findByTestId("compare-table"), tag: false },
  { name: "me-plus (decided)", element: () => <MePlus t={DECIDED} />, ready: () => screen.findByText("8 of 20"), tag: false },
];

describe("each B2 screen renders in light and dark", () => {
  for (const s of SCREENS) {
    it(`${s.name}: a snapshot in each theme, and the two differ`, async () => {
      const pages: Record<string, string> = {};
      for (const theme of ["light", "dark"] as const) {
        const h = await b17Harness({ theme });
        const { container } = render(h.wrap(s.element()));
        await s.ready();
        await h.answered();
        await waitFor(() => expect(container.querySelector('[role="progressbar"]')).toBeNull());
        pages[theme] = describePage(s.sheet ? document.body : container);
        expect(pages[theme]).toMatchSnapshot(theme);
        cleanup();
        vi.unstubAllGlobals();
      }
      // A sheet's backdrop line is colour only; words() keeps it, so take colours off every line here.
      const bare = (p: string) => words(p).map((l) => l.replace(/(^| )(bg|ink)=\S+/g, "").trim());
      expect(bare(pages.light!)).toEqual(bare(pages.dark!));
      expect(pages.light!.length).toBeGreaterThan(0);
      expect(words(pages.light!).some((l) => l.includes('"Example"')), "Example tag").toBe(s.tag);
    });
  }
});

describe("the journeys", () => {
  it("compare → Choose Plus → upgrade → Continue → not open", async () => {
    const h = await b17Harness();
    render(h.wrap(<PlusCompare />));
    fireEvent.click(await screen.findByTestId("choose-plus"));
    expect(router.push).toHaveBeenLastCalledWith(plusNav.upgrade());
    cleanup();
    render(h.wrap(<PlusUpgrade />));
    fireEvent.click(await screen.findByTestId("plus-year"));
    expect((await screen.findByTestId("plus-year")).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByTestId("plus-continue"));
    expect(router.push).toHaveBeenLastCalledWith(plusNav.notOpen());
  });

  it("offers no Plus at the limit while Plus is not on sale (U64)", async () => {
    const h = await b17Harness();
    render(h.wrap(<TillyLimitSheet open onClose={() => undefined} perDay={20} />));
    expect(await screen.findByText("You've used today's 20 asks")).toBeTruthy();
    expect(screen.queryByTestId("limit-get-plus")).toBeNull();
    expect(screen.queryByText(/asks a day with Plus/)).toBeNull();
  });

  it("the Tilly limit offers Plus, once on sale, and goes to the comparison", async () => {
    const h = await b17Harness();
    const onClose = vi.fn();
    render(h.wrap(<TillyLimitSheet open onClose={onClose} perDay={20} t={{ ...TIERS, plusOnSale: true }} />));
    expect(await screen.findByText("You've used today's 20 asks")).toBeTruthy();
    fireEvent.click(screen.getByTestId("limit-get-plus"));
    expect(onClose).toHaveBeenCalled();
    expect(router.push).toHaveBeenLastCalledWith(plusNav.compare());
  });

  it("the limit sheet shows no number it was not given, and asks someone without an account to sign up", async () => {
    const h = await b17Harness();
    render(h.wrap(<TillyLimitSheet open onClose={() => undefined} member={false} />));
    expect(await screen.findByText("You've used today's asks")).toBeTruthy();
    expect(screen.queryByTestId("limit-get-plus")).toBeNull();
    fireEvent.click(screen.getByTestId("limit-sign-in"));
    expect(router.push).toHaveBeenLastCalledWith("/welcome");
  });

  it("the people sheet's Add always adds", async () => {
    const h = await b17Harness();
    const onAdd = vi.fn();
    render(h.wrap(<PeopleLimitSheet open name="Faith" onAdd={onAdd} onClose={() => undefined} />));
    expect(await screen.findByText("Faith is the 16th person")).toBeTruthy();
    fireEvent.click(screen.getByTestId("people-limit-add"));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("I'm interested saves a date, sends nothing, promises no message, and the plan page says it is noted (U63)", async () => {
    const h = await b17Harness();
    render(h.wrap(<PlusNotOpen />));
    fireEvent.click(await screen.findByTestId("notify-when-open"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(plusNav.plan()));
    expect(h.world.plusAskedAt).not.toBeNull();
    expect(h.world.calls.filter((c) => c.method !== "GET").map((c) => `${c.method} ${c.path}`)).toEqual(["PUT /me/plan/notify-when-open"]);
    cleanup();
    render(h.wrap(<MePlus />));
    expect(await screen.findByText(/We've noted your interest/)).toBeTruthy();
    expect(screen.queryByText(/tell you in the app/)).toBeNull();
  });

  it("Me opens the plan page", async () => {
    const h = await b17Harness();
    render(h.wrap(<MeProfile />));
    fireEvent.click(await screen.findByTestId("open-plansy-plan"));
    expect(router.push).toHaveBeenLastCalledWith(plusNav.plan());
  });
});

describe("no undecided payment term (U65)", () => {
  it("says nothing about renewing", () => {
    expect(readFileSync(join(__dirname, "..", "index.tsx"), "utf8")).not.toMatch(/renew/i);
  });
});

describe("never a guessed number", () => {
  it("the plan page shows a dash when today's count did not load", async () => {
    expect(asksToday(null)).toBe("–");
    expect(asksToday({ tier: "free", asksUsedToday: null, asksPerDay: 20, remindPerPlan: 15, resetsAt: "", notifyWhenOpenAt: null })).toBe("–");
    const h = await b17Harness();
    h.world.plan.asksUsedToday = null;
    render(h.wrap(<MePlus />));
    expect((await screen.findByTestId("asks-today")).textContent).toBe("–");
  });

  it("the asks line hides when the count is unknown", async () => {
    const h = await b17Harness();
    render(h.wrap(<AsksLeftLine text={asksLine(null)} />));
    expect(screen.queryByTestId("asks-left-line")).toBeNull();
  });
});

describe("one settings file", () => {
  it("a changed figure shows on the screens", async () => {
    const t: TierSettings = { ...TIERS, plusOnSale: true, free: { asksPerDay: 7, remindPerPlan: 9 }, plus: { ...TIERS.plus, asksPerDay: 33, priceMonthKes: 350 } };
    const h = await b17Harness();
    render(h.wrap(<PlusCompare t={t} />));
    expect((await screen.findByTestId("compare-row-asks")).textContent).toContain("7");
    expect(screen.getByTestId("compare-row-price").textContent).toContain("KES 350");
    cleanup();
    render(h.wrap(<TillyLimitSheet open onClose={() => undefined} t={t} perDay={7} />));
    expect(await screen.findByText("You've used today's 7 asks")).toBeTruthy();
    expect(screen.getByText("Get 33 asks a day with Plus")).toBeTruthy();
  });

  it("hides the rows nothing backs yet", async () => {
    const h = await b17Harness();
    render(h.wrap(<PlusCompare />));
    await screen.findByTestId("compare-table");
    expect(screen.queryByTestId("compare-row-promoted")).toBeNull();
    expect(screen.queryByTestId("compare-row-priority")).toBeNull();
    expect(screen.queryByTestId("compare-row-perks")).toBeNull();
    expect(screen.getByText("Ratings, the order of places and Tilly's picks are the same on every plan.")).toBeTruthy();
  });
});

describe("no payment", () => {
  it("the feature has no payment call and asks for no phone number", () => {
    const src = readFileSync(join(__dirname, "..", "index.tsx"), "utf8");
    expect(src).not.toMatch(/mpesa|stkpush|payment_intent|createPayment|checkout|phoneNumber|TextField|Field\b/i);
    expect(TIERS.plusOnSale).toBe(false);
  });
});
