// @vitest-environment jsdom
// Design review F18, F19, F21 on My account: one edge, one kind of switch, and an error says what happened and what is
// safe, next to what was tapped. Made-up person.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ApiCallError } from "@tonightly/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
const session = {
  state: { status: "signed-in", me: { id: "u1", kind: "member", firstName: "Amani", handle: "amani", saidUnder18: false, createdAt: "2026-12-01T10:00:00Z", deleteAt: null } },
  api: { call: h.call }, signOut: async () => undefined, setMe: vi.fn(),
};
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => session, errorText: (e: Error) => e.message }));
const { Me } = await import("@/src/consumer/me/Me");
const { stateWords } = await import("@/src/consumer/me/parts");

let root: Root;
let host: HTMLDivElement;
let fail: Record<string, Error | undefined>;
const devices = [{ id: "d1", platform: "web", method: "phone", current: true, lastUsedAt: "2026-12-10T10:00:00Z" }, { id: "d2", platform: "ios", method: "phone", current: false, lastUsedAt: "2026-12-09T10:00:00Z" }];
beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  fail = {};
  h.call.mockReset().mockImplementation((name: string) => fail[name] ? Promise.reject(fail[name]) : Promise.resolve(name === "listSessions" ? { sessions: devices } : name === "listSaves" ? { saves: [] } : { ...session.state.me }));
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });
const show = () => act(async () => root.render(<Me />));
const tap = (e: Element) => act(async () => (e as HTMLElement).click());
const button = (words: string, within: ParentNode = host) => [...within.querySelectorAll("button")].find((b) => b.textContent === words)!;

describe("My account's look", () => {
  it("every switch is the list row's switch, and every group sits on the page's one edge", async () => {
    await show();
    const switches = [...host.querySelectorAll('[role="switch"]')];
    expect(switches.map((s) => s.getAttribute("aria-label"))).toEqual(["Low data", "I'm under 18"]);
    for (const s of switches) expect(s.className).toBe("li3");
    expect(host.querySelector(".me-page")).toBeTruthy();
    // The old kit's cards and letters brought the second edge and the second letter style.
    expect(host.querySelectorAll(".c-panel-flat, [class*='tn-t-']")).toHaveLength(0);
  });
});

describe("My account's errors", () => {
  const no = new ApiCallError(400, "bad_request", "That handle is taken.");
  const lost = new ApiCallError(0, "network", "We can't reach Plansy right now.");
  const save = async () => {
    const field = host.querySelector<HTMLInputElement>('input[autocomplete="given-name"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "Zuri");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { field.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  };
  it.each([["refused", no, "We couldn't save your profile."], ["lost", lost, "Your profile may not be saved."]])("a save that was %s says only what is known, and that the words are still here", async (_w, e, words) => {
    await show();
    fail.updateMe = e;
    await save();
    expect(host.querySelector('#profile [role="alert"]')!.textContent).toBe(`${words} ${e.message} What you typed is still here.`);
    expect(host.querySelector<HTMLInputElement>('input[autocomplete="given-name"]')!.value).toBe("Zuri");
  });
  it("the under 18 switch says so in its own card, not in the profile form", async () => {
    await show();
    fail.updateMe = lost;
    await tap(host.querySelector('[role="switch"][aria-label="I\'m under 18"]')!);
    expect(host.querySelector("#profile")!.textContent).not.toContain("may not");
    expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(host.querySelector('[role="alert"]')!.textContent).toContain("\"I'm under 18\" may not be changed.");
  });
  it("devices that could not be read are not an empty list: it says so, and Try again reads them", async () => {
    fail.listSessions = lost;
    await show();
    const part = host.querySelector("#devices")!;
    expect(part.textContent).toContain("We couldn't load your devices");
    expect(part.textContent).toContain("You are still signed in here, and nothing was signed out.");
    fail.listSessions = undefined;
    await tap(button("Try again", part));
    expect(part.textContent).toContain("iPhone");
  });
  it("a sign-out of another device that failed says it may still be signed in", async () => {
    await show();
    fail.endSession = lost;
    await tap(button("Sign out", host.querySelector("#devices")!));
    expect(host.querySelector("#devices")!.textContent).toContain("That device may still be signed in.");
    expect(host.querySelector("#devices")!.textContent).toContain("iPhone");
  });
});

it("what a switch says is on: on, off, or never answered", () => {
  expect([true, false, undefined].map(stateWords)).toEqual(["On now.", "Off now.", "Not answered yet."]);
});
