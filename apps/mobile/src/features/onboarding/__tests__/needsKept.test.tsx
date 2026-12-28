/** What the account holds and the needs page has no chip for stays in the account, whatever the person taps and when. Made-up people only. */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useLayoutEffect, useState } from "react";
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

/** The page, left and opened again with the button. */
function Again() {
  const [n, setN] = useState(0);
  return <><button data-testid="again" onClick={() => setN(n + 1)} /><NeedsScreen key={n} /></>;
}
const tap = async (el: HTMLElement) => { fireEvent.click(el); await quiet(); };
const answer = (h: Awaited<ReturnType<typeof harness>>, granted: boolean) =>
  h.deps.api.call("recordConsent", { body: { type: "sensitive_profile", granted, wordingVersion: C_SEN.version, surface: "ios.onboarding" } });
async function opened(body: Record<string, string[]>) {
  const h = await harness();
  await answer(h, true);
  await h.deps.api.call("putMySensitive", { body });
  render(h.wrap(<Again />));
  await screen.findByText(/^Saved, with your yes/);
  await quiet();
  return h;
}
const page = () => screen.getByTestId("needs").textContent;

it("a need tapped but not saved is still there after the page is left and opened again, and Done saves it", async () => {
  const h = await opened({ faithRules: ["halal"] });
  h.api.failNext(503, "unavailable", "Try again.");
  await tap(chip("Nut allergy"));
  await tap(screen.getByTestId("again"));
  expect(chip("Nut allergy").getAttribute("aria-selected")).toBe("true");
  expect(page()).toContain("isn't saved yet");
  await tap(screen.getByTestId("done"));
  expect(h.api.savedSensitive()).toMatchObject({ faithRules: ["halal"], allergies: ["peanut", "tree_nut"] });
});

it("a need put on and taken off again leaves what was there before it", async () => {
  const h = await opened({ allergies: ["peanut"] });
  expect(screen.getByTestId("needs-also").textContent).toContain("Peanuts");
  expect(page()).not.toContain("No food needs saved");
  expect(screen.queryByTestId("needs-skip")).toBeNull();
  await tap(chip("Nut allergy"));
  expect(h.api.savedSensitive()).toMatchObject({ allergies: ["peanut", "tree_nut"] });
  await tap(chip("Nut allergy"));
  expect(h.api.savedSensitive()).toMatchObject({ allergies: ["peanut"] });
});

it("the same when the save that put it on had no answer", async () => {
  const h = await opened({ allergies: ["peanut"] });
  h.api.lose(SAVE);
  await tap(chip("Nut allergy"));
  await tap(chip("Nut allergy"));
  expect(h.api.savedSensitive()).toMatchObject({ allergies: ["peanut"] });
});

it("what was there before is not put back once it was taken off somewhere else", async () => {
  const h = await opened({ allergies: ["peanut"] });
  await tap(chip("Nut allergy"));
  await tap(chip("Nut allergy"));
  await h.deps.api.call("putMySensitive", { body: { allergies: [] } });
  await tap(chip("Halal"));
  expect(h.api.savedSensitive()).toMatchObject({ faithRules: ["halal"], allergies: [] });
});

it("food needs turned off somewhere else: Done says so and stays, and only the next Done goes on", async () => {
  const h = await opened({ faithRules: ["halal"] });
  await answer(h, false);
  await tap(chip("Nut allergy"));
  await tap(screen.getByTestId("done"));
  expect(router.push).not.toHaveBeenCalledWith("/moved");
  expect(page()).toContain("turned off somewhere else");
  expect(h.api.savedSensitive()).toBeNull();
  await tap(screen.getByTestId("done"));
  expect(router.push).toHaveBeenCalledWith("/moved");
  expect(h.api.savedSensitive()).toBeNull();
});

it("a removal that is refused is not called saved, and Done sends it again", async () => {
  const h = await opened({ faithRules: ["halal"] });
  h.api.lose(SAVE);
  await tap(chip("Nut allergy"));
  const open = h.api.hold(SAVE, "before");
  await tap(chip("Nut allergy"));
  h.api.failNext(503, "unavailable", "Try again.");
  open();
  await quiet();
  expect(h.api.savedSensitive()).toMatchObject({ allergies: ["peanut", "tree_nut"] });
  expect(page()).toContain("isn't saved yet");
  await tap(screen.getByTestId("done"));
  expect(h.api.savedSensitive()).toMatchObject({ faithRules: ["halal"], allergies: [] });
});

it("a need tapped after coming back, while the save of the page before is still on its way, is saved too", async () => {
  const h = await opened({ allergies: ["shellfish"] });
  const open = h.api.hold(SAVE);
  await tap(chip("Nut allergy"));
  await tap(screen.getByTestId("again"));
  await tap(chip("Halal"));
  open();
  await quiet();
  expect(chip("Halal").getAttribute("aria-selected")).toBe("true");
  expect(chip("Nut allergy").getAttribute("aria-selected")).toBe("true");
  expect(h.api.savedSensitive()).toMatchObject({ faithRules: ["halal"], allergies: expect.arrayContaining(["shellfish", "peanut", "tree_nut"]) });
  expect(page()).toMatch(/Saved, with your yes/);
});

it("a need taken off without an answer, then confirmed, does not take off what another phone adds later", async () => {
  const h = await opened({ allergies: ["peanut", "tree_nut"], faithRules: ["halal"] });
  h.api.lose(SAVE);
  await tap(chip("Nut allergy"));
  await tap(screen.getByTestId("done"));
  await tap(screen.getByTestId("again"));
  await h.deps.api.call("putMySensitive", { body: { allergies: ["peanut", "tree_nut"] } });
  await tap(chip("Vegetarian"));
  expect(h.api.savedSensitive()).toMatchObject({ allergies: ["peanut", "tree_nut"] });
});

it("the same after two refused taps that cancel out", async () => {
  const h = await opened({ faithRules: ["halal"] });
  h.api.failNext(503, "unavailable", "Try again.");
  await tap(chip("Nut allergy"));
  h.api.failNext(503, "unavailable", "Try again.");
  await tap(chip("Nut allergy"));
  await tap(screen.getByTestId("done"));
  await h.deps.api.call("putMySensitive", { body: { allergies: ["peanut", "tree_nut"] } });
  await tap(screen.getByTestId("again"));
  await tap(screen.getByTestId("done"));
  expect(h.api.savedSensitive()).toMatchObject({ allergies: ["peanut", "tree_nut"] });
});

it("a need tapped but not saved, on an account with a yes and nothing saved yet, stays through every look", async () => {
  const h = await harness();
  function Page() {
    const { draft, update } = useOnboarding();
    return <><button data-testid="ask" onClick={() => update({ pendingNeed: "halal" })} /><Again />{draft.pendingNeed !== null ? <FoodConsentScreen /> : null}</>;
  }
  render(h.wrap(<Page />));
  await quiet();
  fireEvent.click(screen.getByTestId("ask"));
  // The yes is kept, and the save after it is not sent. Back, so nothing is saved.
  const open = h.api.hold("POST /me/consents");
  await sayYes();
  await waitFor(() => expect(h.api.callsTo("/me/consents")).toHaveLength(1));
  h.api.failNext(503, "unavailable", "Try again.");
  open();
  await quiet();
  fireEvent.click(screen.getAllByLabelText("Back").at(-1)!);
  await quiet();
  expect(h.api.savedSensitive()).toBeNull();
  h.api.failNext(503, "unavailable", "Try again.");
  await tap(chip("Nut allergy"));
  await tap(screen.getByTestId("again"));
  expect(chip("Nut allergy").getAttribute("aria-selected")).toBe("true");
  // Another phone saves something: the account has its first row.
  h.api.addAllergy("shellfish");
  await tap(screen.getByTestId("again"));
  expect(chip("Nut allergy").getAttribute("aria-selected")).toBe("true");
  await tap(screen.getByTestId("done"));
  expect([...(h.api.savedSensitive()!.allergies as string[])].sort()).toEqual(["peanut", "shellfish", "tree_nut"]);
});
