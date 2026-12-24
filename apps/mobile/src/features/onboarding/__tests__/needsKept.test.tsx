/** What the account holds and the needs page has no chip for stays in the account, whatever the person taps and when. Made-up people only. */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { C_SEN } from "@/src/shell/consents";
import { router } from "@/src/shell/__tests__/setup";
import { useOnboarding } from "../Onboarding";
import { FoodConsentScreen } from "../screens/FoodConsent";
import { NeedsScreen } from "../screens/Needs";
import { harness } from "./harness";

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

const SAVE = "PUT /me/sensitive";
const chip = (name: string) => screen.getByText(name).closest<HTMLElement>('[role="button"]')!;
const quiet = () => act(async () => { await new Promise((r) => setTimeout(r, 200)); });

/** Taps a chip as the page is drawn, before its effects have run. */
function TapAtOnce({ name }: { name: string }) {
  useLayoutEffect(() => { chip(name).click(); }, [name]);
  return null;
}
/** The health page first, then the needs page. */
function Flow({ early }: { early?: string }) {
  const { draft, update } = useOnboarding();
  if (draft.pendingNeed === null && draft.sensitiveConsent === null) update({ pendingNeed: "halal" });
  if (draft.sensitiveConsent === null) return <FoodConsentScreen />;
  return <><NeedsScreen />{early ? <TapAtOnce name={early} /> : null}</>;
}
/** The account holds a nut allergy, which has a chip, and shellfish, which has none. */
async function account() {
  const h = await harness();
  await h.deps.api.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: C_SEN.version, surface: "ios.onboarding" } });
  await h.deps.api.call("putMySensitive", { body: { allergies: ["peanut", "tree_nut", "shellfish"] } });
  return h;
}
const sayYes = async () => {
  fireEvent.click(await screen.findByTestId("consent-tick"));
  fireEvent.click(screen.getByTestId("consent-save"));
};

it("a tap after the page could not read the account keeps what it has no chip for", async () => {
  const h = await account();
  render(h.wrap(<Flow />));
  const open = h.api.hold(SAVE);
  await sayYes();
  await waitFor(() => expect(h.api.callsTo("/me/sensitive")).toHaveLength(2));
  // The next call is the needs page reading the account.
  h.api.failNext(503, "unavailable", "Try again.");
  open();
  await screen.findByTestId("needs");
  await quiet();
  expect(h.api.savedSensitive()).toMatchObject({ allergies: ["peanut", "tree_nut", "shellfish"] });
  fireEvent.click(chip("Vegetarian"));
  await quiet();
  expect(h.api.savedSensitive()).toMatchObject({ faithRules: ["halal"], diet: ["vegetarian"], allergies: expect.arrayContaining(["peanut", "tree_nut", "shellfish"]) });
});

it("Done after the page could not read the account keeps what it has no chip for", async () => {
  const h = await account();
  render(h.wrap(<Flow />));
  const open = h.api.hold(SAVE);
  await sayYes();
  await waitFor(() => expect(h.api.callsTo("/me/sensitive")).toHaveLength(2));
  h.api.failNext(503, "unavailable", "Try again.");
  open();
  await screen.findByTestId("needs");
  await quiet();
  // The tap is not saved either, so Done sends the food needs.
  h.api.failNext(503, "unavailable", "Try again.");
  fireEvent.click(chip("Vegetarian"));
  expect(await screen.findByText(/^Your last change isn't saved yet/)).toBeTruthy();
  fireEvent.click(screen.getByTestId("done"));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith("/moved"));
  expect(h.api.savedSensitive()).toMatchObject({ faithRules: ["halal"], diet: ["vegetarian"], allergies: expect.arrayContaining(["peanut", "tree_nut", "shellfish"]) });
});

it("a tap as the page is drawn keeps what it has no chip for", async () => {
  const h = await account();
  render(h.wrap(<Flow early="Nut allergy" />));
  await sayYes();
  await screen.findByTestId("needs");
  await quiet();
  expect(h.api.savedSensitive()).toMatchObject({ faithRules: ["halal"], allergies: ["shellfish"] });
});

it("a tap in the moment the saved needs are drawn changes the need, and does not ask again", async () => {
  const h = await account();
  function Page() {
    const { draft } = useOnboarding();
    return <><NeedsScreen />{draft.sensitiveConsent === true ? <TapAtOnce name="Vegetarian" /> : null}</>;
  }
  render(h.wrap(<Page />));
  await waitFor(() => expect(chip("Nut allergy").getAttribute("aria-selected")).toBe("true"));
  await quiet();
  expect(router.push).not.toHaveBeenCalledWith("/food-consent");
  expect(h.api.savedSensitive()).toMatchObject({ diet: ["vegetarian"], allergies: expect.arrayContaining(["peanut", "tree_nut", "shellfish"]) });
});

it("a tap in the moment the page changes starts from what it shows now", async () => {
  const h = await harness();
  await h.deps.api.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: C_SEN.version, surface: "ios.onboarding" } });
  await h.deps.api.call("putMySensitive", { body: { faithRules: ["halal"] } });
  const both = ["halal", "nut_allergy"];
  function Page() {
    const { draft, update } = useOnboarding();
    const more = () => update({ needs: both, savedNeeds: both, held: { allergies: ["peanut", "tree_nut"], diet: [], faithRules: ["halal"] } });
    return <><button data-testid="more" onClick={more} /><NeedsScreen />{draft.needs.length === 2 ? <TapAtOnce name="Nut allergy" /> : null}</>;
  }
  render(h.wrap(<Page />));
  await screen.findByText(/^Saved, with your yes/);
  await h.deps.api.call("putMySensitive", { body: { allergies: ["peanut", "tree_nut"] } });
  fireEvent.click(screen.getByTestId("more"));
  await quiet();
  expect(chip("Nut allergy").getAttribute("aria-selected")).not.toBe("true");
  expect(h.api.savedSensitive()).toMatchObject({ faithRules: ["halal"], allergies: [] });
});

it("before the account is read there are no chips, and what has no chip is shown in words after it", async () => {
  const h = await account();
  const open = h.api.hold("GET /me/sensitive");
  render(h.wrap(<NeedsScreen />));
  await quiet();
  expect(screen.getByText("Checking your food needs…")).toBeTruthy();
  expect(screen.queryByText("Nut allergy")).toBeNull();
  open();
  expect((await screen.findByTestId("needs-also")).textContent).toContain("Shellfish");
  expect(chip("Nut allergy").getAttribute("aria-selected")).toBe("true");
});

it("an account that cannot be read is said, with no chips; Try again shows it, and nothing was saved", async () => {
  const h = await account();
  const before = h.api.callsTo("/me/sensitive").length;
  h.api.failNext(503, "unavailable", "Try again.");
  render(h.wrap(<NeedsScreen />));
  expect(await screen.findByText(/^We couldn't check/)).toBeTruthy();
  expect(screen.queryByText("Nut allergy")).toBeNull();
  fireEvent.click(screen.getByTestId("needs-look-again"));
  expect((await screen.findByTestId("needs-also")).textContent).toContain("Shellfish");
  expect(h.api.callsTo("/me/sensitive")).toHaveLength(before);
});

it("an allergy added on another device while the page is open stays when a need is tapped here", async () => {
  const h = await account();
  render(h.wrap(<NeedsScreen />));
  await screen.findByTestId("needs-also");
  await h.deps.api.call("putMySensitive", { body: { allergies: ["peanut", "tree_nut", "shellfish", "gluten", "sesame"] } });
  fireEvent.click(chip("Halal"));
  await waitFor(() => expect(h.api.savedSensitive()).toMatchObject({ faithRules: ["halal"] }));
  await quiet();
  expect([...(h.api.savedSensitive()!.allergies as string[])].sort()).toEqual(["gluten", "peanut", "sesame", "shellfish", "tree_nut"]);
  expect(chip("Gluten-free").getAttribute("aria-selected")).toBe("true");
  expect(screen.getByTestId("needs-also").textContent).toContain("Sesame");
});
