// @vitest-environment jsdom
// The place search on Save from a link: a search that fails is not "no match", and the rows tell two
// places of one name apart (made-up data).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SaveLink } from "./SaveLink";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let down = false;
const places = [
  { id: "p1", name: "Made Up Garden", category: "food", subcategory: "street-food", areaId: "a1" },
  { id: "p2", name: "Made Up Garden", category: "food", subcategory: "street-food", areaId: "a2" },
  { id: "p3", name: "Made Up Garden", category: "drinks", subcategory: null, areaId: null },
];
const call = vi.fn(async (route: string, _args?: unknown) => {
  if (route === "listAreas") return { areas: [{ id: "a1", name: "Made Up North", slug: "north" }, { id: "a2", name: "Made Up South", slug: "south" }] };
  if (down) throw new Error("no API");
  return { places };
});
const api = { call };

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => ({ state: { status: "signed-out" }, api }), errorText: () => "" }));

let root: Root;
let box: HTMLDivElement;
const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(400); });
async function open() {
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  await act(async () => root.render(<SaveLink initial="Made Up Garden https://vm.tiktok.com/ZMmadeUp/" />));
  await settle();
}
const rows = () => [...box.querySelectorAll('[role="radio"]')].map((r) => r.textContent);

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  down = false;
});
afterEach(async () => {
  await act(async () => root.unmount());
  box.remove();
  vi.useRealTimers();
});

describe("save from a link: the place search", () => {
  it("says the search did not work, not that nothing matched, and searches again on a tap", async () => {
    down = true;
    await open();
    expect(box.textContent).toContain("The search didn't work. Try again in a moment.");
    expect(box.textContent).not.toContain("No match");
    down = false;
    await act(async () => [...box.querySelectorAll("button")].find((b) => b.textContent === "Search again")!.click());
    await settle();
    expect(rows()).toHaveLength(3);
    expect(box.textContent).not.toContain("The search didn't work");
  });

  it("keeps the keyboard's place when Search again goes away", async () => {
    down = true;
    await open();
    const again = [...box.querySelectorAll("button")].find((b) => b.textContent === "Search again")!;
    again.focus();
    down = false;
    await act(async () => again.click());
    await settle();
    expect(box.contains(again)).toBe(false);
    expect(document.activeElement).toBe(box.querySelector('input[placeholder="Name of the place"]'));
  });

  it("shows a plain kind and the area on each row", async () => {
    await open();
    expect(rows()).toEqual(["Made Up GardenStreet food · Made Up North", "Made Up GardenStreet food · Made Up South", "Made Up GardenDrinks"]);
  });
});
