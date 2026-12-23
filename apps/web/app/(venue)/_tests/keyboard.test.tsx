// The venue page with a keyboard alone.
import { beforeEach, describe, expect, it } from "vitest";
import { calls, PLACE, world } from "./claim";
import { button, click, mount, press, until } from "./dom";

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
});
