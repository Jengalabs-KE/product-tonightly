// @vitest-environment jsdom
// Guests a member can't put in the split: what the notice tells them to do depends on who paid the bill.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import type { PlanComing } from "@tonightly/contracts";
import { buildCard, type Plan } from "../_night/card";
import { SetupView } from "../_night/SquareUpView";
import { ME, OTIENO, PLAN, WANJIRU, makeWorld } from "./world";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
/** Amani (ME) organises; Wanjiru and Otieno are members. */
async function open(myId: string, guests: string[], change: (plan: Plan) => Plan = (p) => p) {
  const { plan } = await makeWorld({ members: [ME, WANJIRU, OTIENO] }).api(myId).call("getPlan", { params: { planId: PLAN } });
  const coming: PlanComing = { count: 3 + guests.length, maybe: 0, setByHand: false, names: guests.map((firstName) => ({ firstName, guest: true })) };
  const card = buildCard({ plan: change({ ...plan, coming } as Plan), winner: null, place: null, myId });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(<SetupView card={card} busy={false} error={null} onShare={() => undefined} />));
}
const notice = () => document.querySelector('[data-testid="guests-left-out"]')?.textContent ?? null;
async function paidBy(name: string) {
  const chip = [...document.querySelectorAll<HTMLButtonElement>('[aria-label="Who paid the bill"] button')].find((b) => b.textContent?.trim() === name)!;
  expect(chip, name).toBeTruthy();
  await act(async () => chip.click());
}
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ""; });

const I_PAID = "Guests Akinyi and Baraka aren't in this split. Take their part off the bill first, or everyone else pays too much. Then ask them for it directly.";

describe("guests a member can't add to the split", () => {
  it("the member who paid is told to collect the guests' part, never to have someone else share the split", async () => {
    await open(WANJIRU, ["Akinyi", "Baraka"]);
    expect(notice()).toBe(I_PAID);
  });
  it("the organiser is asked to share the split only when the organiser paid", async () => {
    await open(WANJIRU, ["Akinyi", "Baraka"]);
    await paidBy("Amani");
    expect(notice()).toBe("Guests Akinyi and Baraka aren't in this split. Only Amani can add them: ask Amani to share the split.");
    await paidBy("I did");
    expect(notice()).toBe(I_PAID);
  });
  it("when another member paid, the reader learns how to see their own share and who collects from the guest", async () => {
    await open(WANJIRU, ["Akinyi"]);
    await paidBy("Otieno");
    expect(notice()).toBe("Guest Akinyi isn't in this split. Take their part off the bill to see your right share. Otieno needs to do the same, and ask them for it directly.");
  });
  it("keeps a long list short", async () => {
    await open(WANJIRU, ["Akinyi", "Baraka", "Chebet", "Dalila"]);
    expect(notice()).toMatch(/^Akinyi, Baraka and 2 more guests aren't in this split\. /);
  });
  it("never sends the reader to an organiser who is gone", async () => {
    await open(WANJIRU, ["Akinyi", "Baraka"], (p) => ({ ...p, organiserId: null, members: p.members.filter((m) => m.role !== "organiser") }) as Plan);
    expect(notice()).toBe(I_PAID);
  });
  it("says nothing to the organiser, who can add guests, or when there are no guests", async () => {
    await open(ME, ["Akinyi", "Baraka"]);
    expect(notice()).toBeNull();
    await act(async () => root.unmount());
    await open(WANJIRU, []);
    expect(notice()).toBeNull();
  });
});
