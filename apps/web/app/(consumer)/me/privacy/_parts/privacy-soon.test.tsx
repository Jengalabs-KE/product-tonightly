// @vitest-environment jsdom
// Finding friends is not built yet: the web says so and asks for no yes, as the phone does. A save or a
// failure is said inside the card that was used. Made-up person.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({
  useSession: () => ({ state: { status: "signed-in", me: { id: "u1", kind: "member", deleteAt: null } }, api, signOut: async () => undefined }),
  errorText: () => "That didn't work.",
  deviceId: () => "device-1",
}));
const { PrivacyScreen } = await import("./PrivacyScreen");

let contacts: boolean;
let failWrites: boolean;
let root: Root;
let host: HTMLDivElement;
const written = () => api.call.mock.calls.filter((c) => c[0] === "recordConsent").map((c) => c[1]);
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  contacts = false;
  failWrites = false;
  api.call.mockReset().mockImplementation(async (name: string) => {
    if (name === "listConsents") return { consents: contacts ? [{ type: "contacts", granted: true, wordingVersion: "c-con-1", surface: "t", at: "2026-12-01T10:00:00Z" }] : [] };
    if (name === "getMyProfile") return { privacy: { visits: "friends", takes: "friends", plans: "friends", hideFromSearch: false } };
    if (name === "recordConsent" || name === "updateMyProfile") { if (failWrites) throw new Error("no"); return {}; }
    return new Promise(() => undefined);
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

const mount = () => act(async () => root.render(<PrivacyScreen />));
const sw = (label: string) => host.querySelector<HTMLElement>(`[role=switch][aria-label="${label}"]`);
const tap = (el: HTMLElement) => act(async () => el.click());
const card = (id: string) => host.querySelector<HTMLElement>(`[aria-labelledby="${id}-h"], #${id}`)!;

describe("Me > Privacy: contacts", () => {
  it("off: says opens soon, asks nothing and records nothing", async () => {
    await mount();
    expect(card("consents").textContent).toContain("Finding friends from contacts opens soon.");
    const s = sw("Contacts");
    if (s) await tap(s);
    expect(host.querySelector('[data-testid="ask-contacts"]')).toBeNull();
    expect(host.textContent).not.toContain("Find my friends");
    expect(written()).toEqual([]);
  });

  it("an earlier yes can still be taken back", async () => {
    contacts = true;
    await mount();
    await tap(sw("Contacts")!);
    const off = [...host.querySelectorAll("button")].find((b) => b.textContent === "Turn off and delete")!;
    await tap(off);
    expect(written()).toMatchObject([{ body: { type: "contacts", granted: false } }]);
  });
});

describe("Me > Privacy: a yes for contacts given before", () => {
  it("stays as it is until it is taken back, and is then not asked for again", async () => {
    contacts = true;
    await mount();
    expect(sw("Contacts")!.getAttribute("aria-checked")).toBe("true");
    expect(card("consents").textContent).toContain("Finding friends from contacts opens soon.");
    expect(written()).toEqual([]);
    await tap(sw("Contacts")!);
    contacts = false;
    await tap([...host.querySelectorAll("button")].find((b) => b.textContent === "Turn off and delete")!);
    expect(written()).toMatchObject([{ body: { type: "contacts", granted: false } }]);
    expect(sw("Contacts")!.getAttribute("aria-checked")).toBe("false");
    await tap(sw("Contacts")!);
    expect(host.querySelector('[data-testid="ask-contacts"]')).toBeNull();
    expect(written()).toHaveLength(1);
  });
});

describe("Me > Privacy: notes stay by the switch", () => {
  it("a failed save says so inside its card", async () => {
    failWrites = true;
    await mount();
    await tap(sw("Notifications")!);
    expect(card("allow").textContent).toContain("That didn't work.");
    await tap(sw("Hide me from search")!);
    expect(card("who").textContent).toContain("That didn't work.");
    expect(card("allow").textContent).not.toContain("That didn't work.");
  });

  it("a save says so inside its card", async () => {
    await mount();
    await tap(sw("Notifications")!);
    expect(card("allow").textContent).toContain("Thanks. You can change this any time.");
  });
});
