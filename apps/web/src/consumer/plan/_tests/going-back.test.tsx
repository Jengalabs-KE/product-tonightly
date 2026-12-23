// @vitest-environment jsdom
// Premium feel, group W3: going back shows the last answer at once (M6-12), a locked plan moves on as soon as
// the answer is in (M8-10), Today holds the plan strip's room (M9-11), and what moves obeys Reduce Motion.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ApiCallError } from "@tonightly/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LockPanel } from "../Decided";
import { MyPlansStrip, HOLD } from "../MyPlansStrip";
import { PlanHome } from "../PlanHome";
import { PlansList } from "../PlansList";
import { usePlan } from "../usePlan";
import { makeData, makePitches, makeResult, makeSummaries, makeTotals, makePlan, ME, PLAN } from "./world";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLElement.prototype.scrollTo = () => undefined; // jsdom has no scrolling; the plan chat asks for it

const fake = vi.hoisted(() => {
  const answers: Record<string, () => Promise<unknown>> = {};
  const session = {
    state: { status: "signed-in", me: { id: "" } } as { status: string; me: { id: string } | null },
    api: { call: (name: string) => (answers[name] ?? (() => new Promise(() => undefined)))() },
    getToken: async () => null,
  };
  return { answers, session };
});
vi.mock("../../session/SessionProvider", async (original) => ({
  ...(await original<typeof import("../../session/SessionProvider")>()),
  useSession: () => fake.session,
}));

const settle = () => act(async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); });
let root: Root | null = null;
async function mount(node: ReactNode): Promise<HTMLElement> {
  if (root) await act(async () => root!.unmount());
  document.body.innerHTML = "<div></div>";
  const box = document.body.firstElementChild as HTMLElement;
  root = createRoot(box);
  await act(async () => root!.render(node));
  await settle();
  return box;
}
const answer = (name: string, value: unknown) => { fake.answers[name] = () => Promise.resolve(value); };
const never = () => { for (const k of Object.keys(fake.answers)) delete fake.answers[k]; };
const fail = (name: string, e: Error) => { fake.answers[name] = () => Promise.reject(e); };

function signIn(id = ME) {
  fake.session.state = { status: "signed-in", me: { id } };
  localStorage.setItem("tn.session.v1", JSON.stringify({ user: { id } }));
}
const open = () => {
  answer("getPlan", { plan: makePlan() });
  answer("listPitches", { pitches: makePitches() });
  answer("myVotes", { votes: [] });
  answer("planTotals", { totals: makeTotals() });
};

beforeEach(async () => {
  never();
  localStorage.clear();
  // A different person each test, so one test's memory is never the next one's.
  signIn(crypto.randomUUID());
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = null;
});

describe("M6-12: going back shows the last answer while it reads again", () => {
  it("the Plans list draws at once, and stays if reading again fails", async () => {
    answer("listPlans", { plans: makeSummaries() });
    await mount(<PlansList />);
    never();
    let box = await mount(<PlansList />);
    expect(box.textContent).toContain("Saturday dinner");
    expect(box.querySelector('[role="progressbar"]')).toBeNull();
    fail("listPlans", new ApiCallError(0, "network", "made up"));
    box = await mount(<PlansList />);
    expect(box.textContent).toContain("Saturday dinner");
    expect(box.textContent).toContain("These may be out of date");
    expect(box.textContent).toContain("Try again");
  });

  it("a plan draws at once, and is forgotten when it is no longer theirs", async () => {
    const Probe = () => <p>{usePlan(PLAN).data?.plan.title ?? "nothing yet"}</p>;
    open();
    expect((await mount(<Probe />)).textContent).toBe("Saturday dinner");
    never();
    expect((await mount(<Probe />)).textContent).toBe("Saturday dinner");
    fail("getPlan", new ApiCallError(403, "forbidden", "made up"));
    await mount(<Probe />);
    never();
    expect((await mount(<Probe />)).textContent).toBe("nothing yet");
  });

  it("one person's answer is never shown to another", async () => {
    answer("listPlans", { plans: makeSummaries() });
    await mount(<PlansList />);
    never();
    signIn(crypto.randomUUID());
    expect((await mount(<PlansList />)).textContent).not.toContain("Saturday dinner");
  });
});

describe("M8-10: locking a plan", () => {
  it("moves on as soon as the answer is in", async () => {
    answer("lockPlan", {});
    const onChange = vi.fn();
    const box = await mount(<LockPanel data={makeData({ planOver: { organiserId: fake.session.state.me!.id } })} onChange={onChange} />);
    const lock = [...box.querySelectorAll("button")].find((b) => /lock|decide/i.test(b.textContent ?? ""))!;
    await act(async () => lock.click());
    await settle(); // a few milliseconds, far under the old 1.2 s hold
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  const locked = () => {
    answer("getPlan", { plan: makePlan({ status: "locked", deadline: null, agreedWindow: makePlan().proposedWindow }) });
    answer("getResult", { result: makeResult() });
  };

  it("\"It's on\" settles in for someone who was watching, and not for someone arriving later", async () => {
    open();
    const box = await mount(<PlanHome planId={PLAN} />);
    locked();
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    await settle();
    expect(box.querySelector(".plw-itson.plw-settle")).not.toBeNull();

    signIn(crypto.randomUUID());
    open();
    locked();
    const later = await mount(<PlanHome planId={PLAN} />);
    expect(later.querySelector(".plw-itson")).not.toBeNull();
    expect(later.querySelector(".plw-settle")).toBeNull();
  });
});

describe("M9-11: Today holds the plan strip's room", () => {
  const before = () => {
    fake.session.state = { status: "loading", me: null };
    const box = document.createElement("div");
    box.innerHTML = renderToStaticMarkup(<MyPlansStrip />);
    return box;
  };
  const run = (box: HTMLElement) => {
    const script = box.querySelector("script")!;
    new Function("document", "localStorage", HOLD)({ currentScript: script }, localStorage);
    return box.querySelector<HTMLElement>("[data-strip-hold]")!;
  };

  it("opens the room before the first paint for someone signed in, at last time's height", () => {
    const box = before();
    expect(box.querySelector<HTMLElement>("[data-strip-hold]")!.hidden).toBe(true);
    expect(box.querySelector("script")!.textContent).toBe(HOLD);
    localStorage.setItem("tn.home.strip", "312");
    const hold = run(box);
    expect(hold.hidden).toBe(false);
    expect(hold.style.minHeight).toBe("312px");
  });

  it("holds nothing for someone signed out", () => {
    const box = before();
    localStorage.clear();
    expect(run(box).hidden).toBe(true);
    fake.session.state = { status: "signed-out", me: null };
    expect(renderToStaticMarkup(<MyPlansStrip />)).toBe("");
  });

  it("holds it while the plans are read, then draws them", async () => {
    let box = await mount(<MyPlansStrip />);
    expect(box.querySelector<HTMLElement>("[data-strip-hold]")!.hidden).toBe(false);
    expect(box.querySelector("script")).toBeNull();
    answer("listPlans", { plans: makeSummaries() });
    box = await mount(<MyPlansStrip />);
    expect(box.querySelector("[data-strip-hold]")).toBeNull();
    expect(box.textContent).toContain("Saturday dinner");
    expect(box.textContent).not.toContain("Otieno's birthday");
  });
});

describe("motion obeys the reduced-motion setting", () => {
  const css = (p: string) => readFileSync(join(__dirname, "../../../..", p), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

  it("the settle runs only when motion is welcome", () => {
    const plan = css("src/consumer/plan/plan-feel.css");
    expect(plan).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*\.p2 \.plw-settle \{ animation: plw-settle /);
    expect(plan.match(/animation: plw-settle/g)).toHaveLength(1);
  });

  it("M4-08: the press rules drop their movement and keep the dim under Reduce Motion", () => {
    expect(css("src/consumer/plan/plan-feel.css")).toMatch(/\.p2 label\.plw-row:active input:not\(:disabled\) \{ transform: scale\(0\.97\); opacity: 0\.85;[\s\S]*prefers-reduced-motion: reduce[\s\S]*label\.plw-row:active input:not\(:disabled\) \{ transform: none; \}/);
    expect(css("app/(consumer)/night/_night/night.css")).toMatch(/\.nt-tick:active:not\(:has\(:disabled\)\) \{ opacity: 0\.85;[\s\S]*prefers-reduced-motion: reduce[\s\S]*\.nt-tick:active input \{ transform: none/);
  });
});
