// The venue page with a keyboard alone.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { calls, PLACE, world } from "./claim";
import { button, click, mount, press, type, until } from "./dom";
import { markUnsaved } from "../_lib/leave";

const push = vi.fn();
const HELD = [["Alt", { altKey: true }], ["Ctrl", { ctrlKey: true }], ["Cmd", { metaKey: true }]] as const;
vi.mock("next/navigation", () => ({ usePathname: () => "/venues/p1", useRouter: () => ({ push }) }));

const { VenueShell } = await import("../_components/Shell");
const { ClaimFlow } = await import("../_components/claim/ClaimFlow");
const radios = () => [...document.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
const checked = () => radios().filter((r) => r.getAttribute("aria-checked") === "true").map((r) => r.textContent);

describe("the choice cards", () => {
  beforeEach(() => { world.claims = []; calls.length = 0; });

  async function atMethod() {
    await mount(<ClaimFlow place={PLACE} />);
    await until(() => document.body.textContent?.includes("Yes, it's mine"));
    await click(button("Yes, it's mine"));
  }

  it("arrows move between the cards, pick them and skip one that is closed", async () => {
    await atMethod();
    const [code, link, docs] = radios() as [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement];
    expect(docs.disabled).toBe(true);
    code.focus();
    expect((await press(code, "ArrowDown")).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(link);
    expect(checked()[0]).toContain("A link from your website");
    await press(link, "ArrowDown"); // past the closed Documents card, round to the first
    expect(document.activeElement).toBe(code);
    await press(code, "ArrowUp");
    expect(document.activeElement).toBe(link);
    await press(link, "ArrowLeft");
    expect(document.activeElement).toBe(code);
    await press(code, "ArrowRight");
    expect(document.activeElement).toBe(link);
  });

  it("Tab reaches the group once, at the picked card", async () => {
    await atMethod();
    expect(radios().map((r) => r.tabIndex)).toEqual([0, -1, -1]);
  });

  it.each(HELD)("the arrows are left to the browser while %s is held", async (_key, held) => {
    await atMethod();
    const code = radios()[0]!;
    code.focus();
    for (const key of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]) expect((await press(code, key, held)).defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(code);
    expect(checked()[0]).toContain("A code by WhatsApp");
  });
});

describe("the sidebar", () => {
  const tab = (name: string) => document.querySelector<HTMLButtonElement>(`[role="tab"][aria-label="${name}"]`)!;
  async function shell(wide: boolean) {
    push.mockClear();
    await mount(<VenueShell placeId="p1" name="Saffron Yard" role="owner">x</VenueShell>);
    window.matchMedia = ((q: string) => ({ matches: wide && q === "(min-width: 1024px)" })) as typeof window.matchMedia;
    tab("Listing").focus();
  }

  it("Down and Up move through the sections, round both ends", async () => {
    await shell(true);
    expect((await press(tab("Listing"), "ArrowDown")).defaultPrevented).toBe(true);
    expect(push).toHaveBeenLastCalledWith("/venues/p1/menu");
    expect(document.activeElement).toBe(tab("Menu"));
    tab("Listing").focus();
    await press(tab("Listing"), "ArrowUp");
    expect(push).toHaveBeenLastCalledWith("/venues/p1/help");
    expect(document.activeElement).toBe(tab("Help"));
  });

  it("on a phone, where the tabs lie flat, Up and Down still scroll the page", async () => {
    await shell(false);
    expect((await press(tab("Listing"), "ArrowDown")).defaultPrevented).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });

  it("on a phone, Left and Right move through the tabs", async () => {
    await shell(false);
    expect((await press(tab("Listing"), "ArrowRight")).defaultPrevented).toBe(true);
    expect(push).toHaveBeenLastCalledWith("/venues/p1/menu");
    expect(document.activeElement).toBe(tab("Menu"));
  });

  it.each(HELD)("the arrows are left to the browser while %s is held", async (_key, held) => {
    await shell(true);
    for (const key of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]) expect((await press(tab("Listing"), key, held)).defaultPrevented).toBe(false);
    expect(push).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(tab("Listing"));
  });

  // The address stays on Listing here: the next page has not opened yet when the second key comes.
  it.each([["Down then Up", "ArrowDown", "ArrowUp"], ["Right then Left", "ArrowRight", "ArrowLeft"]])("%s at once: the page goes back with the focus", async (_what, there, back) => {
    await shell(true);
    await press(tab("Listing"), there);
    expect(push.mock.calls).toEqual([["/venues/p1/menu"]]);
    await press(document.activeElement!, back);
    expect(document.activeElement).toBe(tab("Listing"));
    expect(push.mock.calls).toEqual([["/venues/p1/menu"], ["/venues/p1"]]);
  });

  it("a click on the section that is open goes nowhere", async () => {
    await shell(true);
    await click(tab("Listing"));
    expect(push).not.toHaveBeenCalled();
  });

  describe("with changes not saved", () => {
    afterEach(() => markUnsaved("test", false));
    it.each(["ArrowDown", "ArrowRight", "click"])("%s asks first: stay keeps the page and the focus, leave goes on", async (how) => {
      await shell(true);
      markUnsaved("test", true);
      const confirm = vi.fn(() => false);
      window.confirm = confirm;
      const go = () => (how === "click" ? click(tab("Menu")) : press(tab("Listing"), how));
      await go();
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(push).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(tab("Listing"));
      confirm.mockReturnValue(true);
      await go();
      expect(confirm).toHaveBeenCalledTimes(2);
      expect(push.mock.calls).toEqual([["/venues/p1/menu"]]);
    });
  });
});

// pwfix36 (p13n7): after a step, focus is on the new step's heading; Enter in a box goes on.
describe("the claim steps", () => {
  beforeEach(() => { world.claims = []; calls.length = 0; });

  it("moves focus to each new step's heading, and Enter in the link box goes on", async () => {
    await mount(<ClaimFlow place={PLACE} />);
    await until(() => document.body.textContent?.includes("Yes, it's mine"));
    expect(document.activeElement).toBe(document.body); // arriving does not steal focus
    await click(button("Yes, it's mine"));
    expect(document.activeElement?.textContent).toBe("How will you prove it's yours?");
    await click(radios()[1]!);
    const box = document.querySelector<HTMLInputElement>('input[type="url"]')!;
    await type(box, "https://saffron.example/about");
    box.focus();
    await press(box, "Enter");
    expect(document.activeElement?.textContent).toBe("Venue terms");
    await click(button("Back"));
    expect(document.activeElement?.textContent).toBe("How will you prove it's yours?");
  });
});
