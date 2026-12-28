/** Settings, Privacy, Blocked people: the list, Unblock, the empty state and the error state. Made-up people only. */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FRIEND } from "../../me/__tests__/b17Fake";
import { b17Harness } from "../../me/__tests__/harness";
import { BlockedPage } from "../Privacy";

vi.setConfig({ testTimeout: 20_000 });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const OTHER = "55555555-5555-4555-8555-000000000001";

describe("Blocked people", () => {
  it("lists them, and Unblock takes only that one off", async () => {
    const h = await b17Harness();
    h.world.blocks.add(FRIEND);
    h.world.blocks.add(OTHER);
    render(h.wrap(<BlockedPage />));
    const buttons = await screen.findAllByLabelText("Unblock Wanjiru");
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[0]!);
    await waitFor(() => expect(screen.getAllByLabelText("Unblock Wanjiru")).toHaveLength(1));
    expect([...h.world.blocks]).toEqual([OTHER]);
  });

  it("says when there is nobody", async () => {
    const h = await b17Harness();
    render(h.wrap(<BlockedPage />));
    expect(await screen.findByText("You haven't blocked anyone.")).toBeTruthy();
  });

  it("an error is an error with a retry, never an empty list", async () => {
    const h = await b17Harness();
    h.world.blocks.add(FRIEND);
    h.world.failing.add("GET /me/blocks");
    render(h.wrap(<BlockedPage />));
    expect(await screen.findByText("That didn't work on our side. Try again in a moment.")).toBeTruthy();
    expect(screen.queryByText("You haven't blocked anyone.")).toBeNull();
    h.world.failing.clear();
    fireEvent.click(screen.getByText("Try again"));
    expect(await screen.findByLabelText("Unblock Wanjiru")).toBeTruthy();
  });

  it("an Unblock that fails keeps them in the list and says so", async () => {
    const h = await b17Harness();
    h.world.blocks.add(FRIEND);
    h.world.failing.add("DELETE /users/:id/block");
    render(h.wrap(<BlockedPage />));
    fireEvent.click(await screen.findByLabelText("Unblock Wanjiru"));
    expect(await screen.findByText("That didn't work on our side. Try again in a moment.")).toBeTruthy();
    expect(screen.getByLabelText("Unblock Wanjiru")).toBeTruthy();
    expect(screen.queryByText(/opens soon/)).toBeNull();
  });
});
