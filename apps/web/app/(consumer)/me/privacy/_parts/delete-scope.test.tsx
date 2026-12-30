// The delete-account words say only what private.delete_account does today: a plan with other members
// stays; one where everyone else only used the link goes (the privacy notice still says otherwise).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => ({}), errorText: () => "error" }));

const { DeleteScope } = await import("./DataRights");

const flat = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
const words = flat(renderToStaticMarkup(<DeleteScope />));
const PARTY = "A party you host that others have joined or answered stays for them. If it is still to come, it is called off when your account is deleted, and those coming are told. Your answer to a party, with your first name, stays on its guest list until your account is deleted.";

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
    expect(words).toContain("Things you typed for others, such as a note on a suggestion or a friend's name, can stay in their plans.");
    expect(words).toContain("We also keep some records, such as booking and payment records, proof of your consents, and reports of abuse.");
    expect(words).not.toContain("We keep only what the law needs");
  });
  it("says when a shared plan is called off", () => {
    expect(words).toContain("If none of the others can take it over, it is called off when your account is deleted.");
  });
  it("speaks of a party only when parties are on", () => {
    expect(words).not.toMatch(/\bpart(y|ies)\b/i);
    expect(flat(renderToStaticMarkup(<DeleteScope parties />))).toContain(PARTY);
  });
});
