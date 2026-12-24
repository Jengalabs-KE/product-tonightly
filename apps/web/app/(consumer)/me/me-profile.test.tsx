// @vitest-environment jsdom
// Me: clearing the name or handle never says "Saved."; Want to go opens; no dead Groups row. Made-up person.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ call: vi.fn(), push: vi.fn(), setMe: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push, replace: vi.fn() }) }));
const session = {
  state: { status: "signed-in", me: { id: "u1", kind: "member", firstName: "Amani", handle: "amani", declared18Plus: true, createdAt: "2026-12-01T10:00:00Z", deleteAt: null } },
  api: { call: h.call }, signOut: async () => undefined, setMe: h.setMe,
};
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => session, errorText: () => "error" }));
const { Me } = await import("@/src/consumer/me/Me");

let root: Root;
let host: HTMLDivElement;
beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  h.push.mockReset();
  h.call.mockReset().mockImplementation((name: string) =>
    name === "listSaves" ? Promise.resolve({ saves: [{ id: "s1" }] }) : name === "listSessions" ? Promise.resolve({ sessions: [] }) : name === "listCrews" ? Promise.resolve({ crews: [{ id: "c1" }] })
      : name === "updateMe" ? Promise.resolve({ ...session.state.me }) : new Promise(() => undefined));
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root.render(<Me />));
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

const field = (label: string) => host.querySelector<HTMLInputElement>(`#${CSS.escape([...host.querySelectorAll("label")].find((l) => l.textContent === label)!.htmlFor)}`)!;
const type = (label: string, v: string) => act(async () => {
  const el = field(label);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
});
const save = () => act(async () => { field("First name").form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
const updates = () => h.call.mock.calls.filter(([n]) => n === "updateMe").map(([, r]) => (r as { body: unknown }).body);

describe("your name and handle", () => {
  it.each([["First name", "Your first name can't be empty."], ["Handle", "Your handle can't be empty."]])("a cleared %s says it can't be empty, and nothing is sent", async (label, words) => {
    await type(label, "");
    await save();
    expect(host.textContent).toContain(words);
    expect(field(label).getAttribute("aria-invalid")).toBe("true");
    expect(host.textContent).not.toContain("Saved.");
    expect(updates()).toEqual([]);
  });

  it("a cleared handle holds back a new name too, so nothing is half saved", async () => {
    await type("First name", "Zuri");
    await type("Handle", "");
    await save();
    expect(updates()).toEqual([]);
  });

  it("a real change is sent and says Saved.; no change does not", async () => {
    await save();
    expect(host.textContent).toContain("Nothing to save");
    expect(host.textContent).not.toContain("Saved.");
    await type("Handle", "amani.k");
    await save();
    expect(updates()).toEqual([{ handle: "amani.k" }]);
    expect(host.textContent).toContain("Saved.");
    await type("Handle", "");
    expect(host.textContent).not.toContain("Saved.");
  });
});

describe("the rows on Me", () => {
  it("Want to go opens the list, and every row that looks like one does something", async () => {
    const row = [...host.querySelectorAll<HTMLElement>("button.li3")].find((b) => b.textContent!.startsWith("Want to go"))!;
    expect(row.textContent).toContain("1");
    await act(async () => row.click());
    expect(h.push).toHaveBeenCalledWith("/me/want-to-go");
    expect(host.textContent).not.toContain("Groups");
    expect([...host.querySelectorAll(".li3")].filter((r) => r.tagName !== "BUTTON").map((r) => r.getAttribute("data-testid"))).toEqual(["me-card"]);
  });
});
