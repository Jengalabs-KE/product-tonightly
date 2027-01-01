// @vitest-environment jsdom
// The privacy page never shows a switch before the person's real answers are known. Made-up person.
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

const yes = (type: string) => ({ type, granted: true, wordingVersion: "v1", surface: "t", at: "2026-12-01T10:00:00Z" });
let down: boolean;
let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  down = true;
  api.call.mockReset().mockImplementation(async (name: string) => {
    if (down) throw new Error("offline");
    if (name === "listConsents") return { consents: [yes("notifications"), yes("whatsapp_reminders"), yes("contacts")] };
    if (name === "getMyProfile") return { privacy: { visits: "friends", takes: "friends", plans: "friends", hideFromSearch: false } };
    return new Promise(() => undefined);
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

const mount = () => act(async () => root.render(<PrivacyScreen />));
const switches = () => [...host.querySelectorAll<HTMLElement>("[role=switch]")];
const sw = (label: string) => switches().find((s) => s.getAttribute("aria-label") === label)!;
const card = (id: string) => host.querySelector<HTMLElement>(`[aria-labelledby="${id}-h"], #${id}`)!;
const again = (id: string) => act(async () => [...card(id).querySelectorAll("button")].find((b) => b.textContent === "Try again")!.click());

describe("Me > Privacy before the answers are known", () => {
  it("shows no switch while they load", async () => {
    api.call.mockImplementation(() => new Promise(() => undefined));
    await mount();
    expect(switches()).toHaveLength(0);
    for (const w of ["Contacts", "Location", "Health facts", "Notifications", "WhatsApp reminders"]) expect(host.textContent).toContain(w);
  });

  it("server down: no switch, words in every card, each error once with its Try again; then the real answers", async () => {
    await mount();
    expect(switches()).toHaveLength(0);
    for (const id of ["who", "consents"]) expect(card(id).textContent, id).toMatch(/couldn't load.*Try again/);
    // The same answers as above: a line, not the same error and button a second time (F19).
    expect(card("allow").textContent).toBe("What else you allowThese didn't load either.");
    expect(host.textContent!.match(/couldn't load your answers/g)).toHaveLength(1);
    expect(card("allow").querySelector("button")).toBeNull();
    down = false;
    await again("consents");
    expect(sw("Notifications").getAttribute("aria-checked")).toBe("true");
    expect(sw("WhatsApp reminders").getAttribute("aria-checked")).toBe("true");
    expect(sw("News from Plansy").getAttribute("aria-checked")).toBe("false");
    expect(sw("Contacts").getAttribute("aria-checked")).toBe("true");
    await again("who");
    expect(sw("Hide me from search")).toBeTruthy();
  });

  it("an answer that may not have been saved is checked, and its switch goes if the check fails too", async () => {
    down = false;
    await mount();
    down = true;
    await act(async () => sw("Notifications").click());
    expect(host.textContent).toContain("That didn't work.");
    expect(sw("Notifications")).toBeUndefined();
    down = false;
    await again("consents");
    expect(sw("Notifications").getAttribute("aria-checked")).toBe("true");
  });

  it("the switch moves at the tap; its words say only what is on record", async () => {
    down = false;
    let answer!: (r: unknown) => void;
    await mount();
    const usual = api.call.getMockImplementation()!;
    api.call.mockImplementation((name: string) => (name === "recordConsent" ? new Promise((r) => { answer = r; }) : usual(name)));
    await act(async () => sw("Notifications").click());
    expect(sw("Notifications").getAttribute("aria-checked")).toBe("false");
    expect(sw("Notifications").textContent).toContain("On now.");
    await act(async () => answer({}));
    expect(sw("Notifications").textContent).toContain("Off now.");
  });

  it("has one kind of switch, and each says what is on now, off, or never answered (design review F18)", async () => {
    down = false;
    await mount();
    expect(switches().length).toBeGreaterThanOrEqual(9);
    for (const s of switches()) expect(s.className, s.getAttribute("aria-label")!).toBe("li3");
    expect(sw("Notifications").textContent).toContain("On now. Votes closing");
    // Not open yet, so not "on" (the yes is on record).
    expect(sw("Contacts").textContent).toContain("You said yes. Finding friends from contacts opens soon.");
    expect(sw("Contacts").textContent).not.toContain("On now.");
    expect(sw("News from Plansy").textContent).toContain("Not answered yet.");
    expect(sw("Hide me from search").textContent).toContain("Off now. People can still add you with your plan link or code.");
    expect(sw("Tilly, the AI helper").textContent).toContain("You haven't answered yet, so we ask you before your first question, except on a plan link.");
  });
});
