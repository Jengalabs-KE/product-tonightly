// @vitest-environment jsdom
// There is no phone app yet, so neither the tab name of the page about it nor the button that leads a web guest
// there tells anyone to get it. Made-up data.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ call: vi.fn() }));
const state = vi.hoisted(() => ({ status: "signed-in", me: { id: "u-made-up", kind: "guest", firstName: "Kip" } }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => ({ state, api, accountId: () => "u-made-up" }), deviceId: () => "web-test", errorText: () => "" }));
vi.mock("@/src/consumer/session/termsCheck", () => ({ checkTerms: async () => undefined }));
vi.mock("@/src/consumer/session/termsNote", () => ({ hasTerms: () => true, mustAskTerms: () => false }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));

const { InvitePage } = await import("../seen/_components/SeenPages");
const { metadata } = await import("./page");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("names the page About the app", () => {
  expect(metadata.title).toBe("About the app");
});

it("offers a web guest on an invite page the page about the app, by that name", async () => {
  vi.stubGlobal("fetch", async () =>
    new Response(JSON.stringify({ inviter: { id: "u-link", handle: null, firstName: "Testlink", photoPath: null }, expiresAt: "2099-01-01T00:00:00Z", following: false, mine: false }), { status: 200 }));
  const box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  await act(async () => root.render(<InvitePage token={`${"a".repeat(27)}.${"b".repeat(22)}`} />));
  await vi.waitFor(async () => {
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(box.querySelector('a[href="/get-the-app"]')?.textContent).toBe("About the app");
  });
  await act(async () => root.unmount());
  box.remove();
  vi.unstubAllGlobals();
});
