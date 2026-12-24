// @vitest-environment jsdom
// pwfix7: what Square up says to the person who paid, to a friend and on a called-off plan. Made-up data only.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Client, SquareUpView } from "@tonightly/contracts";
import { createSquareUp, loadSquareUp, sendShareAction } from "../_night/load";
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
const open = async (api: Client, me: string) => {
  session.api = api;
  session.state = { me: { id: me } };
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root!.render(<SquareUpPage planId={PLAN} />));
  await settle();
};

async function shared(world: ReturnType<typeof makeWorld>) {
  const split = computeSplit({ mode: "even", total: "9,000", tip: 0, members: [ME, WANJIRU, OTIENO], fixed: {}, items: [] });
  if (!split.ok) throw new Error(split.message);
  expect((await createSquareUp(world.api(ME), PLAN, split.input, "+254700000001", null)).ok).toBe(true);
}

/** The route's answer with a change, as the API would send it. */
const changed = (api: Client, change: (su: SquareUpView) => SquareUpView): Client => ({
  ...api,
  call: (async (name: never, req: never) => {
    const out = (await api.call(name, req)) as { squareUp?: SquareUpView };
    return (name as string) === "getSquareUp" && out.squareUp ? { squareUp: change(out.squareUp) } : out;
  }) as Client["call"],
});

describe("Square up words", () => {
  it("a called-off plan does not say it opens once the plan is on", async () => {
    const world = makeWorld({ status: "cancelled" });
    await open(world.api(WANJIRU), WANJIRU);
    expect(text()).toContain("This plan was called off.");
    expect(text()).not.toContain("opens once the plan is on");
  });

  it("asks about a person who left in clear words", async () => {
    const world = makeWorld();
    await shared(world);
    const left = "77777777-0000-4000-8000-000000000001";
    await open(changed(world.api(ME), (su) => ({ ...su, lines: su.lines.map((l) => (l.userId === OTIENO ? { ...l, userId: left, left: true } : l)) })), ME);
    const tap = async (find: (b: HTMLButtonElement) => boolean) => {
      const b = [...document.querySelectorAll("button")].find(find);
      expect(b).toBeTruthy();
      await act(async () => b!.click());
      await settle();
    };
    await tap((b) => b.getAttribute("aria-label")?.startsWith("Someone who left") === true);
    await tap((b) => b.textContent === "Let them off");
    expect(text()).toContain("Let off the KSh 3,000 owed by the person who left? This can't be undone.");
    expect(text()).not.toContain("Let Someone who left");
  });

  it("shares below the bill show the missing sum (a guest deleted their data)", async () => {
    const world = makeWorld();
    await shared(world);
    await open(changed(world.api(ME), (su) => ({ ...su, lines: su.lines.filter((l) => l.userId !== OTIENO) })), ME);
    expect(text()).toContain("The shares listed here come to KSh 3,000 less than the bill. Check who is missing before you close it.");
  });

  it("says nothing is missing when the shares add up, and a friend's refused share clears when they say paid again", async () => {
    const world = makeWorld();
    await shared(world);
    await sendShareAction(world.api(WANJIRU), PLAN, WANJIRU, "mark_paid");
    await sendShareAction(world.api(ME), PLAN, WANJIRU, "not_received");
    const after = await loadSquareUp(world.api(WANJIRU), PLAN);
    expect(after.kind === "ready" && after.squareUp?.lines.find((l) => l.userId === WANJIRU)?.notArrived).toBe("mpesa");
    await open(world.api(WANJIRU), WANJIRU);
    expect(text()).toContain("Amani says it hasn't arrived.");
    await act(async () => root?.unmount());
    document.body.innerHTML = "";
    await sendShareAction(world.api(WANJIRU), PLAN, WANJIRU, "mark_paid");
    await open(world.api(ME), ME);
    expect(text()).not.toContain("less than the bill");
    const again = await loadSquareUp(world.api(WANJIRU), PLAN);
    expect(again.kind === "ready" && again.squareUp?.lines.find((l) => l.userId === WANJIRU)?.notArrived).toBeUndefined();
  });
});
