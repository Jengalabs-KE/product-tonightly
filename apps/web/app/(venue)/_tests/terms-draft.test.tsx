// While the full venue terms have blanks: the page says they are a draft, and nothing accepts them.
import { VENUE_TERMS, VENUE_TERMS_NOT_FINAL } from "@tonightly/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { calls, PLACE, world } from "./claim";
import { button, click, mount, until } from "./dom";

vi.mock("../_components/TermsTopBar", () => ({ TermsTopBar: () => null }));
const { ClaimFlow } = await import("../_components/claim/ClaimFlow");
const { default: TermsPage } = await import("../venues/terms/page");

const LINE = "Our venue terms are not final yet; we will write to you";
const text = () => document.body.textContent ?? "";

describe("venue terms still a draft", () => {
  beforeEach(() => { world.claims = []; calls.length = 0; });

  it("shows the full terms as a draft", () => {
    expect(VENUE_TERMS_NOT_FINAL).toBe(LINE);
    const html = renderToStaticMarkup(<TermsPage />);
    expect(html).toContain("Draft.");
    expect(html).toContain(LINE);
  });

  it("says on the first screen that no claim can be sent", async () => {
    await mount(<ClaimFlow place={PLACE} />);
    await until(() => text().includes("Yes, it's mine"), "the start");
    expect(text()).toContain("Claims cannot be sent yet, because our venue terms are not final.");
    expect(text()).not.toContain("It takes about 10 minutes.");
  });

  it("closes the accept step of the claim", async () => {
    await mount(<ClaimFlow place={PLACE} />);
    await until(() => text().includes("Yes, it's mine"), "the start");
    await click(button("Yes, it's mine"));
    await click(button("Next"));
    expect(text()).toContain("Three promises first");
    expect(text()).toContain(LINE);
    expect(document.querySelector('input[type="checkbox"]')).toBeNull();
    expect([...document.querySelectorAll("button")].map((b) => b.textContent)).toEqual(expect.not.arrayContaining(["Next", "Send my claim"]));
    expect(calls.map((c) => c.name)).not.toContain("startVenueClaim");
  });

  it("is one switch: open, the box is back", async () => {
    VENUE_TERMS.final = true;
    try {
      await mount(<ClaimFlow place={PLACE} />);
      await until(() => text().includes("Yes, it's mine"), "the start");
      await click(button("Yes, it's mine"));
      await click(button("Next"));
      expect(document.querySelector('input[type="checkbox"]')).not.toBeNull();
      expect(text()).not.toContain(LINE);
    } finally {
      VENUE_TERMS.final = false;
    }
  });
});
