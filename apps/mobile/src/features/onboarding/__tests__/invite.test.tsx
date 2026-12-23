/**
 * pt1: the test group's sign-in on the phone. The API says "invite", so the code screen asks for the
 * person's own invite code, and shows the API's words for a wrong, used, ended or slowed code.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { useOnboarding } from "../Onboarding";
import { CodeScreen } from "../screens/Code";
import { SignInScreen } from "../screens/Phone";
import { harness } from "./harness";

const CODE = "ABCDE-23456";
const byTestId = (id: string) => screen.getByTestId(id);
const disabled = (el: HTMLElement) => el.getAttribute("aria-disabled") === "true";

/** The number screen, then the code screen, as the router would show them. */
function Flow() {
  const { phone } = useOnboarding();
  return phone ? <CodeScreen /> : <SignInScreen />;
}

async function atCode(o: { newAccount?: boolean } = {}) {
  const h = await harness({ signedIn: false, invite: CODE, ...o });
  render(h.wrap(<Flow />));
  fireEvent.change(byTestId("phone-input"), { target: { value: h.api.phone.slice(4) } });
  fireEvent.click(byTestId("send-code"));
  await waitFor(() => expect(byTestId("invite-input")).toBeTruthy());
  return h;
}
const type = (v: string) => fireEvent.change(byTestId("invite-input"), { target: { value: v } });

beforeEach(() => {
  vi.clearAllMocks();
  router.canGoBack.mockImplementation(() => true);
});

describe("the invite code screen", () => {
  it("asks for the person's own code, says nothing was texted, and offers no new one", async () => {
    const h = await atCode();
    expect(screen.getByText("Enter your invite code")).toBeTruthy();
    expect(byTestId("code").textContent).toContain("We don't text you one.");
    for (const id of ["code-cell-0", "resend-code", "resend-wait", "staging-note"]) expect(screen.queryByTestId(id)).toBeNull();
    expect(disabled(byTestId("check-invite"))).toBe(true);
    type("abcde 234");
    expect((byTestId("invite-input") as HTMLInputElement).value).toBe("ABCDE-234");
    expect(disabled(byTestId("check-invite"))).toBe(true);
    expect(h.api.callsTo("/auth/otp/verify")).toHaveLength(0);
  });

  it("the right code signs them in, typed in small letters and without the dash", async () => {
    const h = await atCode({ newAccount: true });
    type("abcde23456");
    fireEvent.click(byTestId("check-invite"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/name"));
    expect(h.api.callsTo("/auth/otp/verify")[0]!.body).toMatchObject({ code: CODE });
    expect(h.deps.session.getState().status).toBe("signedIn");
  });

  it.each([
    [400, "code_wrong", "That code isn't right for this number. Check both and try again."],
    [400, "code_used_up", "Someone else is already using that code."],
    [400, "code_expired", "That code has ended. Ask the person who invited you for a new one."],
  ])("%s %s: shows the reason, keeps what was typed, signs nobody in, and lets them try again", async (status, code, message) => {
    const h = await atCode();
    type("ABCDE-23457");
    h.api.failNext(status, code, message);
    fireEvent.click(byTestId("check-invite"));
    expect(await screen.findByText(message)).toBeTruthy();
    expect((byTestId("invite-input") as HTMLInputElement).value).toBe("ABCDE-23457");
    expect(h.deps.session.getState().status).toBe("signedOut");
    type(CODE);
    expect(screen.queryByText(message)).toBeNull();
    fireEvent.click(byTestId("check-invite"));
    await waitFor(() => expect(h.deps.session.getState().status).toBe("signedIn"));
  });

  it("too many tries: says to wait", async () => {
    const h = await atCode();
    type(CODE);
    h.api.failNext(429, "rate_limited", "Too many tries. Wait a little and try again.");
    fireEvent.click(byTestId("check-invite"));
    expect(await screen.findByText(/Too many tries/)).toBeTruthy();
    expect(h.deps.session.getState().status).toBe("signedOut");
  });

  it("a cancelled tester is signed out on the next thing the app does", async () => {
    const h = await atCode();
    type(CODE);
    fireEvent.click(byTestId("check-invite"));
    await waitFor(() => expect(h.deps.session.getState().status).toBe("signedIn"));
    h.api.endAll();
    await expect(h.deps.api.call("getMe")).rejects.toMatchObject({ status: 401 });
    expect(h.deps.session.getState().status).toBe("signedOut");
  });
});
