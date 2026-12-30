// @vitest-environment jsdom
// The plan pages tell each person only what is true for them (made-up data).
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TIERS, type MyPlan } from "@tonightly/contracts";
import { MePlan, PlusCompareView, PlusNotOpenView, PlusUpgradeView, TillyLimitPanel } from "@/src/consumer/plus/Plus";
import MePlanPage from "../me/plan/page";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PLAN: MyPlan = { tier: "free", asksUsedToday: 2, asksPerDay: 20, remindPerPlan: 15, resetsAt: "2027-02-05T21:00:00.000Z", notifyWhenOpenAt: null };
let server: MyPlan = PLAN;
let down = false;
const call = vi.fn(async (_route: string) => {
  if (down) throw new Error("no API");
  return server;
});
const api = { call };
let status = "signed-in";
let kind = "member";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/me/plan", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => ({ state: { status, me: status === "signed-in" ? { kind } : null }, api }), errorText: () => "" }));

let root: Root | null = null;
let box: HTMLDivElement;
async function open(el: ReactElement) {
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  await act(async () => root!.render(el));
}
const comeBack = () => act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
const count = () => box.querySelector('[data-testid="asks-today"]')?.textContent;
const interested = () => box.querySelector<HTMLButtonElement>('[data-testid="notify-when-open"]');

beforeEach(() => {
  server = PLAN;
  down = false;
  status = "signed-in";
  kind = "member";
  call.mockClear();
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = null;
  box?.remove();
});

describe("Payment is not open yet", () => {
  it("gives a visitor a way to sign in and come back", async () => {
    status = "signed-out";
    await open(<PlusNotOpenView />);
    expect(box.querySelector('[data-testid="notify-sign-in"]')?.getAttribute("href")).toBe("/sign-in?next=%2Fplus%2Fnot-open");
    expect(interested()).toBeNull();
    expect(call).not.toHaveBeenCalled();
  });

  it("offers the button after 3 seconds when the plan has no answer yet", async () => {
    vi.useFakeTimers();
    call.mockImplementationOnce(() => new Promise<MyPlan>(() => {}));
    await open(<PlusNotOpenView />);
    await act(async () => { await vi.advanceTimersByTimeAsync(2900); });
    expect(interested()?.disabled).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect(interested()?.disabled).toBe(false);
    vi.useRealTimers();
  });

  it("offers a signed-in web guest nothing to tap, since the server takes it from members only", async () => {
    kind = "guest";
    await open(<PlusNotOpenView />);
    expect(interested()).toBeNull();
    expect(box.textContent).not.toContain("You can tell us");
    expect(box.querySelector('[data-testid="notify-sign-in"]')).toBeNull();
    expect(call).not.toHaveBeenCalled();
  });

  it("tells a member who already asked that it is noted, and does not ask again", async () => {
    server = { ...PLAN, notifyWhenOpenAt: "2027-02-05T10:00:00.000Z" };
    await open(<PlusNotOpenView />);
    expect(box.textContent).toContain("We've noted your interest.");
    expect(box.textContent).not.toContain("You can tell us");
    expect(interested()).toBeNull();
  });

  it("holds the button until it knows, then offers it to a member who has not asked, also when the plan did not load", async () => {
    let answer: (p: MyPlan) => void = () => {};
    call.mockImplementationOnce(() => new Promise<MyPlan>((r) => (answer = r)));
    await open(<PlusNotOpenView />);
    expect(interested()?.disabled).toBe(true);
    await act(async () => answer(PLAN));
    expect(interested()?.disabled).toBe(false);
    await act(async () => root!.unmount());
    box.remove();
    down = true;
    await open(<PlusNotOpenView />);
    expect(interested()?.disabled).toBe(false);
  });
});

describe("your plan", () => {
  it("reads today's count again when the tab is looked at again", async () => {
    await open(<MePlan />);
    expect(count()).toBe("2 of 20");
    server = { ...PLAN, asksUsedToday: 3 };
    await comeBack();
    expect(count()).toBe("3 of 20");
    down = true;
    await comeBack();
    expect(count()).toBe("3 of 20");
    expect(box.textContent).not.toContain("didn't load");
  });

  it("asks a signed-out person to sign in to see it", async () => {
    status = "signed-out";
    await open(<MePlanPage />);
    expect(box.querySelector("h1")?.textContent).toBe("Sign in to see your plan");
    expect(box.textContent).toContain("Your plan and today's Tilly asks show once you're signed in.");
    expect(box.textContent).not.toContain("Plan this with friends?");
  });
});

describe("plans and prices", () => {
  const doc = (el: ReactElement) => new DOMParser().parseFromString(renderToStaticMarkup(el), "text/html");

  it("says who Group is for, only while the column shows", () => {
    expect(doc(<PlusCompareView />).body.textContent).toContain("Group is meant for the person who organises. It can't be chosen yet.");
    expect(doc(<PlusCompareView t={{ ...TIERS, group: { ...TIERS.group, shown: false } }} />).body.textContent).not.toContain("Group is meant");
  });

  it("keeps the Example tag on one row with what it means, beside the prices", () => {
    const tag = [...doc(<PlusUpgradeView />).querySelectorAll("span")].find((s) => s.textContent === "Example")!;
    expect(tag.parentElement!.className).toBe("c-wrap-row");
    expect(tag.parentElement!.textContent).toContain("Prices and limits are examples, not decided yet");
    expect(tag.parentElement!.nextElementSibling!.tagName).toBe("FIELDSET");
  });

  it("lets the words of the account button at the daily limit wrap on a narrow screen", () => {
    const a = doc(<TillyLimitPanel />).querySelector<HTMLElement>('[data-testid="limit-sign-in"]')!;
    expect(a.style.whiteSpace).toBe("normal");
  });

  it("offers a visitor at the daily limit no plan to go back to", () => {
    expect(renderToStaticMarkup(<TillyLimitPanel />)).not.toContain("Back to my plan");
    expect(renderToStaticMarkup(<TillyLimitPanel member />)).toContain("Back to my plan");
    expect(renderToStaticMarkup(<TillyLimitPanel guest />)).toContain("Back to my plan");
  });
});
