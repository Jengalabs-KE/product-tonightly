// @vitest-environment jsdom
// Me > Want to go: a member's saved places, events and things to do. Made-up names.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ call: vi.fn(), push: vi.fn(), session: {} as Record<string, unknown> }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push }), usePathname: () => "/me/want-to-go" }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => h.session, errorText: () => "error" }));
const { WantToGo } = await import("@/src/consumer/me/WantToGo");

const save = (id: string, t: object) => ({ id, placeId: null, eventId: null, activityId: null, folder: null, collectionId: null, createdAt: "2026-12-20T10:00:00Z", ...t });
let saves: unknown[];
let broken: Record<string, unknown>;
let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  saves = [save("s1", { placeId: "p1" }), save("s2", { eventId: "e1" }), save("s3", { activityId: "a1" })];
  broken = {};
  h.push.mockReset();
  h.call.mockReset().mockImplementation(async (name: string, req: { params: Record<string, string> }) => {
    if (broken[name]) throw broken[name];
    if (name === "listSaves") return { saves };
    if (name === "getPlace") return { place: { name: `Rooftop ${req.params.placeId}`, subcategory: "wine_bar" } };
    if (name === "getEvent") return { event: { title: "Quiz night", venueText: "Lantern House" } };
    return { activity: { title: "Forest walk", placeName: null, areaName: "Karen" } };
  });
  h.session = { state: { status: "signed-in", me: { id: "u1", kind: "member" } }, api: { call: h.call } };
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });
const mount = () => act(async () => root.render(<WantToGo />));
const tap = (words: string) => act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent!.includes(words))!.click());

it("lists what was saved by name, and each opens its page", async () => {
  await mount();
  expect(h.call).toHaveBeenCalledWith("listSaves", { query: { things: "1" } });
  expect(host.textContent).toContain("Wine bar");
  for (const [words, path] of [["Rooftop p1", "/places/p1"], ["Quiz night", "/events/e1"], ["Forest walk", "/activities/a1"]] as const) {
    await tap(words);
    expect(h.push).toHaveBeenLastCalledWith(path);
  }
});

it("a list that won't load says so and can be tried again; an empty one says how to save", async () => {
  broken.listSaves = new Error("offline");
  await mount();
  expect(host.textContent).toContain("We couldn't load what you saved.");
  broken = {};
  saves = [];
  await tap("Try again");
  expect(host.textContent).toContain("Nothing saved yet.");
});

it("a name that won't load keeps its row, and can be loaded again; one that is gone says so", async () => {
  broken = { getPlace: new Error("offline"), getEvent: Object.assign(new Error("gone"), { status: 404, code: "not_found" }) };
  await mount();
  expect(host.textContent).toContain("No longer listed");
  await tap("A place you saved");
  expect(h.push).toHaveBeenCalledWith("/places/p1");
  broken = {};
  await tap("Load the names again");
  expect(host.textContent).toContain("Rooftop p1");
});

it("shows 20 at a time, and looks up only the names on show", async () => {
  saves = Array.from({ length: 25 }, (_, i) => save(`s${i}`, { placeId: `n${i}` }));
  await mount();
  const asked = () => h.call.mock.calls.filter(([n]) => n === "getPlace").length;
  expect(asked()).toBe(20);
  expect(host.textContent).not.toContain("Rooftop n20");
  await tap("Show more");
  expect(asked()).toBe(25);
  expect(host.textContent).toContain("Rooftop n24");
});

it("someone who joined from a plan link is told, and nothing is asked", async () => {
  h.session = { state: { status: "signed-in", me: { id: "g1", kind: "guest" } }, api: { call: h.call } };
  await mount();
  expect(host.textContent).toContain("Saving places needs a full account.");
  expect(h.call).not.toHaveBeenCalled();
});
