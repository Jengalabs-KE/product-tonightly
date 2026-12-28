/**
 * pb2: the v3 account screens on the phone app (prototype v3 row 3.6). Create account, Sign in, the
 * code, the name, the taste pick, three quick taps with the health-facts consent, Moved to your
 * account, and no-account mode through Welcome.
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useRef } from "react";
import { Linking, Platform, Text } from "react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PRIVACY_URL, TERMS_URL, TERMS_VERSION } from "@/src/shell/config";
import { C_PER, C_SEN } from "@/src/shell/consents";
import { fakeAreaId } from "@/src/shell/__tests__/fakeApi";
import { router, searchParams } from "@/src/shell/__tests__/setup";
import { wired } from "@/src/shell/__tests__/wired";
import { useOnboarding, type Flow } from "../Onboarding";
import { readPhoneSaves, togglePhoneSave } from "../phoneKept";
import { readTerms, termsKey, recordTerms } from "../terms";
import { CodeScreen } from "../screens/Code";
import { FirstOpenScreen } from "../screens/FirstOpen";
import { FoodConsentScreen } from "../screens/FoodConsent";
import { MovedScreen } from "../screens/Moved";
import { NameScreen } from "../screens/Name";
import { NeedsScreen } from "../screens/Needs";
import { PhoneScreen, SignInScreen } from "../screens/Phone";
import { TasteScreen } from "../screens/Taste";
import { WelcomeScreen } from "../screens/Welcome";
import { harness } from "./harness";

// A build with its privacy address set; no-legal-address.test.tsx covers one without.
vi.hoisted(() => {
  process.env.EXPO_PUBLIC_PRIVACY_URL = "https://site.example.invalid/privacy/app/";
});

type H = Awaited<ReturnType<typeof harness>>;
const TICKED = "2026-12-08T09:00:00.000Z";
const PLACE = "0b8c6f6e-1111-4222-8333-444455556666";

beforeEach(() => {
  vi.clearAllMocks();
  router.canGoBack.mockImplementation(() => true);
  for (const k of Object.keys(searchParams)) delete searchParams[k];
});

/** The code screen needs the number (and, for Create account, the terms tick) from the screen before it. */
function seedCode(h: H, o: { flow?: Flow; tickedAt?: string | null } = {}) {
  const flow = o.flow ?? "signup";
  const tickedAt = o.tickedAt === undefined ? (flow === "signup" ? TICKED : null) : o.tickedAt;
  return function Seed() {
    const { setPhone, setTermsTickedAt, setFlow, phone } = useOnboarding();
    if (!phone) {
      setFlow(flow);
      setPhone(h.api.phone);
      setTermsTickedAt(tickedAt);
    }
    return phone ? <CodeScreen /> : null;
  };
}

const byTestId = (id: string) => screen.getByTestId(id);
const disabled = (el: HTMLElement) => el.getAttribute("aria-disabled") === "true";
const termsKeys = (h: H) => Object.keys(h.kv.data).filter((k) => k.includes("terms"));
const typeNumber = (h: H) => fireEvent.change(byTestId("phone-input"), { target: { value: h.api.phone.slice(4) } });
const userIdOf = (h: H) => (h.deps.session.getState() as { user: { id: string } }).user.id;

describe("signing in while deletion is pending", () => {
  it("goes to Keep my account, not the start screen, and leaves the phone's saves where they are", async () => {
    const h = await harness({ signedIn: false, newAccount: false, deleteAt: "2026-12-29T09:00:00.000Z" });
    await togglePhoneSave(h.kv, { placeId: PLACE }, "Somewhere");
    await h.deps.session.startPhone(h.api.phone);
    const Seed = seedCode(h, { flow: "signin" });
    render(h.wrap(<Seed />));
    fireEvent.change(await screen.findByTestId("code-input"), { target: { value: "123456" } });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/settings?page=delete"));
    expect(router.replace).not.toHaveBeenCalledWith("/tonight");
    expect(h.api.callsTo("/me/saves")).toHaveLength(0);
    expect(await readPhoneSaves(h.kv)).toHaveLength(1);
  });
});

describe("Welcome (v3 `welcome` and `account-ask`)", () => {
  it("first open: Create account, Sign in, and look around with no account", async () => {
    router.canGoBack.mockImplementation(() => false);
    const h = await harness({ signedIn: false });
    render(h.wrap(<WelcomeScreen />));
    expect(byTestId("welcome")).toBeTruthy();
    expect(screen.getByText("Everyone's in.")).toBeTruthy();
    expect(screen.getAllByTestId("plansy-wordmark")).toHaveLength(1);
    fireEvent.click(byTestId("create-account"));
    expect(router.push).toHaveBeenCalledWith("/phone");
    fireEvent.click(byTestId("sign-in"));
    expect(router.push).toHaveBeenCalledWith("/sign-in");
    fireEvent.click(byTestId("look-around"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/tonight"));
    expect(await h.deps.prefs.firstOpenSeen()).toBe(true);
    // Browsing without an account asks for no terms.
    expect(screen.queryByTestId("terms-agree")).toBeNull();
    expect(termsKeys(h)).toEqual([]);
  });

  it("opened from inside the app it is the account ask: Not now goes back, and it says the phone's saves come along", async () => {
    const h = await harness({ signedIn: false });
    await togglePhoneSave(h.kv, { placeId: PLACE }, "Leaf Garden");
    render(h.wrap(<WelcomeScreen />));
    expect(byTestId("account-ask")).toBeTruthy();
    expect(screen.getByText("Plan this with friends?")).toBeTruthy();
    expect(screen.queryByTestId("look-around")).toBeNull();
    expect(await screen.findByText("You have 1 save on this phone. It moves to your account.")).toBeTruthy();
    fireEvent.click(byTestId("not-now"));
    expect(router.back).toHaveBeenCalled();
  });

  it("shows no Apple or Google button on iOS, Android or web", async () => {
    const was = Platform.OS;
    try {
      for (const os of ["ios", "android", "web"] as const) {
        (Platform as { OS: string }).OS = os;
        const h = await harness({ signedIn: false });
        const { unmount } = render(h.wrap(<WelcomeScreen />));
        expect(screen.queryByText(/Apple|Google/)).toBeNull();
        expect(byTestId("create-account")).toBeTruthy();
        unmount();
      }
    } finally {
      (Platform as { OS: string }).OS = was;
    }
  });

  it("a signed-in person is sent to Tonight", async () => {
    const h = await harness();
    const { container } = render(h.wrap(<WelcomeScreen />));
    expect(container.textContent).toContain("redirect:/tonight");
  });
});

describe("Create account (v3 `signup-phone`)", () => {
  it("refuses a number that is not a number, then sends a code and opens the code screen", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<PhoneScreen />));
    expect(screen.getByText("Create your account")).toBeTruthy();
    fireEvent.click(byTestId("terms-agree"));
    fireEvent.change(byTestId("phone-input"), { target: { value: "0000 10x 002" } });
    fireEvent.click(byTestId("send-code"));
    expect(await screen.findByText("Enter your mobile number, like 0712 345 678.")).toBeTruthy();
    typeNumber(h);
    fireEvent.click(byTestId("send-code"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/code"));
    expect(h.api.callsTo("/auth/otp/start")[0]!.body).toEqual({ phone: h.api.phone, deviceId: "device-abc-123" });
    await h.analytics.flush();
    expect(h.transport.sent.filter((e) => e.name !== "app_opened").map((e) => [e.name, e.properties])).toEqual([["signup_started", { method: "phone" }]]);
  });

  it("the terms box starts unticked; unticked, neither the button nor the keyboard sends a code", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<PhoneScreen />));
    expect(byTestId("terms-agree").getAttribute("aria-checked")).toBe("false");
    typeNumber(h);
    expect(disabled(byTestId("send-code"))).toBe(true);
    fireEvent.click(byTestId("send-code"));
    fireEvent.submit(byTestId("phone-input"));
    await new Promise((r) => setTimeout(r, 50));
    expect(h.api.callsTo("/auth/otp/start")).toHaveLength(0);
    fireEvent.click(byTestId("terms-agree"));
    fireEvent.click(byTestId("send-code"));
    fireEvent.click(byTestId("send-code"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/code"));
    expect(h.api.callsTo("/auth/otp/start")).toHaveLength(1);
  });

  it("links the terms and the privacy notice, says no age, and offers Sign in", async () => {
    const h = await harness({ signedIn: false });
    const open = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    render(h.wrap(<PhoneScreen />));
    fireEvent.click(byTestId("terms-link"));
    expect(open).toHaveBeenCalledWith(TERMS_URL);
    expect(TERMS_URL).toBe(`${new URL(PRIVACY_URL!).origin}/terms`);
    expect(byTestId("privacy-line").textContent).not.toMatch(/\b1[38]\b/);
    fireEvent.click(byTestId("to-sign-in"));
    expect(router.replace).toHaveBeenCalledWith("/sign-in");
    open.mockRestore();
  });

  it("names the saves waiting on this phone", async () => {
    const h = await harness({ signedIn: false });
    await togglePhoneSave(h.kv, { placeId: PLACE }, "Leaf Garden");
    render(h.wrap(<PhoneScreen />));
    expect(await screen.findByText("You have 1 save on this phone. It moves to your account.")).toBeTruthy();
  });
});

describe("Sign in (v3 `signin`)", () => {
  it("is its own screen with no terms box; Create account is one tap away", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<SignInScreen />));
    expect(screen.getByText("Welcome back")).toBeTruthy();
    expect(screen.queryByTestId("terms-agree")).toBeNull();
    typeNumber(h);
    fireEvent.click(byTestId("send-code"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/code"));
    fireEvent.click(byTestId("to-create"));
    expect(router.replace).toHaveBeenCalledWith("/phone");
  });

  it("a returning account goes straight to Tonight, never through sign-up", async () => {
    const h = await harness({ signedIn: false, newAccount: false, firstName: "Amani" });
    await h.deps.session.startPhone(h.api.phone);
    const Seed = seedCode(h, { flow: "signin" });
    render(h.wrap(<Seed />));
    fireEvent.change(byTestId("code-input"), { target: { value: "123456" } });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/tonight"));
    expect(router.replace).not.toHaveBeenCalledWith(expect.stringMatching(/^\/name/));
    expect(termsKeys(h)).toEqual([]);
  });

  it("with saves on this phone, they move in and 'Welcome back' lists them", async () => {
    const h = await harness({ signedIn: false, newAccount: false, firstName: "Amani" });
    await togglePhoneSave(h.kv, { placeId: PLACE }, "Leaf Garden");
    await h.deps.session.startPhone(h.api.phone);
    const Seed = seedCode(h, { flow: "signin" });
    render(h.wrap(<Seed />));
    fireEvent.change(byTestId("code-input"), { target: { value: "123456" } });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/moved?back=1"));
    expect(h.api.savedTargets()).toEqual([PLACE]);
    expect(await readPhoneSaves(h.kv)).toEqual([]);
  });

  it("a number that is new on Sign in goes to the name, which asks for the terms first", async () => {
    const h = await harness({ signedIn: false, newAccount: true });
    await h.deps.session.startPhone(h.api.phone);
    const Seed = seedCode(h, { flow: "signin" });
    render(h.wrap(<Seed />));
    fireEvent.change(byTestId("code-input"), { target: { value: "123456" } });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/name"));
  });
});

describe("the code (v3 `signup-code`, `code-error`)", () => {
  it("checks itself at the sixth digit; a new account goes to the name and keeps the accepted terms", async () => {
    const h = await harness({ signedIn: false, newAccount: true });
    await h.deps.session.startPhone(h.api.phone);
    const Seed = seedCode(h);
    render(h.wrap(<Seed />));
    expect(screen.getAllByTestId(/^code-cell-/)).toHaveLength(6);
    fireEvent.change(byTestId("code-input"), { target: { value: "12345" } });
    expect(h.api.callsTo("/auth/otp/verify")).toHaveLength(0);
    fireEvent.change(byTestId("code-input"), { target: { value: "123456" } });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/name"));
    expect(router.dismissAll).toHaveBeenCalled();
    const userId = userIdOf(h);
    expect(JSON.parse(h.kv.data[termsKey(userId)]!)).toMatchObject({ version: TERMS_VERSION, acceptedAt: TICKED });
    expect(await readTerms(h.kv, "someone-else")).toBeNull();
  });

  it("a wrong code says so, clears the cells, says how long codes last and offers a new one; nothing is stored", async () => {
    const h = await harness({ signedIn: false, newAccount: false });
    await h.deps.session.startPhone(h.api.phone);
    const Seed = seedCode(h);
    render(h.wrap(<Seed />));
    fireEvent.change(byTestId("code-input"), { target: { value: "999999" } });
    expect(await screen.findByText("That code didn't work. Check it, or ask for a new one.")).toBeTruthy();
    expect(byTestId("code-error").textContent).toContain("Codes last 5 minutes");
    expect((byTestId("code-input") as HTMLInputElement).value).toBe("");
    expect(termsKeys(h)).toEqual([]);
    expect(byTestId("resend-code-main")).toBeTruthy();
  });

  it("without the terms tick (Create account) it sends you back and signs nobody in", async () => {
    const h = await harness({ signedIn: false });
    await h.deps.session.startPhone(h.api.phone);
    const Seed = seedCode(h, { tickedAt: null });
    render(h.wrap(<Seed />));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/phone"));
    fireEvent.change(byTestId("code-input"), { target: { value: "123456" } });
    await new Promise((r) => setTimeout(r, 50));
    expect(h.api.callsTo("/auth/otp/verify")).toHaveLength(0);
  });

  it("a storage failure while keeping the terms does not block sign-in", async () => {
    const h = await harness({ signedIn: false, newAccount: false, firstName: "Amani" });
    await h.deps.session.startPhone(h.api.phone);
    const set = h.kv.set.bind(h.kv);
    h.kv.set = async (k, v) => {
      if (k.includes("terms")) throw new Error("disk full");
      return set(k, v);
    };
    const Seed = seedCode(h);
    render(h.wrap(<Seed />));
    fireEvent.change(byTestId("code-input"), { target: { value: "123456" } });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/tonight"));
  });
});

describe("your name (v3 `signup-name`)", () => {
  it("saves the first name and goes on to the taste pick", async () => {
    const h = await harness({ newAccount: true });
    // Create account: the box was ticked before the code, and the code screen kept that.
    await recordTerms(h.kv, userIdOf(h), { version: TERMS_VERSION, acceptedAt: TICKED });
    render(h.wrap(<NameScreen />));
    expect(disabled(byTestId("next"))).toBe(true);
    fireEvent.change(byTestId("name-input"), { target: { value: "  Amani " } });
    await waitFor(() => expect(disabled(byTestId("next"))).toBe(false));
    expect(screen.queryByTestId("terms-line")).toBeNull();
    wired();
    fireEvent.click(byTestId("next"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/taste"));
    expect(h.api.calls.find((c) => c.path === "/me" && c.method === "PATCH")!.body).toEqual({ firstName: "Amani" });
    expect((h.deps.session.getState() as { user: { firstName: string } }).user.firstName).toBe("Amani");
  });

  it("with no acceptance kept, the unticked terms box must be ticked first, then the acceptance is kept", async () => {
    const h = await harness({ newAccount: true });
    render(h.wrap(<NameScreen />));
    fireEvent.change(byTestId("name-input"), { target: { value: "Amani" } });
    expect(disabled(byTestId("next"))).toBe(true);
    fireEvent.click(await screen.findByTestId("terms-agree"));
    fireEvent.click(byTestId("next"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/taste"));
    expect(JSON.parse(h.kv.data[termsKey(userIdOf(h))]!).version).toBe(TERMS_VERSION);
  });

  it("sends a signed-out person back to Welcome", async () => {
    const h = await harness();
    render(h.wrap(<NameScreen />));
    await act(async () => {
      await h.deps.session.signOut();
    });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/welcome"));
  });
});

describe("the taste pick (v3 `taste`)", () => {
  it("six tiles, a usual spend and areas; Next sends the tiles to the suggestion engine's taste and keeps the rest on the phone", async () => {
    const h = await harness();
    render(h.wrap(<TasteScreen />));
    for (const id of ["rooftops", "nyama-choma", "live-music", "brunch", "gardens", "late-nights"]) expect(byTestId(`taste-${id}`)).toBeTruthy();
    fireEvent.click(byTestId("taste-rooftops"));
    fireEvent.click(byTestId("taste-gardens"));
    expect(byTestId("taste-rooftops").getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByText("1–2,000"));
    fireEvent.click(screen.getByText("Kilimani"));
    fireEvent.click(byTestId("next"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/needs"));
    expect(h.api.callsTo("/me/taste").map((c) => c.body)).toEqual([{ tiles: ["rooftops", "gardens"] }]);
    const local = JSON.parse(Object.entries(h.kv.data).find(([k]) => k.includes("onboarding.local"))![1]);
    expect(local).toMatchObject({ tastes: ["rooftops", "gardens"], budget: "1000_2000", areas: ["kilimani"] });
  });

  it("asks the personalisation question with the exact C-PER words, and records the answer before the taste", async () => {
    const h = await harness();
    render(h.wrap(<TasteScreen />));
    expect(screen.getByText(C_PER.body)).toBeTruthy();
    fireEvent.click(byTestId("consent-personalisation-yes"));
    await waitFor(() => expect(h.api.callsTo("/me/consents")).toHaveLength(1));
    expect(h.api.callsTo("/me/consents")[0]!.body).toMatchObject({ type: "personalisation", granted: true, wordingVersion: C_PER.version });
    fireEvent.click(byTestId("taste-brunch"));
    fireEvent.click(byTestId("next"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/needs"));
    const paths = h.api.writes().map((c) => c.path);
    expect(paths.indexOf("/me/consents")).toBeLessThan(paths.indexOf("/me/taste"));
  });

  it("Skip goes to the end of sign-up and sends nothing", async () => {
    const h = await harness();
    render(h.wrap(<TasteScreen />));
    fireEvent.click(byTestId("taste-skip"));
    expect(router.push).toHaveBeenCalledWith("/moved?skipped=2");
    expect(h.api.writes()).toEqual([]);
  });

  it("an API failure shows one plain line and stays", async () => {
    const h = await harness();
    render(h.wrap(<TasteScreen />));
    fireEvent.click(byTestId("taste-brunch"));
    h.api.failNext(503, "unavailable", "Plansy is busy. Try again in a minute.");
    fireEvent.click(byTestId("next"));
    expect(await screen.findByText("That didn't work on our side. Try again in a moment.")).toBeTruthy();
    expect(router.push).not.toHaveBeenCalledWith("/needs");
  });
});

describe("three quick taps and the health-facts yes (v3 `taste-needs`, `health-consent`)", () => {
  it("nothing is ticked at first; tapping a food need asks first and ticks nothing", async () => {
    const h = await harness();
    render(h.wrap(<NeedsScreen />));
    await screen.findByText("Halal");
    // U1: places with unknown allergy facts are still suggested, so it never promises they are not.
    expect(screen.getByTestId("needs").textContent).toContain("Always tell the venue about an allergy.");
    expect(document.body.textContent).not.toMatch(/never suggest/);
    expect(screen.getByText("Halal").closest('[role="button"]')!.getAttribute("aria-selected")).not.toBe("true");
    fireEvent.click(screen.getByText("Halal"));
    expect(router.push).toHaveBeenCalledWith("/food-consent");
    expect(h.api.writes()).toEqual([]);
  });

  it("the consent screen shows the exact C-SEN words; Save without the tick explains and records nothing", async () => {
    const h = await harness();
    render(h.wrap(<FoodConsentScreen />));
    expect(byTestId("consent-body").textContent).toBe(C_SEN.body);
    expect(byTestId("consent-tick").getAttribute("aria-checked")).toBe("false");
    expect(screen.getByText(C_SEN.yes)).toBeTruthy();
    expect(screen.getByText(C_SEN.no)).toBeTruthy();
    fireEvent.click(byTestId("consent-save"));
    expect(await screen.findByText("Tick the box first to save these, or tap Skip.")).toBeTruthy();
    expect(h.api.writes()).toEqual([]);
  });

  it("Save with the tick: the yes first, then the tapped need is saved, and the needs screen says so", async () => {
    const h = await harness();
    function Flow() {
      const { draft, update } = useOnboarding();
      if (draft.pendingNeed === null && draft.sensitiveConsent === null) update({ pendingNeed: "halal" });
      return draft.sensitiveConsent === null ? <FoodConsentScreen /> : <NeedsScreen />;
    }
    render(h.wrap(<Flow />));
    fireEvent.click(await screen.findByTestId("consent-tick"));
    fireEvent.click(byTestId("consent-save"));
    expect(await screen.findByText("Saved, with your yes. Only used to filter. Turn it off any time in Me, Privacy.")).toBeTruthy();
    expect(h.api.writes().map((c) => c.path)).toEqual(["/me/consents", "/me/sensitive"]);
    expect(h.api.callsTo("/me/consents")[0]!.body).toMatchObject({ type: "sensitive_profile", granted: true, wordingVersion: C_SEN.version });
    expect(h.api.savedSensitive()).toMatchObject({ faithRules: ["halal"], diet: [], allergies: [] });
    expect(router.back).toHaveBeenCalled();
    // Further needs tick without asking again, and Done saves them.
    fireEvent.click(screen.getByText("Nut allergy"));
    expect(router.push).not.toHaveBeenCalledWith("/food-consent");
    fireEvent.click(byTestId("done"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/moved"));
    expect(h.api.savedSensitive()).toMatchObject({ faithRules: ["halal"], allergies: ["peanut", "tree_nut"] });
  });

  it("sign-up picked up again after a restart: adding a need keeps the allergy saved before, and shows it ticked", async () => {
    const h = await harness();
    await h.deps.api.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: C_SEN.version, surface: "ios.onboarding" } });
    await h.deps.api.call("putMySensitive", { body: { allergies: ["peanut", "tree_nut", "shellfish"] } });
    function Flow() {
      const { draft, update } = useOnboarding();
      if (draft.pendingNeed === null && draft.sensitiveConsent === null) update({ pendingNeed: "halal" });
      return draft.sensitiveConsent === null ? <FoodConsentScreen /> : <NeedsScreen />;
    }
    render(h.wrap(<Flow />));
    fireEvent.click(await screen.findByTestId("consent-tick"));
    fireEvent.click(byTestId("consent-save"));
    await screen.findByTestId("needs");
    expect(h.api.savedSensitive()).toMatchObject({ faithRules: ["halal"], allergies: ["peanut", "tree_nut", "shellfish"] });
    expect(screen.getByText("Nut allergy").closest('[role="button"]')!.getAttribute("aria-selected")).toBe("true");
    // Unticked by the person: it goes, and only it.
    fireEvent.click(screen.getByText("Nut allergy"));
    fireEvent.click(byTestId("done"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/moved"));
    expect(h.api.savedSensitive()).toMatchObject({ faithRules: ["halal"], allergies: ["shellfish"] });
  });

  it("Skip: records the no, clears the food needs, saves nothing, and sign-up goes on", async () => {
    const h = await harness();
    function Flow() {
      const { draft, update } = useOnboarding();
      if (draft.pendingNeed === null && draft.sensitiveConsent === null) update({ pendingNeed: "halal" });
      return draft.sensitiveConsent === null ? <FoodConsentScreen /> : <NeedsScreen />;
    }
    render(h.wrap(<Flow />));
    fireEvent.click(await screen.findByTestId("consent-skip"));
    expect(await screen.findByText("Food needs not saved. You said not now, so nothing was kept. You can add them later in Me.")).toBeTruthy();
    expect(h.api.callsTo("/me/consents")[0]!.body).toMatchObject({ type: "sensitive_profile", granted: false });
    expect(h.api.callsTo("/me/sensitive")).toHaveLength(0);
    fireEvent.click(byTestId("done"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/moved"));
    expect(h.api.callsTo("/me/sensitive")).toHaveLength(0);
  });

  it("the most I'll spend and the areas I can't travel to are saved to the account; food needs are never kept on the phone", async () => {
    const h = await harness();
    render(h.wrap(<NeedsScreen />));
    fireEvent.click(screen.getByText("2,000"));
    fireEvent.click(screen.getByText("Karen"));
    fireEvent.click(byTestId("done"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/moved"));
    expect(h.api.savedSensitive()).toMatchObject({ maxSpendMinor: 200_000, currency: "KES", cantTravelAreaIds: [fakeAreaId("karen")] });
    expect(Object.keys(h.kv.data).filter((k) => k.includes("onboarding.local"))).toEqual([]);
    expect(JSON.stringify(h.kv.data)).not.toMatch(/halal|needs|sensitiveConsent/i);
    // Back, and both taken off again: the account follows.
    fireEvent.click(screen.getByText("No limit"));
    fireEvent.click(screen.getByText("Anywhere is fine"));
    fireEvent.click(byTestId("done"));
    await waitFor(() => expect(h.api.savedSensitive()).toMatchObject({ maxSpendMinor: null, cantTravelAreaIds: [] }));
  });

  it("limits that did not save say so and stay on the page", async () => {
    const h = await harness();
    render(h.wrap(<NeedsScreen />));
    await settled(h);
    fireEvent.click(screen.getByText("2,000"));
    h.api.failNext(503, "unavailable", "Busy.");
    fireEvent.click(byTestId("done"));
    expect(await screen.findByText("That didn't work on our side. Try again in a moment.")).toBeTruthy();
    expect(router.push).not.toHaveBeenCalledWith("/moved");
  });

  /** The consent page until it is answered, then the needs page: as the two are used. */
  function Both({ first = "halal" }: { first?: string }) {
    const { draft, update } = useOnboarding();
    if (draft.pendingNeed === null && draft.sensitiveConsent === null) update({ pendingNeed: first });
    return draft.sensitiveConsent === null ? <FoodConsentScreen /> : <NeedsScreen />;
  }
  const SAVED = /^Saved, with your yes/;
  const settled = (h: H) => waitFor(() => expect(h.api.calls.some((c) => c.path === "/me/sensitive" && c.method === "GET")).toBe(true));
  async function sayYes() {
    fireEvent.click(await screen.findByTestId("consent-tick"));
    fireEvent.click(byTestId("consent-save"));
    await screen.findByText(SAVED);
  }

  it("a second food need is saved as it is tapped, and 'Saved' waits for it", async () => {
    const h = await harness();
    render(h.wrap(<Both />));
    await sayYes();
    fireEvent.click(screen.getByText("Nut allergy"));
    expect(screen.queryByText(SAVED)).toBeNull();
    expect(await screen.findByText(SAVED)).toBeTruthy();
    expect(h.api.savedSensitive()).toMatchObject({ faithRules: ["halal"], allergies: ["peanut", "tree_nut"] });
    expect(router.push).not.toHaveBeenCalledWith("/moved");
  });

  it("a food need that did not save never says saved; Done tries again", async () => {
    const h = await harness();
    render(h.wrap(<Both />));
    await sayYes();
    h.api.failNext(503, "unavailable", "Busy.");
    fireEvent.click(screen.getByText("Nut allergy"));
    expect(await screen.findByText("Your last change isn't saved yet. Tap Done to try again.")).toBeTruthy();
    expect(screen.queryByText(SAVED)).toBeNull();
    fireEvent.click(byTestId("done"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/moved"));
    expect(h.api.savedSensitive()).toMatchObject({ allergies: ["peanut", "tree_nut"] });
  });

  it("quick taps end with the account holding what the page shows", async () => {
    const h = await harness();
    render(h.wrap(<Both />));
    await sayYes();
    for (const t of ["Nut allergy", "Vegetarian", "Halal", "Nut allergy"]) fireEvent.click(screen.getByText(t));
    expect(await screen.findByText(SAVED)).toBeTruthy();
    expect(h.api.savedSensitive()).toMatchObject({ faithRules: [], diet: ["vegetarian"], allergies: [] });
  });

  it("the account follows the page when the last food need is taken off, before any way on is offered", async () => {
    const h = await harness();
    render(h.wrap(<Both />));
    await sayYes();
    fireEvent.click(screen.getByText("Halal"));
    expect(screen.queryByTestId("needs-skip")).toBeNull();
    fireEvent.click(await screen.findByTestId("needs-skip"));
    expect(h.api.savedSensitive()).toMatchObject({ faithRules: [], diet: [], allergies: [] });
  });

  it("opened again after a restart, the page shows what the account holds", async () => {
    const h = await harness();
    await h.deps.api.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: C_SEN.version, surface: "ios.onboarding" } });
    await h.deps.api.call("putMySensitive", { body: { faithRules: ["halal"] } });
    render(h.wrap(<NeedsScreen />));
    expect(await screen.findByText(SAVED)).toBeTruthy();
    expect(screen.getByText("Halal").closest('[role="button"]')!.getAttribute("aria-pressed") ?? screen.getByText("Halal").closest('[role="button"]')!.getAttribute("aria-selected")).toBe("true");
  });

  it("the next person on this phone starts with an empty page", async () => {
    const h = await harness();
    let late: ReturnType<typeof useOnboarding>["update"] | undefined;
    function Page() {
      const o = useOnboarding();
      const first = useRef(o);
      late = first.current.update;
      if (first.current === o && o.moved.length === 0) o.setMoved([{ target: { placeId: PLACE }, name: "Leaf Garden", savedAt: TICKED }]);
      return <><Text testID="moved-count">{String(o.moved.length)}</Text><NeedsScreen /></>;
    }
    render(h.wrap(<Page />));
    await settled(h);
    act(() => late!({ needs: ["halal"], savedNeeds: ["halal"], sensitiveConsent: true, spendCap: "1000", avoid: ["karen"] }));
    expect(await screen.findByText(SAVED)).toBeTruthy();
    await act(async () => { await h.deps.session.signOut(); });
    h.api.nextPerson();
    await act(async () => {
      await h.deps.session.startPhone(h.api.phone);
      await h.deps.session.verifyPhone(h.api.phone, "123456");
    });
    // An answer of the first person's that arrives late changes nothing here.
    act(() => late!({ needs: ["nut_allergy"], savedNeeds: ["nut_allergy"], sensitiveConsent: true }));
    expect(screen.queryByText(SAVED)).toBeNull();
    expect(byTestId("moved-count").textContent).toBe("0");
    fireEvent.click(byTestId("done"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/moved"));
    expect(h.api.savedSensitive()).toBeNull();
  });
});

describe("moved to your account (v3 `move-done`)", () => {
  it("lists what moved, then Go to Today clears the pending flag and opens Tonight", async () => {
    const h = await harness({ newAccount: true });
    await h.deps.prefs.setOnboardingPending(userIdOf(h));
    function Seed() {
      const { moved, setMoved } = useOnboarding();
      if (moved.length === 0) setMoved([{ target: { placeId: PLACE }, name: "Leaf Garden", savedAt: TICKED }]);
      return <MovedScreen />;
    }
    render(h.wrap(<Seed />));
    expect(await screen.findByText("Leaf Garden")).toBeTruthy();
    expect(screen.getByText("Moved · 1 save")).toBeTruthy();
    fireEvent.click(byTestId("go-today"));
    await waitFor(() => expect(router.dismissTo).toHaveBeenCalledWith("/tonight"));
    expect(await h.deps.prefs.onboardingPendingFor()).toBeNull();
    await h.analytics.flush();
    expect(h.transport.sent.map((e) => e.name)).toContain("onboarding_completed");
  });

  it("back=1 says Welcome back", async () => {
    searchParams.back = "1";
    const h = await harness();
    render(h.wrap(<MovedScreen />));
    expect(screen.getByText(/^Welcome back/)).toBeTruthy();
  });
});

describe("first open", () => {
  it("draws one logo, the Plansy one", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<FirstOpenScreen holdMs={600_000} />));
    expect(screen.getAllByTestId("plansy-wordmark")).toHaveLength(1);
  });
});

describe("pwfix22: the sign-up pages say what happened", () => {
  it("Save and Skip have the same look", async () => {
    const h = await harness();
    render(h.wrap(<FoodConsentScreen />));
    const look = (id: string) => [...byTestId(id).querySelectorAll("*"), byTestId(id)].map((e) => `${e.getAttribute("class")}|${e.getAttribute("style")}`);
    expect(look("consent-save")).toEqual(look("consent-skip"));
  });

  it("Moved says which saves did not move, and names one that is no longer listed", async () => {
    const h = await harness();
    function Seed() {
      const { moved, setMoved, setNotMoved } = useOnboarding();
      if (moved.length === 0) {
        setMoved([{ target: { placeId: PLACE }, name: "Leaf Garden", savedAt: TICKED }]);
        setNotMoved({ saves: 1, plans: 0, unsure: 0, dropped: [{ target: { placeId: PLACE }, name: "Closed Bar", savedAt: TICKED }] });
      }
      return <MovedScreen />;
    }
    render(h.wrap(<Seed />));
    expect(await screen.findByText("1 save didn't move. It is still on this phone.")).toBeTruthy();
    expect(screen.getByText("Closed Bar is no longer listed, so it wasn't saved.")).toBeTruthy();
    expect(screen.getByText("We moved some of what you had on this phone into your account.")).toBeTruthy();
    expect(screen.queryByText("We moved what you had on this phone into your account.")).toBeNull();
  });

  it("Moved never says all moved when nothing did", async () => {
    const h = await harness();
    function Seed() {
      const { notMoved, setNotMoved } = useOnboarding();
      if (notMoved.saves === 0) setNotMoved({ saves: 2, plans: 1, unsure: 1, dropped: [] });
      return <MovedScreen />;
    }
    render(h.wrap(<Seed />));
    expect(await screen.findByText("1 plan and 2 saves didn't move. They are still on this phone.")).toBeTruthy();
    expect(screen.getByText("We couldn't check that 1 plan moved. It is still on this phone.")).toBeTruthy();
    expect(screen.getByText("Your account is ready.")).toBeTruthy();
  });

  it("a sign-in where the only save was not listed any more still stops at Moved", async () => {
    const h = await harness({ signedIn: false, newAccount: false, firstName: "Amani" });
    await togglePhoneSave(h.kv, { placeId: PLACE }, "Leaf Garden");
    h.api.markGone(PLACE);
    await h.deps.session.startPhone(h.api.phone);
    const Seed = seedCode(h, { flow: "signin" });
    render(h.wrap(<Seed />));
    fireEvent.change(byTestId("code-input"), { target: { value: "123456" } });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/moved?back=1"));
  });

  it("a long name in the title may break, so it is not cut at the edges", async () => {
    const h = await harness({ firstName: "Wolfeschlegelsteinhausenbergerdor" });
    render(h.wrap(<MovedScreen />));
    const title = screen.getByText(/Wolfeschlegel/);
    expect(getComputedStyle(title).alignSelf).toBe("stretch");
    expect(getComputedStyle(title).wordBreak).toBe("break-word");
  });

  it("after five refused codes the page asks for a new one", async () => {
    const h = await harness({ signedIn: false, newAccount: true });
    await h.deps.session.startPhone(h.api.phone);
    const Seed = seedCode(h);
    render(h.wrap(<Seed />));
    for (let i = 1; i <= 5; i += 1) {
      h.api.failNext(400, "code_wrong", "That code isn't right or has run out. Check the SMS, or ask for a new one.");
      fireEvent.change(byTestId("code-input"), { target: { value: `00000${i}` } });
      await waitFor(() => expect(h.api.callsTo("/auth/otp/verify")).toHaveLength(i));
      await screen.findByTestId("code-error-text");
      if (i < 5) expect(byTestId("code-error-text").textContent).toContain("isn't right or has run out");
    }
    await waitFor(() => expect(byTestId("code-error-text").textContent).toBe("This code has been refused five times. Ask for a new code."));
  });
});
