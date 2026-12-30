/**
 * Nobody is asked their age on the phone: the box is the terms only, and no age goes to the account. Made-up
 * data only.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TERMS_VERSION } from "@/src/shell/config";
import { router } from "@/src/shell/__tests__/setup";
import { useOnboarding } from "../Onboarding";
import { CodeScreen } from "../screens/Code";
import { NameScreen } from "../screens/Name";
import { PhoneScreen } from "../screens/Phone";
import { recordTerms } from "../terms";
import { harness } from "./harness";
import { hookedUp } from "@/src/shell/__tests__/listening";

type H = Awaited<ReturnType<typeof harness>>;
const TICKED = "2026-12-22T09:00:00.000Z";
const patches = (h: H) => h.api.calls.filter((c) => c.path === "/me" && c.method === "PATCH").map((c) => c.body);
const me = (h: H) => (h.deps.session.getState() as { user: { id: string; declared18Plus: boolean } }).user;
const disabled = (id: string) => screen.getByTestId(id).getAttribute("aria-disabled") === "true";

beforeEach(() => vi.clearAllMocks());

async function code(h: H, flow: "signup" | "signin") {
  await h.deps.session.startPhone(h.api.phone);
  function Seed() {
    const { setPhone, setTermsTickedAt, setFlow, phone } = useOnboarding();
    if (!phone) {
      setFlow(flow);
      setPhone(h.api.phone);
      setTermsTickedAt(flow === "signup" ? TICKED : null);
    }
    return phone ? <CodeScreen /> : null;
  }
  const r = render(h.wrap(<Seed />));
  fireEvent.change(screen.getByTestId("code-input"), { target: { value: "123456" } });
  await waitFor(() => expect(router.replace).toHaveBeenCalled());
  return r;
}

describe("sign-up on the phone asks no age", () => {
  it("the Create account box is the terms only", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<PhoneScreen />));
    expect(screen.getByTestId("terms-agree").getAttribute("aria-label")).toBe("I agree to the Terms of use and Community rules.");
    expect(document.body.textContent).not.toMatch(/\b18\b|older/);
  });

  it("Create account and Sign in send nothing about an age", async () => {
    for (const [flow, o] of [["signup", { newAccount: true }], ["signin", { newAccount: false, firstName: "Amani" }]] as const) {
      vi.clearAllMocks();
      const h = await harness({ signedIn: false, ...o });
      const r = await code(h, flow);
      expect(patches(h)).toEqual([]);
      r.unmount();
    }
  });

  it("with the terms accepted, an account with no age answer goes on from its name", async () => {
    const h = await harness({ newAccount: true });
    await recordTerms(h.kv, me(h).id, { version: TERMS_VERSION, acceptedAt: TICKED });
    render(h.wrap(<NameScreen />));
    fireEvent.change(screen.getByTestId("name-input"), { target: { value: "Amani" } });
    await waitFor(() => expect(disabled("next")).toBe(false));
    expect(screen.queryByTestId("terms-agree")).toBeNull();
    await hookedUp();
    fireEvent.click(screen.getByTestId("next"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/taste"));
    expect(patches(h)).toEqual([{ firstName: "Amani" }]);
  });
});
