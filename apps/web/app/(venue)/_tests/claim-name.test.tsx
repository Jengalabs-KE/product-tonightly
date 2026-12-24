// The first name a venue person types in the claim becomes their account's first name, and the form says so.
import { beforeEach, describe, expect, it } from "vitest";
import { calls, PLACE, world } from "./claim";
import { button, click, mount, until } from "./dom";

const { useVenueSession } = await import("../_lib/session");
const { ClaimFlow } = await import("../_components/claim/ClaimFlow");
const text = () => document.body.textContent ?? "";

describe("the first name in a venue claim", () => {
  beforeEach(() => { world.claims = []; calls.length = 0; });

  it("says who sees it", async () => {
    const s = useVenueSession() as unknown as { state: { me: { firstName: string | null } } };
    s.state.me.firstName = null;
    try {
      await mount(<ClaimFlow place={PLACE} />);
      await until(() => text().includes("Yes, it's mine"), "the start");
      await click(button("Yes, it's mine"));
      expect(text()).toContain("Your first name");
      expect(text()).toContain("It becomes the name on your Plansy account, so people see it on your plans, Takes and comments.");
      expect(text()).not.toMatch(/never see it/i);
    } finally {
      s.state.me.firstName = "Asha";
    }
  });
});
