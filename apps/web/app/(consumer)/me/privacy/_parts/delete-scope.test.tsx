// The delete-account words say only what private.delete_account does today: a plan with other members
// stays; one where everyone else only used the link goes (the privacy notice still says otherwise).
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
  it("says which shared plans stay and which are deleted", () => {
    expect(words).toContain("Plans with other members stay for them. If you organise one, someone else in it takes over now and everyone in it is told; you don't get it back if you keep your account.");
    expect(words).toContain("Plans where everyone else only used the link are deleted.");
    expect(words).not.toMatch(/other people are in stay|plans you organised/i);
  });
  it("says what is kept", () => {
    expect(words).toContain("Your part of a shared bill stays for the others, without your name.");
    expect(words).toContain("We keep only what the law needs: booking and payment records, proof of your consents, and reports of abuse.");
  });
});
