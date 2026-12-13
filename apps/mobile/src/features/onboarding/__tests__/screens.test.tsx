import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Linking, Platform } from "react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PRIVACY_URL, TERMS_URL, TERMS_VERSION } from "@/src/shell/config";
import { router } from "@/src/shell/__tests__/setup";
import { useOnboarding } from "../Onboarding";
import { readTerms, termsKey } from "../terms";
import { AsksScreen } from "../screens/Asks";
import { CodeScreen } from "../screens/Code";
import { DietScreen } from "../screens/Diet";
import { NightScreen } from "../screens/Night";
import { PersonaScreen } from "../screens/Persona";
import { PhoneScreen } from "../screens/Phone";
import { FirstOpenScreen } from "../screens/FirstOpen";
import { WelcomeScreen } from "../screens/Welcome";
import { harness } from "./harness";

beforeEach(() => {
  vi.clearAllMocks();
});

/** The code screen needs the number and the terms tick from the phone screen before it. */
function seedCode(h: Awaited<ReturnType<typeof harness>>, tickedAt: string | null = "2026-12-08T09:00:00.000Z") {
  return function Seed() {
    const { setPhone, setTermsTickedAt, phone } = useOnboarding();
    if (!phone) {
      setPhone(h.api.phone);
      setTermsTickedAt(tickedAt);
    }
    return phone ? <CodeScreen /> : null;
  };
}

const byTestId = (id: string) => screen.getByTestId(id);
const disabled = (el: HTMLElement) => el.getAttribute("aria-disabled") === "true";

describe("sign-in", () => {
  it("refuses a number that is not a number, then sends a code and opens the code screen", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<PhoneScreen />));
    fireEvent.click(byTestId("terms-agree"));
    fireEvent.change(byTestId("phone-input"), { target: { value: "0000 10x 002" } });
    fireEvent.click(byTestId("send-code"));
    expect(await screen.findByText("Enter your mobile number, like 07XX XXX XXX.")).toBeTruthy();
    fireEvent.change(byTestId("phone-input"), { target: { value: h.api.phone.slice(4) } });
    fireEvent.click(byTestId("send-code"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/code"));
    expect(h.api.callsTo("/auth/otp/start")[0]!.body).toEqual({ phone: h.api.phone, deviceId: "device-abc-123" });
    await h.analytics.flush();
    expect(h.transport.sent.filter((e) => e.name !== "app_opened").map((e) => [e.name, e.properties])).toEqual([["signup_started", { method: "phone" }]]);
  });

  it("checks the code as soon as six digits are in; a new account goes to onboarding", async () => {
    const h = await harness({ signedIn: false, newAccount: true });
    const Seed = seedCode(h);
    await h.deps.session.startPhone(h.api.phone);
    render(h.wrap(<Seed />));
    fireEvent.change(byTestId("code-input"), { target: { value: "123456" } });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/persona"));
    expect(router.dismissAll).toHaveBeenCalled();
  });

  it("a returning account goes straight to Tonight; a wrong code says so and clears", async () => {
    const h = await harness({ signedIn: false, newAccount: false });
    const Seed = seedCode(h);
    await h.deps.session.startPhone(h.api.phone);
    render(h.wrap(<Seed />));
    fireEvent.change(byTestId("code-input"), { target: { value: "999999" } });
    expect(await screen.findByText("That code didn't work. Check it, or ask for a new one.")).toBeTruthy();
    fireEvent.change(byTestId("code-input"), { target: { value: "123456" } });
    await waitFor(() => expect(router.dismissTo).toHaveBeenCalledWith("/tonight"));
  });

  it("Welcome shows no Apple or Google button on iOS, Android or web; phone and look around still work", async () => {
    const was = Platform.OS;
    try {
      for (const os of ["ios", "android", "web"] as const) {
        (Platform as { OS: string }).OS = os;
        const h = await harness({ signedIn: false });
        const { unmount } = render(h.wrap(<WelcomeScreen />));
        expect(screen.queryByLabelText("Continue with Apple")).toBeNull();
        expect(screen.queryByLabelText("Continue with Google")).toBeNull();
        expect(screen.queryByText(/Apple|Google|switched on/)).toBeNull();
        expect(byTestId("continue-phone")).toBeTruthy();
        unmount();
      }
    } finally {
      (Platform as { OS: string }).OS = was;
    }
    const h = await harness({ signedIn: false });
    render(h.wrap(<WelcomeScreen />));
    fireEvent.click(byTestId("continue-phone"));
    expect(router.push).toHaveBeenCalledWith("/phone");
    fireEvent.click(byTestId("look-around"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/tonight"));
  });
});

describe("the terms of use at sign-in", () => {
  const TICKED = "2026-12-08T09:00:00.000Z";
  const typeNumber = (h: Awaited<ReturnType<typeof harness>>) => fireEvent.change(byTestId("phone-input"), { target: { value: h.api.phone.slice(4) } });
  const termsKeys = (h: Awaited<ReturnType<typeof harness>>) => Object.keys(h.kv.data).filter((k) => k.includes("terms"));

  it("the box starts unticked, and with it unticked neither the button nor the keyboard sends a code", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<PhoneScreen />));
    expect(byTestId("terms-agree").getAttribute("aria-checked")).toBe("false");
    expect(byTestId("terms-line").textContent).toContain("I agree to the Terms of use and Community rules");
    typeNumber(h);
    expect(disabled(byTestId("send-code"))).toBe(true);
    fireEvent.click(byTestId("send-code"));
    // The keyboard's "submit" on the number field (Enter on the web).
    fireEvent.keyDown(byTestId("phone-input"), { key: "Enter", code: "Enter", keyCode: 13 });
    fireEvent.submit(byTestId("phone-input"));
    await new Promise((r) => setTimeout(r, 50));
    expect(h.api.callsTo("/auth/otp/start")).toHaveLength(0);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("ticked, the code is sent once; unticking turns sending off again", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<PhoneScreen />));
    typeNumber(h);
    fireEvent.click(byTestId("terms-agree"));
    expect(byTestId("terms-agree").getAttribute("aria-checked")).toBe("true");
    expect(disabled(byTestId("send-code"))).toBe(false);
    fireEvent.click(byTestId("terms-agree"));
    expect(byTestId("terms-agree").getAttribute("aria-checked")).toBe("false");
    expect(disabled(byTestId("send-code"))).toBe(true);
    fireEvent.click(byTestId("send-code"));
    expect(h.api.callsTo("/auth/otp/start")).toHaveLength(0);
    fireEvent.click(byTestId("terms-agree"));
    fireEvent.click(byTestId("send-code"));
    fireEvent.click(byTestId("send-code"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/code"));
    expect(h.api.callsTo("/auth/otp/start")).toHaveLength(1);
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it("the terms link opens <site>/terms, built from the privacy address", async () => {
    const h = await harness({ signedIn: false });
    const open = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    render(h.wrap(<PhoneScreen />));
    fireEvent.click(byTestId("terms-link"));
    expect(open).toHaveBeenCalledWith(TERMS_URL);
    expect(TERMS_URL).toBe(`${new URL(PRIVACY_URL).origin}/terms`);
    expect(screen.getByRole("link", { name: /Privacy notice/ })).toBeTruthy();
    open.mockRestore();
  });

  it("a verified code keeps the accepted version and time on the phone, for that account only", async () => {
    const h = await harness({ signedIn: false, newAccount: true });
    await h.deps.session.startPhone(h.api.phone);
    const Seed = seedCode(h);
    render(h.wrap(<Seed />));
    fireEvent.change(byTestId("code-input"), { target: { value: "123456" } });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/persona"));
    const userId = (h.deps.session.getState() as { user: { id: string } }).user.id;
    expect(JSON.parse(h.kv.data[termsKey(userId)]!)).toEqual({ version: TERMS_VERSION, acceptedAt: TICKED });
    expect(TERMS_VERSION).toBe("TOU-1");
    expect(termsKeys(h)).toEqual([termsKey(userId)]);
    expect(await readTerms(h.kv, "someone-else")).toBeNull();
  });

  it("a failed code stores nothing", async () => {
    const h = await harness({ signedIn: false, newAccount: false });
    await h.deps.session.startPhone(h.api.phone);
    const Seed = seedCode(h);
    render(h.wrap(<Seed />));
    fireEvent.change(byTestId("code-input"), { target: { value: "999999" } });
    expect(await screen.findByText("That code didn't work. Check it, or ask for a new one.")).toBeTruthy();
    expect(termsKeys(h)).toEqual([]);
  });

  it("a storage failure while keeping the acceptance does not block sign-in", async () => {
    const h = await harness({ signedIn: false, newAccount: false });
    await h.deps.session.startPhone(h.api.phone);
    const set = h.kv.set.bind(h.kv);
    h.kv.set = async (k, v) => {
      if (k.includes("terms")) throw new Error("disk full");
      return set(k, v);
    };
    const Seed = seedCode(h);
    render(h.wrap(<Seed />));
    fireEvent.change(byTestId("code-input"), { target: { value: "123456" } });
    await waitFor(() => expect(router.dismissTo).toHaveBeenCalledWith("/tonight"));
    expect(termsKeys(h)).toEqual([]);
  });

  it("the code screen without the tick sends you back to the phone screen and signs nobody in", async () => {
    const h = await harness({ signedIn: false, newAccount: false });
    await h.deps.session.startPhone(h.api.phone);
    const Seed = seedCode(h, null);
    render(h.wrap(<Seed />));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/phone"));
    fireEvent.change(byTestId("code-input"), { target: { value: "123456" } });
    await new Promise((r) => setTimeout(r, 50));
    expect(h.api.callsTo("/auth/otp/verify")).toHaveLength(0);
  });

  it("browsing without an account asks for no terms", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<WelcomeScreen />));
    expect(screen.queryByTestId("terms-agree")).toBeNull();
    expect(screen.queryByText(/Terms of use/i)).toBeNull();
    fireEvent.click(byTestId("look-around"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/tonight"));
    expect(termsKeys(h)).toEqual([]);
  });
});

describe("the logo", () => {
  it("First open draws one logo, the Plansy one", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<FirstOpenScreen holdMs={600_000} />));
    expect(screen.getAllByTestId("plansy-wordmark")).toHaveLength(1);
    expect(screen.queryByLabelText("Tonightly")).toBeNull();
    expect(screen.queryAllByRole("img")).toHaveLength(1);
  });

  it("Welcome draws the Plansy wordmark, says 'Everyone's in.' and keeps its routes", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<WelcomeScreen />));
    expect(screen.getAllByTestId("plansy-wordmark")).toHaveLength(1);
    expect(screen.queryByLabelText("Tonightly")).toBeNull();
    expect(screen.getByText("Everyone's in.")).toBeTruthy();
    fireEvent.click(byTestId("continue-phone"));
    expect(router.push).toHaveBeenCalledWith("/phone");
  });
});

describe("onboarding steps", () => {
  it("persona: one pick, saved on Next", async () => {
    const h = await harness();
    render(h.wrap(<PersonaScreen />));
    fireEvent.click(byTestId("persona-family"));
    expect(byTestId("persona-family").getAttribute("aria-checked")).toBe("true");
    fireEvent.click(byTestId("persona-visitor"));
    expect(byTestId("persona-family").getAttribute("aria-checked")).toBe("false");
    fireEvent.click(byTestId("next"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/diet"));
    expect(h.api.callsTo("/me/profile")[0]!.body).toEqual({ persona: "visitor" });
  });

  it("diet: nothing is saved until the separate box is ticked; then consent, then the profile", async () => {
    const h = await harness();
    render(h.wrap(<DietScreen />));
    fireEvent.click(screen.getByRole("button", { name: "Vegetarian" }));
    fireEvent.click(byTestId("allergen-Peanuts"));
    expect(byTestId("sen-consent").getAttribute("aria-checked")).toBe("false");
    expect(screen.getByText(/Tick the box above to save these/)).toBeTruthy();
    // Save and Skip look the same (docs/legal/07 rule 3): same classes, same inline style, both enabled.
    const look = (el: HTMLElement) => [el.className, el.getAttribute("style"), disabled(el)];
    expect(look(byTestId("sen-save"))).toEqual(look(byTestId("sen-skip")));
    fireEvent.click(byTestId("sen-save"));
    expect(await screen.findByText("Tick the box first to save these, or tap Skip.")).toBeTruthy();
    expect(h.api.writes()).toHaveLength(0);
    fireEvent.click(byTestId("sen-consent"));
    expect(screen.queryByText("Tick the box first to save these, or tap Skip.")).toBeNull();
    fireEvent.click(byTestId("sen-save"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/night"));
    expect(h.api.writes().map((c) => c.path)).toEqual(["/me/consents", "/me/sensitive"]);
    expect(h.api.writes().find((c) => c.path === "/me/sensitive")!.body).toEqual({ allergies: ["peanut"], diet: ["vegetarian"], faithRules: [] });
  });

  it("diet: Skip records a no and keeps nothing, not even on the phone", async () => {
    const h = await harness();
    render(h.wrap(<DietScreen />));
    fireEvent.click(byTestId("allergen-Gluten"));
    fireEvent.click(byTestId("sen-consent"));
    fireEvent.click(byTestId("sen-skip"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/night"));
    expect(h.api.callsTo("/me/consents")[0]!.body).toMatchObject({ type: "sensitive_profile", granted: false, wordingVersion: "c-sen-1" });
    expect(h.api.writes().filter((c) => c.path === "/me/sensitive")).toHaveLength(0);
    await waitFor(() => expect(byTestId("allergen-Gluten").getAttribute("aria-checked")).toBe("false"));
    expect(byTestId("sen-consent").getAttribute("aria-checked")).toBe("false");
    expect(JSON.stringify(h.kv.data)).not.toMatch(/gluten|sensitiveConsent/);
  });

  it("diet: the draft on the phone never holds allergies, diet or the tick", async () => {
    const h = await harness();
    render(h.wrap(<DietScreen />));
    fireEvent.click(byTestId("allergen-Peanuts"));
    fireEvent.click(screen.getByRole("button", { name: "Halal" }));
    fireEvent.click(byTestId("sen-consent"));
    await waitFor(() => expect(Object.keys(h.kv.data).some((k) => k.startsWith("tonightly.onboarding.draft."))).toBe(true));
    expect(JSON.stringify(h.kv.data)).not.toMatch(/peanut|halal|sensitiveConsent/);
  });

  it("night: a budget band, areas and tastes; nothing private leaves without the consent", async () => {
    const h = await harness();
    render(h.wrap(<NightScreen />));
    expect(byTestId("budget-value").textContent).toBe("Pick one");
    fireEvent.click(screen.getByRole("button", { name: "KSh 2,500 – 5,000" }));
    expect(byTestId("budget-value").textContent).toBe("KSh 2,500 – 5,000");
    expect(screen.getByText(/Kept on this phone only/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Karen" }));
    fireEvent.click(screen.getByRole("button", { name: "Live music" }));
    fireEvent.click(byTestId("next"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/asks"));
    expect(h.api.writes()).toHaveLength(0);
  });

  // Founder decision #31 (30 Nov 2026): location and contacts are asked at first use, not here.
  it("asks: only personalisation; location and contacts are never asked in onboarding", async () => {
    const h = await harness();
    render(h.wrap(<AsksScreen />));
    expect(screen.queryByTestId("consent-location-yes")).toBeNull();
    expect(screen.queryByTestId("consent-location-no")).toBeNull();
    expect(screen.queryByTestId("consent-contacts-yes")).toBeNull();
    expect(screen.queryByTestId("consent-contacts-no")).toBeNull();
    expect(screen.getByText(/location and contacts only when you first use them/)).toBeTruthy();
    const yes = byTestId("consent-personalisation-yes");
    const no = byTestId("consent-personalisation-no");
    const look = (el: HTMLElement) => [el.className, el.getAttribute("style"), disabled(el)];
    expect(look(yes)).toEqual(look(no));
    fireEvent.click(yes);
    await waitFor(() => expect(h.api.callsTo("/me/consents")).toHaveLength(1));
    expect(h.api.callsTo("/me/consents").map((c) => c.body)).toEqual([
      { type: "personalisation", granted: true, wordingVersion: "c-per-1", surface: "web.onboarding" },
    ]);
    expect(h.permissions.location).not.toHaveBeenCalled();
    expect(h.permissions.contacts).not.toHaveBeenCalled();
    expect(screen.getByText(/Kenya's Data Protection Act 2019/)).toBeTruthy();
  });

  it("finishing onboarding never asks for location or contacts, in our words or the phone's", async () => {
    const h = await harness();
    render(h.wrap(<AsksScreen />));
    await act(async () => {
      fireEvent.click(byTestId("finish"));
    });
    await waitFor(() => expect(router.dismissTo).toHaveBeenCalledWith("/tonight"));
    expect(h.api.callsTo("/me/consents").map((c) => (c.body as { type: string }).type)).not.toContain("location");
    expect(h.api.callsTo("/me/consents").map((c) => (c.body as { type: string }).type)).not.toContain("contacts");
    expect(h.permissions.location).not.toHaveBeenCalled();
    expect(h.permissions.contacts).not.toHaveBeenCalled();
  });

  it("finishing clears the pending flag, tracks completion and opens Tonight", async () => {
    const h = await harness();
    await h.deps.prefs.setOnboardingPending("7d4e79da-7d92-406c-b496-ccbc7378f047");
    render(h.wrap(<AsksScreen />));
    await act(async () => {
      fireEvent.click(byTestId("finish"));
    });
    await waitFor(() => expect(router.dismissTo).toHaveBeenCalledWith("/tonight"));
    expect(await h.deps.prefs.onboardingPendingFor()).toBeNull();
    await h.analytics.flush();
    expect(h.transport.sent.find((e) => e.name === "onboarding_completed")?.properties).toEqual({ steps_skipped: 0 });
  });

  it("Skip on step 1 ends onboarding and counts all four steps as skipped", async () => {
    const h = await harness();
    render(h.wrap(<PersonaScreen />));
    fireEvent.click(byTestId("onboarding-skip"));
    await waitFor(() => expect(router.dismissTo).toHaveBeenCalledWith("/tonight"));
    await h.analytics.flush();
    expect(h.transport.sent.find((e) => e.name === "onboarding_completed")?.properties).toEqual({ steps_skipped: 4 });
  });

  it("an API failure shows one plain line and stays on the step", async () => {
    const h = await harness();
    render(h.wrap(<PersonaScreen />));
    fireEvent.click(byTestId("persona-student"));
    h.api.failNext(503, "unavailable", "Down for a moment.");
    fireEvent.click(byTestId("next"));
    expect(await screen.findByText("That didn't work on our side. Try again in a moment.")).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe("after the round-2 review", () => {
  it("a restart resumes at the first step not done", async () => {
    const h = await harness();
    const userId = (h.deps.session.getState() as { user: { id: string } }).user.id;
    await h.kv.set(`tonightly.onboarding.draft.${userId}`, JSON.stringify({ persona: "student", done: ["persona", "diet"] }));
    render(h.wrap(<PersonaScreen />));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/night"));
  });

  it("Skip on step 2 never withdraws a profile already saved (that would delete the allergies), and shows it", async () => {
    const h = await harness();
    await h.deps.api.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: "c-sen-1", surface: "web.onboarding" } });
    await h.deps.api.call("putMySensitive", { body: { allergies: ["peanut"], diet: ["vegetarian"], faithRules: ["halal"] } });
    h.api.calls.length = 0;
    render(h.wrap(<DietScreen />));
    expect(await screen.findByText(/saved, as shown below/)).toBeTruthy();
    await waitFor(() => expect(byTestId("allergen-Peanuts").getAttribute("aria-checked")).toBe("true"));
    expect(screen.getByRole("button", { name: "Halal" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(byTestId("sen-skip"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/night"));
    expect(h.api.writes()).toHaveLength(0);
    expect(h.api.savedSensitive()).toMatchObject({ allergies: ["peanut"] });
  });

  it("a consent recorded but a failed profile save is not 'already saved': Skip then records the no", async () => {
    const h = await harness();
    await h.deps.api.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: "c-sen-1", surface: "web.onboarding" } });
    h.api.calls.length = 0;
    render(h.wrap(<DietScreen />));
    await waitFor(() => expect(h.api.calls.some((c) => c.path === "/me/sensitive")).toBe(true));
    expect(screen.queryByText(/saved, as shown below/)).toBeNull();
    fireEvent.click(byTestId("sen-skip"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/night"));
    expect(h.api.callsTo("/me/consents")[0]!.body).toMatchObject({ type: "sensitive_profile", granted: false });
  });

  it("a Skip tapped before the saved profile has loaded still never records a no over it", async () => {
    const h = await harness();
    await h.deps.api.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: "c-sen-1", surface: "web.onboarding" } });
    await h.deps.api.call("putMySensitive", { body: { allergies: ["peanut"] } });
    h.api.calls.length = 0;
    render(h.wrap(<DietScreen />));
    fireEvent.click(byTestId("sen-skip"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/night"));
    expect(h.api.writes()).toHaveLength(0);
    expect(h.api.savedSensitive()).toMatchObject({ allergies: ["peanut"] });
  });

  it("if the check at Skip fails, nothing is recorded and the step stays", async () => {
    const h = await harness();
    render(h.wrap(<DietScreen />));
    await waitFor(() => expect(h.api.calls.some((c) => c.path === "/me/sensitive")).toBe(true));
    h.api.failNext(503, "unavailable", "Down.");
    fireEvent.click(byTestId("sen-skip"));
    expect(await screen.findByText("That didn't work on our side. Try again in a moment.")).toBeTruthy();
    expect(h.api.writes()).toHaveLength(0);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("ticking and saving with nothing picked asks for a pick instead of recording a consent", async () => {
    const h = await harness();
    render(h.wrap(<DietScreen />));
    fireEvent.click(byTestId("sen-consent"));
    fireEvent.click(byTestId("sen-save"));
    expect(await screen.findByText("Pick what you never eat, or tap Skip if there's nothing.")).toBeTruthy();
    expect(h.api.writes()).toHaveLength(0);
  });

  it("a step resumed alone in the history shows no Back arrow that would do nothing", async () => {
    const h = await harness();
    router.canGoBack.mockReturnValue(false);
    render(h.wrap(<NightScreen />));
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    router.canGoBack.mockReturnValue(true);
  });

  it("a fast double tap saves and moves once", async () => {
    const h = await harness();
    render(h.wrap(<PersonaScreen />));
    fireEvent.click(byTestId("persona-student"));
    fireEvent.click(byTestId("next"));
    fireEvent.click(byTestId("next"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/diet"));
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(h.api.callsTo("/me/profile")).toHaveLength(1);
  });

  it("a step sends a signed-out person back to Welcome", async () => {
    const h = await harness();
    render(h.wrap(<AsksScreen />));
    await act(async () => {
      await h.deps.session.signOut();
    });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/welcome"));
  });

  it("the sign-up screen links the privacy notice and says 18 and over", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<PhoneScreen />));
    expect(byTestId("privacy-line").textContent).toContain("Plansy is for people 18 and over.");
    expect(screen.getByRole("link", { name: /Privacy notice/ })).toBeTruthy();
  });
});
