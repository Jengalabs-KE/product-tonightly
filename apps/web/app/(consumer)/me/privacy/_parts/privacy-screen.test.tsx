// Me > Privacy (plan/17 T9 and T10): deletion, download, consent for contacts and location, and sign out
// everywhere are all on the page; a person back while their deletion is pending sees the rights, not devices.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({
  state: { status: "signed-in", me: { id: "u1", kind: "member", firstName: "Amani", deleteAt: null as string | null } },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined, replace: () => undefined }) }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({
  useSession: () => ({ state: session.state, api: { call: () => new Promise(() => undefined) }, signOut: async () => undefined }),
  errorText: () => "error",
  deviceId: () => "device-1",
}));

const { PrivacyScreen } = await import("./PrivacyScreen");

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("Me > Privacy on the web", () => {
  it("shows consent for contacts and location, download, delete and sign out everywhere", () => {
    session.state.me.deleteAt = null;
    const t = text(renderToStaticMarkup(<PrivacyScreen />));
    expect(t).toContain("Contacts");
    expect(t).toContain("Location");
    expect(t).toContain("Health facts");
    expect(t).toContain("Privacy and consents");
    expect(t).toContain("Download my data");
    expect(t).toContain("Delete my account");
    expect(t).toContain("Sign out everywhere");
    expect(t).toContain("Signed-in devices");
  });

  it("keeps the 7-day promise in the words (no 'few minutes', no 'write to support')", () => {
    const t = text(renderToStaticMarkup(<PrivacyScreen />));
    expect(t).not.toMatch(/few minutes|write to support/i);
  });

  it("says what your crew sees, and what vote totals show", () => {
    const t = text(renderToStaticMarkup(<PrivacyScreen />));
    expect(t).toContain("Your budget, no-gos and allergies are never shown to your crew.");
    expect(t).toContain("They see vote totals without names, but in a small plan the totals can show how each person voted.");
  });

  it("while deletion is pending, the rights stay and the devices card goes (those routes refuse the account)", () => {
    session.state.me.deleteAt = "2026-12-15T10:00:00.000Z";
    const t = text(renderToStaticMarkup(<PrivacyScreen />));
    expect(t).toContain("Delete my account");
    expect(t).not.toContain("Signed-in devices");
    session.state.me.deleteAt = null;
  });
});
