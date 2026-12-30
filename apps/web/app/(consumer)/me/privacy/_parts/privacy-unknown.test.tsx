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

  it("server down: no switch, words and Try again in every card; then the real answers", async () => {
    await mount();
    expect(switches()).toHaveLength(0);
    for (const id of ["who", "consents", "allow"]) expect(card(id).textContent, id).toMatch(/couldn't load.*Try again/);
    down = false;
    await again("allow");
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
    await again("allow");
    expect(sw("Notifications").getAttribute("aria-checked")).toBe("true");
  });

  it("has one kind of switch, and each says what is on now, off, or never answered (design review F18)", async () => {
    down = false;
    await mount();
    expect(switches().length).toBeGreaterThanOrEqual(9);
    for (const s of switches()) expect(s.className, s.getAttribute("aria-label")!).toBe("li3");
    expect(sw("Notifications").textContent).toContain("On now. Votes closing");
    expect(sw("Contacts").textContent).toContain("On now.");
    expect(sw("News from Plansy").textContent).toContain("Not answered yet.");
    expect(sw("Hide me from search").textContent).toContain("Off now. People can still add you with your plan link or code.");
    expect(sw("Tilly, the AI helper").textContent).toContain("You haven't answered yet, so Tilly still answers you on this website.");
  });
});
