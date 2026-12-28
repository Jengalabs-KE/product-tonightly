/**
 * What a person takes back counts at once: several withdrawals go out together, a page asked for before a block adds
 * nobody, and nothing is said as saved, off or deleted before the server has it. Made-up people only.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PermissionsPage } from "../../settings/Privacy";
import { b17Harness } from "./harness";

vi.setConfig({ testTimeout: 20_000 });
type H = Awaited<ReturnType<typeof b17Harness>>;
const press = (el: HTMLElement) => fireEvent.click(el);
const calm = (ms = 40) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const open = (h: H, ui: ReactNode) => render(h.wrap(ui));
const yes = (h: H, type: string) => h.deps.api.call("recordConsent", { body: { type: type as never, granted: true, wordingVersion: "v-test", surface: "ios.onboarding" } });
const CONSENT = "POST /me/consents";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("several permissions taken back in a row", () => {
  it("each goes out in its own tap, without waiting for the one before", async () => {
    const h = await b17Harness();
    await yes(h, "location");
    await yes(h, "notifications");
    open(h, <PermissionsPage />);
    await screen.findByTestId("perm-location-off");
    h.api.calls.length = 0;
    const first = h.hold(CONSENT);
    press(screen.getByTestId("perm-location-off"));
    press(screen.getByTestId("perm-notifications-off"));
    await calm();
    const sent = () => h.api.calls.filter((c) => c.method === "POST" && c.path === "/me/consents").map((c) => (c.body as { type: string }).type);
    expect(sent()).toEqual(["notifications"]);
    first.answer();
    await waitFor(() => expect(sent()).toEqual(["notifications", "location"]));
  });
});
