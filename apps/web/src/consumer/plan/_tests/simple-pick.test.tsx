// @vitest-environment jsdom
// pf35d (F6): in "Simply decide" an account holder picks one place. No Maybe, Pass or swipe: the
// server refuses them. The API is a stub; all data is made up.
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeData, PITCH_A, PITCH_B } from "./world";
import type { PlanData } from "../usePlan";

const api = vi.hoisted(() => ({ calls: [] as string[], fail: false, failNext: 0 }));
vi.mock("../../session/SessionProvider", async (original) => ({
  ...(await original<typeof import("../../session/SessionProvider")>()),
  useSession: () => ({
    api: {
      call: async (name: string, input: { params: { pitchId: string }; body?: { value: string } }) => {
        api.calls.push([name, input.params.pitchId, input.body?.value].filter(Boolean).join(" "));
        if (api.fail || api.failNext-- > 0) throw new Error("made-up failure");
        return {};
      },
    },
  }),
}));
vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children?: React.ReactNode }) => <a href={href}>{children}</a> }));

const { Pitches } = await import("../Pitches");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const loop = (shape: "pick_place" | "rsvp" = "pick_place") => ({ mode: "simple" as const, shape, headCount: null, cutoff: null, lockAt: null, rsvpBy: null, lockReason: null, decidedPitchId: null, slots: [] });

let root: Root | null = null;
let box: HTMLElement;
function Host({ start }: { start: PlanData }) {
  const [data, setData] = useState(start);
  return <Pitches data={data} onChange={() => undefined} patch={(fn) => setData(fn)} initial={{ mode: "swipe" }} />;
}
async function mount(start: PlanData) {
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  await act(async () => root!.render(<Host start={start} />));
}
const settle = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)); });
const button = (label: string) => box.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
const tap = async (label: string) => {
  expect(button(label)).toBeTruthy();
  await act(async () => button(label)!.click());
  await settle();
};
const pressed = () => [...box.querySelectorAll('button[aria-pressed="true"]')].map((b) => b.getAttribute("aria-label"));
const start = (shape?: "rsvp") => makeData({ planOver: { loop: loop(shape) }, votes: new Map() });

afterEach(async () => {
  await act(async () => root?.unmount());
  box.remove();
  api.calls = [];
  api.fail = false;
  api.failNext = 0;
});

describe("Simply decide on the plan page", () => {
  it("offers one choice per place in a named group, and no vote or swipe", async () => {
    await mount(start());
    expect(box.querySelector('[role="group"][aria-label="Which works for you?"]')).toBeTruthy();
    expect(button("I'm in, Saffron Yard")!.textContent).toBe("I'm in");
    expect(button("I'm in, Blue Door Bar")).toBeTruthy();
    expect(box.querySelector('[role="radio"], [role="tablist"], .plw-swipe')).toBeNull();
    expect(box.textContent).toContain("One tap. You're in, and that's your pick.");
    expect(box.textContent).not.toMatch(/Maybe|Vote In/);
  });

  it("marks the pick, changes it in one tap and takes it back", async () => {
    await mount(start());
    await tap("I'm in, Saffron Yard");
    expect(pressed()).toEqual(["Your pick: Saffron Yard"]);
    await tap("I'm in, Blue Door Bar");
    expect(pressed()).toEqual(["Your pick: Blue Door Bar"]);
    await tap("Your pick: Blue Door Bar");
    expect(pressed()).toEqual([]);
    expect(api.calls).toEqual([`castVote ${PITCH_A} in`, `castVote ${PITCH_B} in`, `clearVote ${PITCH_B}`]);
  });

  it("puts the old mark back and says so when the pick does not save", async () => {
    await mount(start());
    api.fail = true;
    await tap("I'm in, Saffron Yard");
    expect(pressed()).toEqual([]);
    expect(box.querySelector('[role="alert"]')).toBeTruthy();
  });

  it("does not tell someone who is not in that they are, before or after a pick", async () => {
    await mount(makeData({ planOver: { loop: loop(), myState: "invited" }, votes: new Map() }));
    expect(box.textContent).toContain("One tap, and that's your pick.");
    expect(box.textContent).not.toMatch(/You're in|you stay in/);
    await tap("I'm in, Saffron Yard");
    expect(box.textContent).toContain("Tap another place to change your pick. Tap your pick again to take it back.");
    expect(box.textContent).not.toMatch(/You're in|you stay in/);
  });

  it("takes an old error down once a later pick is saved", async () => {
    await mount(start());
    api.failNext = 1;
    await act(async () => {
      button("I'm in, Saffron Yard")!.click();
      button("I'm in, Blue Door Bar")!.click();
    });
    await settle();
    expect(api.calls).toEqual([`castVote ${PITCH_A} in`, `castVote ${PITCH_B} in`]);
    expect(pressed()).toEqual(["Your pick: Blue Door Bar"]);
    expect(box.querySelector('[role="alert"]')).toBeNull();
  });

  it("offers nothing to tap on a one-place plan, which the server would refuse", async () => {
    await mount(start("rsvp"));
    expect(box.querySelector('button[aria-label^="I\'m in"], [role="radio"]')).toBeNull();
  });
});
