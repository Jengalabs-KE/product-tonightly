/**
 * pb6 Me and Privacy (prototype v3 `me`, `me-theme`, `privacy` and its turn-off and turn-on screens), on the fake API.
 *   - Me shows real counts, and "–" (never a made-up number) when a count fails.
 *   - Appearance: System, Light or Dark, saved on the phone; Low data is the one switch; Reduce motion.
 *   - Privacy and consents: the real state of contacts, location and health facts; turning one off asks first and
 *     deletes what the note says; turning one back on asks for the yes again.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { SettingsPageView } from "../../settings";
import { LOW_DATA_KEY, resetLowData, useLowData } from "../../settings/lowData";
import { THEME_KEY, resetAppearance, themeChoice } from "../../settings/appearance";
import { MeProfile } from "../Profile";
import { nav } from "../nav";
import { MeStack } from "./meStack";
import { b17Harness } from "./harness";

vi.setConfig({ testTimeout: 20_000 });

const press = (el: HTMLElement) => fireEvent.click(el);
const tid = (id: string) => screen.getByTestId(id);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetLowData();
  resetAppearance();
  localStorage.clear();
});

/** Records a yes (or a no) on the fake API, as the person would have at sign-up. */
async function consent(h: Awaited<ReturnType<typeof b17Harness>>, type: string, granted: boolean, version = "v-test") {
  await h.deps.api.call("recordConsent", { body: { type: type as never, granted, wordingVersion: version, surface: "ios.onboarding" } });
}

describe("Me (v3)", () => {
  it("shows the profile row, real counts and the settings rows, with no Kit or Art rows", async () => {
    const h = await b17Harness();
    render(h.wrap(<MeProfile />));
    expect(await screen.findByTestId("me-name")).toBeTruthy();
    // Want to go: one save; Your Takes: the fake's own Takes; Groups: two crews.
    await waitFor(() => expect(tid("open-spots").getAttribute("aria-label")).toContain("Want to go, 1"));
    await waitFor(() => expect(tid("open-crews").getAttribute("aria-label")).toContain("Groups, 2"));
    await waitFor(() => expect(tid("open-takes").getAttribute("aria-label")).toMatch(/Your Takes, \d+/));
    expect(tid("me-appearance").getAttribute("aria-label")).toContain("Appearance, System");
    expect(tid("me-low-data").getAttribute("role")).toBe("switch");
    expect(tid("me-food")).toBeTruthy();
    expect(tid("me-privacy")).toBeTruthy();
    expect(screen.queryByText("Kit")).toBeNull();
    expect(screen.queryByText(/Nairobi art set/)).toBeNull();
  });

  it("a count that fails shows –, and the settings rows still work", async () => {
    const h = await b17Harness();
    h.world.notServed.add("GET /me/saves");
    h.world.notServed.add("GET /crews");
    render(h.wrap(<MeProfile />));
    await waitFor(() => expect(tid("open-spots").getAttribute("aria-label")).toContain("Want to go, –"));
    await waitFor(() => expect(tid("open-crews").getAttribute("aria-label")).toContain("Groups, –"));
    press(tid("me-privacy"));
    expect(router.push).toHaveBeenCalledWith(nav.settings("consents"));
  });

  it("the profile row opens Your Takes; Appearance and Taste open their pages", async () => {
    const h = await b17Harness();
    render(h.wrap(<MeStack />));
    press(await screen.findByTestId("me-card"));
    expect(router.push).toHaveBeenCalledWith(nav.mine("takes"));
    expect(await screen.findByTestId("me-takes")).toBeTruthy();
    press(screen.getByLabelText("Back to Me"));
    expect(screen.queryByTestId("me-takes")).toBeNull();
    press(await screen.findByTestId("me-appearance"));
    expect(router.push).toHaveBeenCalledWith(nav.settings("appearance"));
    press(tid("me-food"));
    expect(router.push).toHaveBeenCalledWith(nav.settings("food"));
    press(tid("me-limits"));
    expect(router.push).toHaveBeenCalledWith(nav.settings("limits"));
  });

  it("Interests has its own row, and the food row says what it opens", async () => {
    const h = await b17Harness();
    render(h.wrap(<MeProfile />));
    expect((await screen.findByTestId("me-interests")).getAttribute("aria-label")).toBe("Interests");
    expect(tid("me-food").getAttribute("aria-label")).toBe("Food needs");
    press(tid("me-interests"));
    expect(router.push).toHaveBeenCalledWith(nav.settings("interests"));
  });

  it("the Low data switch on Me is the one switch every screen reads", async () => {
    const h = await b17Harness();
    let seen = false;
    function Reader() {
      seen = useLowData();
      return null;
    }
    render(h.wrap(<><MeProfile /><Reader /></>));
    press(await screen.findByTestId("me-low-data"));
    await waitFor(() => expect(seen).toBe(true));
    expect(localStorage.getItem(LOW_DATA_KEY)).toBe("1");
  });
});

describe("Appearance", () => {
  it("System is chosen at first; Dark is saved on the phone and Me shows it", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsPageView page="appearance" />));
    const system = await screen.findByTestId("theme-system");
    expect(system.getAttribute("aria-label")).toContain("selected");
    expect(system.getAttribute("aria-label")).not.toContain("not selected");
    expect(screen.getByText(/Dark is grey, never black/)).toBeTruthy();
    press(tid("theme-dark"));
    await waitFor(() => expect(themeChoice()).toBe("dark"));
    expect(tid("theme-dark").getAttribute("aria-label")).not.toContain("not selected");
    expect(tid("theme-system").getAttribute("aria-label")).toContain("not selected");
    cleanup();
    render(h.wrap(<MeProfile />));
    await waitFor(() => expect(tid("me-appearance").getAttribute("aria-label")).toContain("Appearance, Dark"));
    expect(localStorage.getItem(THEME_KEY)).toBe("dark");
  });

  it("has the Low data and Reduce motion switches", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsPageView page="appearance" />));
    const reduce = await screen.findByTestId("reduce-motion");
    expect(reduce.getAttribute("aria-checked")).toBe("false");
    press(reduce);
    await waitFor(() => expect(tid("reduce-motion").getAttribute("aria-checked")).toBe("true"));
    expect(tid("appearance-low-data").getAttribute("role")).toBe("switch");
  });
});

describe("Privacy and consents", () => {
  it("shows the real state of each consent", async () => {
    const h = await b17Harness();
    await consent(h, "contacts", true);
    await consent(h, "location", false);
    render(h.wrap(<SettingsPageView page="consents" />));
    await waitFor(() => expect(tid("consent-contacts").getAttribute("aria-checked")).toBe("true"));
    expect(tid("consent-location").getAttribute("aria-checked")).toBe("false");
    expect(tid("consent-health").getAttribute("aria-checked")).toBe("false");
  });

  it("turning health facts off asks first, then deletes the saved food needs", async () => {
    const h = await b17Harness();
    await consent(h, "sensitive_profile", true, "c-sen-1");
    await h.deps.api.call("putMySensitive", { body: { allergies: ["peanuts"], diet: [] } as never });
    expect(h.api.savedSensitive()).not.toBeNull();
    render(h.wrap(<SettingsPageView page="consents" />));
    await waitFor(() => expect(tid("consent-health").getAttribute("aria-checked")).toBe("true"));
    press(tid("consent-health"));
    // Nothing is sent before the person confirms.
    const sheet = await screen.findByTestId("turn-off-sensitive_profile");
    expect(h.api.savedSensitive()).not.toBeNull();
    press(within(sheet).getByText("Turn off and delete"));
    expect(await screen.findByText(/Health facts are off/)).toBeTruthy();
    expect(h.api.savedSensitive()).toBeNull();
    await waitFor(() => expect(tid("consent-health").getAttribute("aria-checked")).toBe("false"));
    // The withdrawal is recorded against the words that were agreed to.
    const sent = h.api.calls.filter((c) => c.path === "/me/consents" && c.method === "POST").pop();
    expect(sent?.body).toMatchObject({ type: "sensitive_profile", granted: false, wordingVersion: "c-sen-1" });
  });

  it("Keep it on changes nothing", async () => {
    const h = await b17Harness();
    await consent(h, "contacts", true, "c-con-1");
    render(h.wrap(<SettingsPageView page="consents" />));
    await waitFor(() => expect(tid("consent-contacts").getAttribute("aria-checked")).toBe("true"));
    const before = h.api.calls.length;
    press(tid("consent-contacts"));
    press(within(await screen.findByTestId("turn-off-contacts")).getByText("Keep it on"));
    await waitFor(() => expect(screen.queryByTestId("turn-off-contacts")).toBeNull());
    expect(h.api.calls.slice(before).some((c) => c.path === "/me/consents" && c.method === "POST")).toBe(false);
  });

  it("contacts off says the matches are deleted; contacts cannot be turned on again yet", async () => {
    const h = await b17Harness();
    await consent(h, "contacts", true, "c-con-1");
    render(h.wrap(<SettingsPageView page="consents" />));
    await waitFor(() => expect(tid("consent-contacts").getAttribute("aria-checked")).toBe("true"));
    press(tid("consent-contacts"));
    const sheet = await screen.findByTestId("turn-off-contacts");
    expect(within(sheet).getByText(/deletes your matches/)).toBeTruthy();
    press(within(sheet).getByText("Turn off and delete"));
    expect(await screen.findByText(/Contacts are off/)).toBeTruthy();
    await waitFor(() => expect(tid("consent-contacts").getAttribute("aria-checked")).toBe("false"));
    // No way back on while contact matching does not exist: no question, nothing recorded.
    const before = h.api.calls.length;
    press(tid("consent-contacts"));
    expect(screen.queryByTestId("ask-contacts")).toBeNull();
    expect(tid("consent-contacts").textContent).toContain("opens soon");
    expect(h.api.calls.slice(before).some((c) => c.path === "/me/consents" && c.method === "POST")).toBe(false);
  });

  it("location off says distances stop; back on asks again, and No leaves it off", async () => {
    const h = await b17Harness();
    await consent(h, "location", true, "c-loc-1");
    render(h.wrap(<SettingsPageView page="consents" />));
    await waitFor(() => expect(tid("consent-location").getAttribute("aria-checked")).toBe("true"));
    press(tid("consent-location"));
    const sheet = await screen.findByTestId("turn-off-location");
    // Saved inside act, so the switch that is free again also takes the next tap.
    await act(async () => press(within(sheet).getByText("Turn off")));
    expect(await screen.findByText(/Location is off\. Distances stop showing/)).toBeTruthy();
    const before = h.api.calls.length;
    press(tid("consent-location"));
    press(within(await screen.findByTestId("ask-location")).getByText("Not now"));
    await waitFor(() => expect(screen.queryByTestId("ask-location")).toBeNull());
    expect(tid("consent-location").getAttribute("aria-checked")).toBe("false");
    // A No records nothing: it was already off.
    expect(h.api.calls.slice(before).some((c) => c.path === "/me/consents" && c.method === "POST")).toBe(false);
    expect(screen.getByText(/type an area instead/)).toBeTruthy();
  });

  it("turning health facts on goes through the consent first, with no need ticked", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsPageView page="consents" />));
    await waitFor(() => expect(tid("consent-health").getAttribute("aria-checked")).toBe("false"));
    press(tid("consent-health"));
    expect(router.push).toHaveBeenCalledWith(nav.settings("food-on"));
    cleanup();
    render(h.wrap(<SettingsPageView page="food-on" />));
    // The C-SEN words and the separate tick; Save stays off until the tick; no need is ticked.
    expect(await screen.findByTestId("food-consent")).toBeTruthy();
    expect(tid("food-save").getAttribute("aria-disabled")).toBe("true");
    expect(document.querySelectorAll('[aria-selected="true"]')).toHaveLength(0);
    expect(document.querySelectorAll('[aria-selected="false"]').length).toBeGreaterThan(0);
  });

  it("with a need still saved (turned on from another device), the form shows it ticked and adding one keeps it", async () => {
    const h = await b17Harness();
    await consent(h, "sensitive_profile", true, "c-sen-1");
    await h.deps.api.call("putMySensitive", { body: { allergies: ["peanut", "tree_nut"] } });
    render(h.wrap(<SettingsPageView page="food-on" />));
    await screen.findByTestId("food-save");
    for (const n of ["Peanuts", "Tree nuts"]) expect(tid(`allergen-${n}`).getAttribute("aria-checked")).toBe("true");
    press(screen.getByText("Halal"));
    press(tid("food-save"));
    await waitFor(() => expect(h.api.savedSensitive()).toMatchObject({ allergies: ["peanut", "tree_nut"], faithRules: ["halal"] }));
  });
});
