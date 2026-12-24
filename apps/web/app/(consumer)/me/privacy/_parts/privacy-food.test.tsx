// @vitest-environment jsdom
// Food needs on the privacy page: the form shows what is saved, and adding one need keeps the rest. Made-up person.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { foodChanges, foodForm, foodSave } from "@/src/consumer/session/onboarding";

const api = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({
  useSession: () => ({ state: { status: "signed-in", me: { id: "u1", kind: "member", deleteAt: null } }, api, signOut: async () => undefined }),
  errorText: () => "error",
  deviceId: () => "device-1",
}));
const { PrivacyScreen } = await import("./PrivacyScreen");

type Lists = { allergies: string[]; diet: string[]; faithRules: string[] };
let saved: Lists | null;
let agreed: boolean;
let readFails: boolean;
/** Saved on another device just before the next save arrives. */
let changeFirst: Lists | null;
let root: Root;
let host: HTMLDivElement;

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  saved = { allergies: ["peanut", "tree_nut"], diet: [], faithRules: [] };
  agreed = true;
  readFails = false;
  changeFirst = null;
  // As the API does: PUT replaces each list it is sent.
  api.call.mockReset().mockImplementation(async (name: string, req?: { body: Partial<Lists> & { granted?: boolean } }) => {
    if (name === "listConsents") return { consents: agreed ? [{ type: "sensitive_profile", granted: true, wordingVersion: "c-sen-1", surface: "t", at: "2026-12-01T10:00:00Z" }] : [] };
    if (name === "recordConsent") { agreed = req!.body.granted!; return {}; }
    if (name === "getMySensitive") { if (readFails) throw new Error("offline"); return { sensitive: saved }; }
    if (name === "putMySensitive") { if (changeFirst) { saved = changeFirst; changeFirst = null; } const { was, ...lists } = req!.body as Partial<Lists> & { was?: Lists }; if (JSON.stringify(was) !== JSON.stringify(saved ?? { allergies: [], diet: [], faithRules: [] })) throw new Error("conflict"); saved = { ...(saved ?? { allergies: [], diet: [], faithRules: [] }), ...lists }; return { sensitive: saved }; }
    return new Promise(() => undefined);
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

const mount = () => act(async () => root.render(<PrivacyScreen />));
const button = (words: string) => [...host.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent!.trim().startsWith(words))!;
const tap = (words: string) => act(async () => button(words).click());
const chip = (words: string) => [...host.querySelectorAll<HTMLElement>('[aria-label="Food needs"] button')].find((b) => b.textContent!.includes(words))!;
const on = (words: string) => ["aria-pressed", "aria-selected", "aria-checked"].some((a) => chip(words).getAttribute(a) === "true");
const puts = () => api.call.mock.calls.filter(([n]) => n === "putMySensitive");

describe("food needs on Me > Privacy", () => {
  it("opens with the saved need ticked, and adding Halal keeps the nut allergy", async () => {
    await mount();
    await tap("Food needs");
    expect(on("Nut allergy")).toBe(true);
    expect(on("Halal")).toBe(false);
    await act(async () => chip("Halal").click());
    await tap("Save");
    expect(saved).toEqual({ allergies: ["peanut", "tree_nut"], diet: [], faithRules: ["halal"] });
    expect(host.textContent).toContain("Saved, with your yes.");
  });

  it("unticking the last need removes it", async () => {
    await mount();
    await tap("Food needs");
    await act(async () => chip("Nut allergy").click());
    await tap("Save");
    expect(saved).toEqual({ allergies: [], diet: [], faithRules: [] });
  });

  it("keeps and shows what was set in the app, and a need added elsewhere while the form was open", async () => {
    saved = { allergies: ["peanut", "shellfish"], diet: ["vegan"], faithRules: [] };
    await mount();
    await tap("Food needs");
    for (const w of ["Vegan", "Peanut allergy", "Shellfish allergy"]) expect(on(w), w).toBe(true);
    expect(on("Nut allergy")).toBe(false);
    saved = { ...saved, allergies: [...saved.allergies, "sesame"] };
    await act(async () => chip("Halal").click());
    await tap("Save");
    expect(saved).toEqual({ allergies: ["peanut", "shellfish", "sesame"], diet: ["vegan"], faithRules: ["halal"] });
  });

  it("a change on another device in the moment of the save is not lost: the page says it failed, and Save again keeps both", async () => {
    await mount();
    await tap("Food needs");
    await act(async () => chip("Halal").click());
    changeFirst = { allergies: ["peanut", "tree_nut", "sesame"], diet: [], faithRules: [] };
    await tap("Save");
    expect(host.textContent).toContain("error");
    expect(saved).toEqual({ allergies: ["peanut", "tree_nut", "sesame"], diet: [], faithRules: [] });
    await tap("Save");
    expect(saved).toEqual({ allergies: ["peanut", "tree_nut", "sesame"], diet: [], faithRules: ["halal"] });
  });

  it("Save with no change says nothing changed, and sends nothing", async () => {
    await mount();
    await tap("Food needs");
    await tap("Save");
    expect(host.textContent).toContain("Nothing changed.");
    expect(host.textContent).not.toContain("Saved, with your yes.");
    expect(puts()).toHaveLength(0);
  });

  it("when what is saved can't be loaded there is nothing to save over it; Try again brings the form", async () => {
    readFails = true;
    await mount();
    await tap("Food needs");
    expect(host.textContent).toContain("We couldn't load what you saved");
    expect(host.querySelector('[aria-label="Food needs"]')).toBeNull();
    expect((button("Save") as HTMLButtonElement).disabled).toBe(true);
    readFails = false;
    await tap("Try again");
    expect(on("Nut allergy")).toBe(true);
  });
});

describe("the food form's rules", () => {
  it("nothing saved: only the usual chips, none ticked", () => {
    const f = foodForm(null);
    expect(f.on).toEqual([]);
    expect(f.chips.map((c) => c.key)).toEqual(["halal", "vegetarian", "no_pork", "nut_allergy", "gluten_free"]);
  });
  it("taking off a need that was put on here keeps the peanut that was there before it", () => {
    const f = foodForm({ allergies: ["peanut"], diet: [], faithRules: [] });
    const now = { allergies: ["peanut", "tree_nut"], diet: [], faithRules: [] };
    expect(foodSave(now, f.chips, f.on, ["nut_allergy", "nut_allergy"])).toEqual({ allergies: ["peanut"], diet: [], faithRules: [], was: now });
  });
  it("unticking Nut allergy keeps the peanut that was saved on its own", () => {
    const f = foodForm({ allergies: ["peanut"], diet: [], faithRules: [] });
    const both = [...f.on, "nut_allergy"];
    expect(foodChanges({ allergies: ["peanut"], diet: [], faithRules: [] }, f.chips, f.on, both)?.allergies).toEqual(["peanut", "tree_nut"]);
    expect(foodChanges({ allergies: ["peanut", "tree_nut"], diet: [], faithRules: [] }, f.chips, both, f.on)?.allergies).toEqual(["peanut"]);
  });
});
