/**
 * The phone's Create account box says "I am 18 or older", and the tick reaches the account. Nobody who did not
 * tick is ever declared. Made-up data only.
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

describe("the 18 or older tick on the phone", () => {
  it("the Create account box says it", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<PhoneScreen />));
    expect(screen.getByTestId("terms-agree").getAttribute("aria-label")).toContain("I am 18 or older");
  });

  it("Create account saves the tick once the code is right", async () => {
    const h = await harness({ signedIn: false, newAccount: true });
    await code(h, "signup");
    expect(patches(h)).toEqual([{ declared18Plus: true }]);
    expect(me(h).declared18Plus).toBe(true);
  });

  it("Sign in, with no box shown, declares nothing", async () => {
    const h = await harness({ signedIn: false, newAccount: false, firstName: "Amani" });
    await code(h, "signin");
    expect(patches(h)).toEqual([]);
    expect(me(h).declared18Plus).toBe(false);
  });

  it("a failed save does not stop sign-in; the name screen asks again and saves it", async () => {
    const h = await harness({ signedIn: false, newAccount: true });
    h.api.failMeOnce();
    const r = await code(h, "signup");
    expect(router.replace).toHaveBeenCalledWith("/name");
    expect(me(h).declared18Plus).toBe(false);
    r.unmount();
    render(h.wrap(<NameScreen />));
    fireEvent.change(screen.getByTestId("name-input"), { target: { value: "Amani" } });
    const box = await screen.findByTestId("terms-agree");
    expect(box.getAttribute("aria-checked")).toBe("false");
    expect(box.getAttribute("aria-label")).toContain("I am 18 or older");
    expect(disabled("next")).toBe(true);
    fireEvent.click(box);
    fireEvent.click(screen.getByTestId("next"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/taste"));
    expect(me(h).declared18Plus).toBe(true);
  });

  it("terms accepted under the old words, which did not say 18, do not count as the answer", async () => {
    const h = await harness({ newAccount: true });
    await recordTerms(h.kv, me(h).id, { version: TERMS_VERSION, acceptedAt: TICKED });
    render(h.wrap(<NameScreen />));
    fireEvent.change(screen.getByTestId("name-input"), { target: { value: "Amani" } });
    expect(await screen.findByTestId("terms-agree")).toBeTruthy();
    expect(disabled("next")).toBe(true);
    expect(patches(h)).toEqual([]);
  });
});
