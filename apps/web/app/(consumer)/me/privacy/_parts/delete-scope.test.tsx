// The delete-account words say only what private.delete_account does today: a plan with nobody else
// in it goes; a plan other people are in stays (the privacy notice still says otherwise).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => ({}), errorText: () => "error" }));

const { DeleteScope } = await import("./DataRights");

const words = renderToStaticMarkup(<DeleteScope />).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

describe("what deleting an account does, in words", () => {
  it("names what goes", () => {
    for (const w of ["account", "profile", "plans you alone are in", "votes", "messages", "saves", "private answers", "contact matches", "After 7 days"]) expect(words).toContain(w);
  });
  it("says plans other people are in stay", () => {
    expect(words).toContain("Plans other people are in stay for them.");
    expect(words).not.toMatch(/plans you organised|members are told/i);
  });
});
