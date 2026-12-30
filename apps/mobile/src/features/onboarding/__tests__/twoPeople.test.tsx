/** Sign-up on one phone, by two people in turn: what one of them answered is never saved for the other, nor after a no. */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { C_SEN } from "@/src/shell/consents";
import { router } from "@/src/shell/__tests__/setup";
import { moveIn } from "../moveIn";
import { useOnboarding } from "../Onboarding";
import { readPhoneSaves, togglePhoneSave } from "../phoneKept";
import { FoodConsentScreen } from "../screens/FoodConsent";
import { NameScreen } from "../screens/Name";
import { NeedsScreen } from "../screens/Needs";
import { PhoneScreen } from "../screens/Phone";
import { TasteScreen } from "../screens/Taste";
import { harness } from "./harness";
import { hookedUp } from "@/src/shell/__tests__/listening";

type H = Awaited<ReturnType<typeof harness>>;
const PLACES = ["0b8c6f6e-1111-4222-8333-444455556666", "0b8c6f6e-1111-4222-8333-777788889999"];
const yes = (h: H) => h.deps.api.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: C_SEN.version, surface: "ios.onboarding" } });
const byTestId = (id: string) => screen.getByTestId(id);
const quiet = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });
const me = (h: H) => (h.deps.session.getState() as { user: { id: string; firstName: string | null } }).user;
const asked = (h: H, call: string) => waitFor(() => expect(h.api.calls.some((c) => `${c.method} ${c.path}` === call)).toBe(true));

async function nextPerson(h: H) {
  await act(async () => { await h.deps.session.signOut(); });
  h.api.nextPerson();
  await act(async () => {
    await h.deps.session.startPhone(h.api.phone);
    await h.deps.session.verifyPhone(h.api.phone, "123456");
  });
}

/**
 * The consent page while a food need waits for its answer, then the needs page. The button asks about a need at any
 * moment: the needs page itself shows no food needs while it checks the account.
 */
function Steps() {
  const { draft, update } = useOnboarding();
  return <><button data-testid="ask" onClick={() => update({ pendingNeed: "halal" })} /><NeedsScreen />{draft.pendingNeed !== null ? <FoodConsentScreen /> : null}</>;
}

beforeEach(() => {
  vi.clearAllMocks();
  router.canGoBack.mockImplementation(() => true);
});

describe("two people in turn", () => {
  it("limits still waiting to be saved are not saved for the next person", async () => {
    const h = await harness();
    const open = h.api.hold("GET /me/sensitive");
    render(h.wrap(<NeedsScreen />));
    await asked(h, "GET /me/consents");
    fireEvent.click(screen.getByText("2,000"));
    fireEvent.click(byTestId("done"));
    await nextPerson(h);
    open();
    await quiet();
    expect(h.api.savedSensitive()).toBeNull();
    expect(router.push).not.toHaveBeenCalledWith("/moved");
  });

  it("Next on the taste page with nothing picked does not move the next person on, and keeps nothing", async () => {
    const h = await harness();
    const first = me(h).id;
    render(h.wrap(<TasteScreen />));
    // The phone is slow to keep the answers, and someone else signs in meanwhile.
    let open = () => {};
    const real = h.kv.get;
    vi.spyOn(h.kv, "get").mockImplementation(async (key) => {
      if (key.includes("onboarding.local")) await new Promise<void>((r) => (open = r));
      return real(key);
    });
    fireEvent.click(byTestId("next"));
    await quiet();
    h.api.nextPerson();
    await act(async () => {
      await h.deps.session.startPhone(h.api.phone);
      await h.deps.session.verifyPhone(h.api.phone, "123456");
    });
    open();
    await quiet();
    expect(me(h).id).not.toBe(first);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("a Done that waits with nothing to save does not move the next person on", async () => {
    const h = await harness();
    const open = h.api.hold("GET /me/sensitive");
    render(h.wrap(<NeedsScreen />));
    await asked(h, "GET /me/consents");
    fireEvent.click(byTestId("done"));
    await nextPerson(h);
    open();
    await quiet();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("food needs still waiting to be saved are not saved for the next person, who said yes to their own", async () => {
    const h = await harness();
    await yes(h);
    await h.deps.api.call("putMySensitive", { body: { faithRules: ["halal"] } });
    render(h.wrap(<NeedsScreen />));
    await screen.findByText(/^Saved, with your yes/);
    const open = h.api.hold("PUT /me/sensitive");
    fireEvent.click(screen.getByText("Vegetarian"));
    fireEvent.click(screen.getByText("Nut allergy"));
    fireEvent.click(byTestId("done"));
    await nextPerson(h);
    await yes(h);
    open();
    await quiet();
    expect(h.api.savedSensitive()).toBeNull();
  });

  it("a yes answered as the person leaves does not carry their food need to the next person", async () => {
    const h = await harness();
    render(h.wrap(<Steps />));
    fireEvent.click(await screen.findByText("Halal"));
    fireEvent.click(await screen.findByTestId("consent-tick"));
    const open = h.api.hold("POST /me/consents");
    fireEvent.click(byTestId("consent-save"));
    await waitFor(() => expect(h.api.callsTo("/me/consents")).toHaveLength(1));
    await nextPerson(h);
    await yes(h);
    open();
    await quiet();
    expect(h.api.savedSensitive()).toBeNull();
  });

  it("a tick, a name and an answer on the page do not stay for the next person", async () => {
    const h = await harness();
    function Page() {
      const { draft, update } = useOnboarding();
      if (draft.pendingNeed === null) update({ pendingNeed: "halal" });
      return <><NameScreen /><TasteScreen /><FoodConsentScreen /></>;
    }
    render(h.wrap(<Page />));
    fireEvent.click(await screen.findByTestId("consent-tick"));
    fireEvent.click(await screen.findByTestId("terms-agree"));
    fireEvent.change(byTestId("name-input"), { target: { value: "Made-up Amina" } });
    await nextPerson(h);
    expect((byTestId("name-input") as HTMLInputElement).value).toBe("");
    fireEvent.click(byTestId("consent-save"));
    expect(await screen.findByText("Tick the box first to save these, or tap Skip.")).toBeTruthy();
    fireEvent.change(byTestId("name-input"), { target: { value: "Made-up Baraka" } });
    await quiet();
    expect(screen.getAllByTestId("next")[0]!.getAttribute("aria-disabled")).toBe("true");
    expect(h.api.callsTo("/me/consents")).toHaveLength(0);
  });

  it("a name saved late does not become the next person's", async () => {
    const h = await harness();
    const a = me(h);
    await nextPerson(h);
    const b = me(h).id;
    await h.deps.session.setUser({ ...a, firstName: "Made-up Amina" } as Parameters<typeof h.deps.session.setUser>[0]);
    expect(me(h)).toMatchObject({ id: b, firstName: null });
  });

  it("saves that did not all move in are neither sent nor kept for the next person", async () => {
    const h = await harness();
    for (const placeId of PLACES) await togglePhoneSave(h.kv, { placeId }, "Leaf Garden");
    const open = h.api.hold("PUT /me/saves");
    const moving = moveIn(h.deps.session, h.deps.api, h.kv, me(h).id);
    await asked(h, "PUT /me/saves");
    await h.deps.session.signOut();
    // As the app's own store does when a session ends (shell/phoneKeys.ts).
    for (const placeId of PLACES) if ((await readPhoneSaves(h.kv)).some((s) => "placeId" in s.target && s.target.placeId === placeId)) await togglePhoneSave(h.kv, { placeId });
    await nextPerson(h);
    open();
    expect(await moving).toMatchObject({ plans: [], saves: [] });
    expect(h.api.savedTargets()).toEqual([]);
    expect(await readPhoneSaves(h.kv)).toEqual([]);
  });

  it("the terms tick is for the number it was given with", async () => {
    const h = await harness({ signedIn: false });
    render(h.wrap(<PhoneScreen />));
    fireEvent.change(byTestId("phone-input"), { target: { value: h.api.phone.slice(4) } });
    fireEvent.click(byTestId("terms-agree"));
    fireEvent.click(byTestId("send-code"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/code"));
    const other = h.api.phone.slice(4, -1) + ((Number(h.api.phone.slice(-1)) + 1) % 10);
    fireEvent.change(byTestId("phone-input"), { target: { value: other } });
    expect(byTestId("send-code").getAttribute("aria-disabled")).toBe("true");
  });
});

describe("one person who changes their answer", () => {
  it("a slow yes never lands after the no that followed it", async () => {
    const h = await harness();
    render(h.wrap(<Steps />));
    fireEvent.click(await screen.findByText("Halal"));
    fireEvent.click(await screen.findByTestId("consent-tick"));
    const open = h.api.hold("POST /me/consents", "before");
    fireEvent.click(byTestId("consent-save"));
    await quiet();
    fireEvent.click(screen.getAllByLabelText("Back").at(-1)!);
    expect(screen.getByText("Checking your food needs…")).toBeTruthy();
    expect(screen.queryByText("Halal")).toBeNull();
    fireEvent.click(byTestId("ask"));
    fireEvent.click(await screen.findByTestId("consent-skip"));
    await quiet();
    open();
    expect(await screen.findByText(/^Food needs not saved/)).toBeTruthy();
    await quiet();
    expect(h.api.callsTo("/me/consents").map((c) => (c.body as { granted: boolean }).granted)).toEqual([true, false]);
    expect(h.api.savedSensitive()).toBeNull();
  });

  it("what a no cleared does not come back with a later yes", async () => {
    const h = await harness();
    await yes(h);
    await h.deps.api.call("putMySensitive", { body: { allergies: ["dairy"] } });
    const open = h.api.hold("GET /me/sensitive");
    render(h.wrap(<Steps />));
    await asked(h, "GET /me/sensitive");
    expect(screen.queryByText("Halal")).toBeNull();
    fireEvent.click(byTestId("ask"));
    fireEvent.click(await screen.findByTestId("consent-skip"));
    await quiet();
    open();
    await screen.findByText(/^Food needs not saved/);
    await quiet();
    await hookedUp();
    fireEvent.click(screen.getByText("Halal"));
    fireEvent.click(await screen.findByTestId("consent-tick"));
    fireEvent.click(byTestId("consent-save"));
    await screen.findByText(/^Saved, with your yes/);
    fireEvent.click(screen.getByText("Vegetarian"));
    await quiet();
    await screen.findByText(/^Saved, with your yes/);
    expect(h.api.savedSensitive()).toMatchObject({ faithRules: ["halal"], diet: ["vegetarian"], allergies: [] });
  });

  it("a need taken off while Done waits is not saved", async () => {
    const h = await harness();
    await yes(h);
    await h.deps.api.call("putMySensitive", { body: { faithRules: ["halal"] } });
    render(h.wrap(<NeedsScreen />));
    await screen.findByText(/^Saved, with your yes/);
    const open = h.api.hold("PUT /me/sensitive");
    fireEvent.click(screen.getByText("Nut allergy"));
    await quiet();
    fireEvent.click(byTestId("done"));
    fireEvent.click(screen.getByText("Nut allergy"));
    open();
    await quiet();
    expect(h.api.savedSensitive()).toMatchObject({ faithRules: ["halal"], allergies: [] });
  });
});
