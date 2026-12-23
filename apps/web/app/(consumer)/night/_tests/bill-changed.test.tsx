// @vitest-environment jsdom
// pwfix M1, for a member: the bill changes between "I've paid" and "Yes, I've sent it". Nothing is saved for the new
// amount, the page says so, and the next answer is for the bill on the page. Made-up names and numbers only.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Client } from "@tonightly/contracts";
import { createSquareUp, discardSquareUp, loadSquareUp } from "../_night/load";
import { computeSplit } from "../_night/split";
import { ME, OTIENO, PLAN, WANJIRU, makeWorld } from "./world";

const { session } = vi.hoisted(() => ({ session: { api: null as unknown, state: { me: null as { id: string } | null } } }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => session }));
import { SquareUpPage } from "../_night/SquareUpPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(async () => { await act(async () => root?.unmount()); document.body.innerHTML = ""; });
const settle = () => act(async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); });
const text = () => document.body.textContent ?? "";
const tap = async (label: string) => {
  const b = [...document.querySelectorAll("button")].find((x) => x.textContent === label);
  expect(b, label).toBeTruthy();
  await act(async () => b!.click());
  await settle();
};

async function payer() {
  const world = makeWorld();
  const share = async (total: string, members = [WANJIRU, OTIENO]) => {
    const split = computeSplit({ mode: "even", total, tip: 0, members, fixed: {}, items: [] });
    if (!split.ok) throw new Error(split.message);
    expect((await createSquareUp(world.api(WANJIRU), PLAN, split.input, "+254700000001", null)).ok).toBe(true);
  };
  await share("5,502");
  session.api = world.api(OTIENO) as Client;
  session.state = { me: { id: OTIENO } };
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root!.render(<SquareUpPage planId={PLAN} />));
  await settle();
  const startOver = async () => expect((await discardSquareUp(world.api(WANJIRU), PLAN)).ok).toBe(true);
  const state = async () => {
    const r = await loadSquareUp(world.api(WANJIRU), PLAN);
    return r.kind === "ready" ? r.squareUp?.lines.find((l) => l.userId === OTIENO)?.state : r.kind;
  };
  return { share, startOver, state };
}

describe("a member's \"I've paid\" when the bill changed", () => {
  it.each([["I've paid KSh 2,751", "Yes, I've sent it"], ["I paid in cash", "Yes, I paid in cash"]])("%s: saves nothing, says so and asks again", async (first, yes) => {
    const t = await payer();
    await tap(first);
    await t.startOver();
    await t.share("10,000");
    await tap(yes);
    expect(await t.state()).toBe("owed");
    expect(text()).toContain("The bill changed. Your part is now KSh 5,000. Have a look, then answer.");
    expect(text()).not.toContain(yes);
    await tap("I've paid KSh 5,000");
    expect(text()).not.toContain("The bill changed");
    await tap("Yes, I've sent it");
    expect(await t.state()).toBe("marked_paid");
  });

  it("the page's own check for changes closes the question; a new bill without them says so too", async () => {
    const t = await payer();
    await tap("I've paid KSh 2,751");
    await t.startOver();
    await t.share("9,000", [WANJIRU, ME]);
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    await settle();
    expect(text()).toContain("That bill was taken back, so nothing is saved.");
    expect(text()).not.toContain("Yes, I've sent it");
  });

  it("a bill taken back says why the page changed", async () => {
    const t = await payer();
    await tap("I've paid KSh 2,751");
    await t.startOver();
    await tap("Yes, I've sent it");
    expect(text()).toContain("That bill was taken back, so nothing is saved.");
  });
});
