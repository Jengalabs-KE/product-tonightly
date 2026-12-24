// pwfix36 (p13n6): beside "is yours", the listing card says Claimed at once.
import { describe, expect, it, vi } from "vitest";
import { PLACE, world } from "./claim";
import { mount, until } from "./dom";

vi.mock("next/navigation", () => ({ usePathname: () => "/venues/claim/p1", useRouter: () => ({ push: vi.fn() }) }));
const { ClaimFlow } = await import("../_components/claim/ClaimFlow");
const card = () => document.querySelector('aside[aria-label="The listing"]')?.textContent ?? "";

describe("a claim that is done", () => {
  it("the card says Claimed after done", async () => {
    world.claims = [{ id: "c1", placeId: "p1", method: "code", status: "verified", createdAt: "2026-12-01T00:00:00Z", whatsappBookings: false }];
    const page = await mount(<ClaimFlow place={PLACE} />);
    await until(() => document.body.textContent?.includes("is yours"));
    expect(card()).not.toContain("Not claimed");
    expect(card()).toContain("Claimed");
    await page.unmount();
  });
});
