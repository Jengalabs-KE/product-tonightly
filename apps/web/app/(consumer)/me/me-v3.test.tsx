// pb6 web: Me on the v3 kit. Profile row, real counts ("–" when one fails, nothing while loading), Appearance as three
// choices, Low data, Privacy and consents, and the account rows that were there before (profile, devices, sign out).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { countText } from "@/src/consumer/me/Me";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined, replace: () => undefined }) }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({
  useSession: () => ({
    state: { status: "signed-in", me: { id: "u1", kind: "member", firstName: "Amani", handle: "amani", declared18Plus: true, createdAt: "2026-12-01T10:00:00Z", deleteAt: null } },
    api: { call: () => new Promise(() => undefined) },
    signOut: async () => undefined,
    setMe: () => undefined,
  }),
  errorText: () => "error",
}));

const { Me } = await import("@/src/consumer/me/Me");
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

describe("Me on the web (v3)", () => {
  it("counts: the number, – when it failed, nothing while loading", () => {
    expect(countText({ n: 3 })).toBe("3");
    expect(countText({ failed: true })).toBe("–");
    expect(countText({})).toBeUndefined();
  });

  it("shows the profile row, the groups and the account rows; no Kit or Art rows", () => {
    const t = text(renderToStaticMarkup(<Me />));
    for (const w of ["Amani", "Want to go", "Groups", "Plans", "Takes", "What friends said, and your own", "Seen", "Appearance", "System", "Light", "Dark", "Dark is grey, never black", "Low data", "Privacy and consents", "Your profile", "Signed in on", "Sign out"]) {
      expect(t, w).toContain(w);
    }
    expect(t).not.toMatch(/Nairobi art set|\bKit\b/);
  });

  it("System is the chosen theme on the first paint", () => {
    const html = renderToStaticMarkup(<Me />);
    // The chosen row carries the kit's tick and its spoken ", chosen"; the others do not.
    const rows = html.split('class="li3"').filter((r) => /(System|Light|Dark)<\//.test(r));
    const chosen = rows.filter((r) => r.includes(", chosen"));
    expect(chosen).toHaveLength(1);
    expect(chosen[0]).toContain("System");
  });

  it("holds a row for the signed-in devices until the list lands", () => {
    const html = renderToStaticMarkup(<Me />);
    expect(html).toContain('data-testid="devices-loading"');
    expect(html).toContain('aria-label="Loading your devices"');
  });
});
