// @vitest-environment jsdom
// "Add to my account" on a slow line and on one that breaks: the code that moves a kept plan comes with the API
// client, not with the page. The page says what it does, and nothing is sent or lost. All data is made up.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiCallError } from "@tonightly/contracts";
import { keepPlan, MOVE_CALL_MS, readKeptPlans } from "./browserPlans";

/** `real` stands for the download. */
const line = vi.hoisted(() => ({ real: () => Promise.resolve() as Promise<unknown>, stale: null as unknown }));
vi.mock("./moverCode", () => ({ moverCode: () => line.real() }));
vi.mock("../lib/stale-page", () => ({ downloadFailed: async () => { if (line.stale) throw line.stale; } }));
vi.mock("next/navigation", () => { const router = { push: vi.fn() }; return { useRouter: () => router, usePathname: () => "/plans" }; });
const call = vi.hoisted(() => vi.fn());
vi.mock("../session/SessionProvider", () => { const session = { api: { call } }; return { useSession: () => session }; });
const { StillInBrowser } = await import("../plan/KeptPlans");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const NOT_ADDED = "That plan couldn't be added. It's still in this browser. Try again in a moment.";
let root: Root;
let box: HTMLElement;
const button = () => box.querySelector<HTMLButtonElement>("button[aria-label='Add Made-up Friday to my account']")!;
const tap = () => act(async () => { button().click(); await vi.advanceTimersByTimeAsync(10); });

beforeEach(async () => {
  vi.useFakeTimers();
  localStorage.clear();
  call.mockReset();
  line.stale = null;
  const start = Date.now() + 5 * 86_400_000;
  const iso = (ms: number) => new Date(ms).toISOString();
  expect(keepPlan(localStorage, {
    id: "k-1111", title: "Made-up Friday", occasion: "dinner", mode: "open", tillyPicks: false, planDate: iso(start).slice(0, 10),
    window: { start: iso(start), end: iso(start + 3_600_000) }, cards: [], savedAt: iso(Date.now()),
  })).toBe("kept");
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  await act(async () => root.render(<StillInBrowser />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  box.remove();
  vi.useRealTimers();
});

/** Nothing sent, and the plan is here with no mark that it may have been. */
function untouched() {
  expect(call).not.toHaveBeenCalled();
  expect(readKeptPlans(localStorage)).toHaveLength(1);
  expect(readKeptPlans(localStorage)[0]!.sentAt).toBeUndefined();
}

it("a line that breaks: says it was not added, and the button works again", async () => {
  line.real = () => Promise.reject(new TypeError("Failed to fetch"));
  await tap();
  expect(box.querySelector("[role=alert]")?.textContent).toContain(NOT_ADDED);
  expect(button().disabled).toBe(false);
  untouched();
  line.real = async () => async () => ({ moved: [], left: [], already: [], unsure: [] });
  await tap();
  expect(box.querySelector("[role=alert]")).toBeNull();
});

it("a slow line: the button is busy, and after the longest wait it says so", async () => {
  line.real = () => new Promise(() => undefined);
  await tap();
  expect(button().getAttribute("aria-busy")).toBe("true");
  expect(box.querySelector("[role=alert]")).toBeNull();
  await act(() => vi.advanceTimersByTimeAsync(MOVE_CALL_MS));
  expect(box.querySelector("[role=alert]")?.textContent).toContain(NOT_ADDED);
  expect(button().disabled).toBe(false);
  untouched();
});

it("a new version went out: asks for a reload", async () => {
  line.real = () => Promise.reject(new TypeError("Failed to fetch"));
  line.stale = new ApiCallError(503, "gone", "Plansy has been updated. Reload this page to carry on.");
  await tap();
  expect(box.querySelector("[role=alert]")?.textContent).toContain("Reload this page to carry on.");
  untouched();
});
