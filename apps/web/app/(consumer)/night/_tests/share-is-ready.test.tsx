// @vitest-environment jsdom
// pwalk4 M1 and M3. "Your share is ready" opens the split that was shared, with the reader's own part and the
// person who really paid. And in a custom split, an amount that is too high can always be put right.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Client } from "@tonightly/contracts";
import { webHref } from "@/src/consumer/activity/model";
import nextConfig from "../../../../next.config";
import { buildCard } from "../_night/card";
import { createSquareUp } from "../_night/load";
import { computeSplit } from "../_night/split";
import { ACHIENG, ME, OTIENO, PLAN, WANJIRU, makeWorld } from "./world";

const { session } = vi.hoisted(() => ({ session: { api: null as unknown, state: { me: null as { id: string } | null } } }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => session }));
import { SquareUpPage } from "../_night/SquareUpPage";
import { SetupView } from "../_night/SquareUpView";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
const mount = async (el: React.ReactElement) => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root!.render(el));
  await act(async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); });
};
const part = (id: string) => document.querySelector(`[data-testid="${id}"]`);
const words = (id: string) => part(id)?.textContent ?? null;
beforeEach(() => { root = null; });
afterEach(async () => { await act(async () => root?.unmount()); document.body.innerHTML = ""; });

describe("the notice \"Your share is ready\" (M1)", () => {
  // Amani organises. Wanjiru, a member, paid the bill: KSh 10,003 by four, no tip.
  async function shared(viewer: string) {
    const world = makeWorld();
    const split = computeSplit({ mode: "even", total: "10,003", tip: 0, members: [WANJIRU, ME, OTIENO, ACHIENG], fixed: {}, items: [] });
    if (!split.ok) throw new Error(split.message);
    const made = await createSquareUp(world.api(WANJIRU), PLAN, split.input, "+254700000001", "Saffron Yard");
    expect(made.ok).toBe(true);
    session.api = world.api(viewer) as Client;
    session.state = { me: { id: viewer } };
  }

  it("opens the page that knows the shared split", () => {
    expect(webHref(`tonightly://plan/${PLAN}/square-up`)).toBe(`/night/${PLAN}/square-up`);
  });

  it("that page shows the reader's own part and the member who paid, not the organiser", async () => {
    await shared(OTIENO);
    await mount(<SquareUpPage planId={PLAN} />);
    const box = words("pay-box")!;
    expect(box).toContain("You pay Wanjiru");
    expect(box).toContain("KSh 2,501");
    expect(box).toContain("Send KSh 2,501 to Wanjiru");
    expect(box).toContain("I've paid KSh 2,501");
    expect(box).not.toContain("Amani");
    expect(part("square-up-setup")).toBeNull();
  });

  it("the organiser who did not pay the bill is a payer too", async () => {
    await shared(ME);
    await mount(<SquareUpPage planId={PLAN} />);
    expect(words("pay-box")).toContain("You pay Wanjiru");
    expect(part("square-up-collector")).toBeNull();
  });

  it("an old link to the plan's own calculator is sent on to it", async () => {
    const list = await nextConfig.redirects?.();
    expect(list).toContainEqual({ source: "/plans/:planId/square-up", destination: "/night/:planId/square-up", permanent: false });
  });
});

describe("a custom split with an amount that is too high (M3)", () => {
  const box = (name: string) => document.querySelector<HTMLInputElement>(`input[aria-label="Fixed amount for ${name}"]`)
    ?? [...document.querySelectorAll("label")].filter((l) => l.textContent?.trim() === `Fixed amount for ${name}`).map((l) => document.getElementById(l.htmlFor) as HTMLInputElement | null)[0] ?? null;
  const type = async (el: HTMLInputElement, value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const tap = async (label: string) => {
    const b = [...document.querySelectorAll<HTMLButtonElement>("button")].find((x) => x.textContent?.trim() === label)!;
    expect(b, label).toBeTruthy();
    await act(async () => b.click());
  };
  const share = () => [...document.querySelectorAll<HTMLButtonElement>("button")].find((x) => x.textContent?.trim() === "Share the split")!;
  async function custom() {
    const { plan } = await makeWorld({ members: [ME, WANJIRU, OTIENO] }).api(ME).call("getPlan", { params: { planId: PLAN } });
    await mount(<SetupView card={buildCard({ plan, winner: null, place: null, myId: ME })} busy={false} error={null} onShare={() => undefined} />);
    await type(document.querySelector<HTMLInputElement>('input[placeholder="11,680"]')!, "1000");
    await tap("Custom");
  }

  it("says so, keeps every amount box, and lets the person correct it", async () => {
    await custom();
    const mine = box("Wanjiru")!;
    mine.focus();
    await type(mine, "1200");
    expect(words("split-problem")).toBe("The fixed amounts add up to more than the bill.");
    // The very same box, still being typed in.
    expect(box("Wanjiru")).toBe(mine);
    expect(document.activeElement).toBe(mine);
    expect(mine.value).toBe("1200");
    expect(box("Otieno")).toBeTruthy();
    expect(share().disabled).toBe(true);
    // No amounts that don't add up.
    expect(words("split-lines")).not.toContain("KSh");

    await type(mine, "120");
    expect(part("split-problem")).toBeNull();
    expect(words(`line-${WANJIRU}`)).toContain("KSh 120");
    expect(words(`line-${ME}`)).toContain("KSh 440");
    expect(words(`line-${OTIENO}`)).toContain("KSh 440");
    expect(share().disabled).toBe(false);
  });

  it.each([["half a shilling", "12.5", "Fixed amounts are whole shillings, like 2,500."], ["letters", "abc", "Fixed amounts are whole shillings, like 2,500."]])("%s keeps the boxes too", async (_what, typed, message) => {
    await custom();
    await type(box("Wanjiru")!, typed);
    expect(words("split-problem")).toBe(message);
    expect(box("Wanjiru")!.value).toBe(typed);
    expect(box("Otieno")).toBeTruthy();
  });

  it("clearing the bill to type it again keeps the amounts", async () => {
    await custom();
    await type(box("Wanjiru")!, "300");
    await type(document.querySelector<HTMLInputElement>('input[placeholder="11,680"]')!, "");
    expect(words("split-problem")).toBe("Type the bill total.");
    expect(box("Wanjiru")!.value).toBe("300");
  });
});
