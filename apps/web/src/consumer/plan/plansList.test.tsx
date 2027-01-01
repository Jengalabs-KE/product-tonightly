// @vitest-environment jsdom
// The Plans list that cannot load says whose side it is on: offline is not "our side" (as on the plan page).
import { ApiCallError } from "@tonightly/contracts";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlansList } from "./PlansList";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let failure: Error;
const api = { call: () => Promise.reject(failure) };
vi.mock("../session/SessionProvider", async (original) => ({
  ...(await original<typeof import("../session/SessionProvider")>()),
  useSession: () => ({ state: { status: "signed-in", me: { id: "u-made-up" } }, api, getToken: async () => null }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));
vi.mock("./KeptPlans", () => ({ StillInBrowser: () => null }));

async function draw(error: Error): Promise<string> {
  failure = error;
  const box = document.body.appendChild(document.createElement("div"));
  await act(async () => createRoot(box).render(<PlansList />));
  return box.textContent ?? "";
}
afterEach(() => { document.body.innerHTML = ""; });

describe("the Plans list that cannot load", () => {
  it("offline: says to check the connection", async () => {
    const text = await draw(new ApiCallError(0, "network", "We can't reach Plansy."));
    expect(text).toContain("You're offline");
    expect(text).not.toContain("on our side");
    expect(text).not.toContain("couldn't load");
  });

  it("a fault of ours: says what could not be loaded, and what is safe", async () => {
    expect(await draw(new ApiCallError(500, "internal", "Something broke."))).toContain("We couldn't load your plansYour votes and plans are safe.");
  });
});
