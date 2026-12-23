// @vitest-environment jsdom
// The Save button of place, event and thing-to-do pages. Made-up ids; nothing is sent anywhere.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("../session/SessionProvider", () => ({
  errorText: (e: unknown) => (e as Error).message,
  useSession: () => ({ state: { status: "signed-in", me: { kind: "member" } }, api }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const { SaveButton } = await import("./PlaceActions");

const ID = "00000000-0000-4000-8000-000000000001";
const SAVE_ID = "00000000-0000-4000-8000-0000000000f1";
const TARGETS = [
  { kind: "place", placeId: ID },
  { kind: "event", eventId: ID },
  { kind: "activity", activityId: ID },
] as const;

let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  api.call.mockReset();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const button = () => host.querySelector("button")!;
const mount = async (target: (typeof TARGETS)[number]) => act(async () => root.render(<SaveButton target={target} name="Made-up thing" />));
const press = async () => act(async () => button().click());

describe("the Save button, for a keyboard and a screen reader", () => {
  it("stays focusable while it saves, and ignores a second press", async () => {
    let answer!: (v: unknown) => void;
    api.call.mockImplementation((name: string) => (name === "listSaves" ? Promise.resolve({ saves: [] }) : new Promise((r) => (answer = r))));
    await mount(TARGETS[0]);
    button().focus();
    await press();
    expect(button().disabled).toBe(false);
    expect(button().getAttribute("aria-busy")).toBe("true");
    expect(document.activeElement).toBe(button());
    await press();
    expect(api.call.mock.calls.filter(([n]) => n === "createSave")).toHaveLength(1);
    await act(async () => answer({ save: { id: SAVE_ID } }));
    expect(button().getAttribute("aria-busy")).toBeNull();
    expect(button().getAttribute("aria-label")).toBe("Saved Made-up thing. Unsave");
    expect(document.activeElement).toBe(button());
  });

  for (const target of TARGETS) {
    it(`saves and unsaves a ${target.kind} with the same names and pressed state`, async () => {
      api.call.mockImplementation((name: string) =>
        Promise.resolve(name === "listSaves" ? { saves: [] } : name === "createSave" ? { save: { id: SAVE_ID } } : { ok: true }));
      await mount(target);
      const state = () => [button().getAttribute("aria-label"), button().getAttribute("aria-pressed")];
      expect(state()).toEqual(["Save Made-up thing", "false"]);
      expect(button().tabIndex).toBe(0);
      await press();
      expect(state()).toEqual(["Saved Made-up thing. Unsave", "true"]);
      await press();
      expect(state()).toEqual(["Save Made-up thing", "false"]);
      const body = Object.fromEntries(Object.entries(target).filter(([k]) => k !== "kind"));
      expect(api.call).toHaveBeenCalledWith("createSave", { body });
      expect(api.call).toHaveBeenCalledWith("deleteSave", { params: { saveId: SAVE_ID } });
    });
  }
});
