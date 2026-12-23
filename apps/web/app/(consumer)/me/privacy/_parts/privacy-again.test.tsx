// @vitest-environment jsdom
// Turned off and on again on the web: the page says what does not come back by itself. Made-up person.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({
  useSession: () => ({ state: { status: "signed-in", me: { id: "u1", kind: "member", deleteAt: null } }, api, signOut: async () => undefined }),
  errorText: () => "error",
  deviceId: () => "device-1",
}));

const { PrivacyScreen } = await import("./PrivacyScreen");

it("says what must be set again after off and on, and not on a first yes", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  api.call.mockImplementation((name: string) =>
    name === "listConsents"
      ? Promise.resolve({ consents: [{ type: "personalisation", granted: true, wordingVersion: "v1", surface: "t", at: "2026-12-01T10:00:00Z" }] })
      : name === "recordConsent" ? Promise.resolve({}) : new Promise(() => undefined));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  await act(async () => root.render(<PrivacyScreen />));
  const tap = (label: string) => act(async () => host.querySelector<HTMLElement>(`[role=switch][aria-label="${label}"]`)!.click());
  await tap("Notifications");
  expect(host.textContent).toContain("Thanks. You can change this any time.");
  await tap("Suggestions for you");
  await tap("Suggestions for you");
  expect(host.textContent).toMatch(/taste profile was deleted.*Interests/);
  act(() => root.unmount());
});
