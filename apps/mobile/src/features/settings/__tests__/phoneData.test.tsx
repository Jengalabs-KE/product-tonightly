/**
 * What the settings pages take from the account, and what they never carry over: the tastes the account holds
 * (Interests), and the delete page when the session ends or somebody else signs in.
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { accountKeys } from "@/src/shell/prefs";
import { AREAS } from "../../onboarding/model";
import { ME } from "../../me/__tests__/b17Fake";
import { b17Harness } from "../../me/__tests__/harness";
import { SettingsPageView } from "../index";
import { hookedUp } from "@/src/shell/__tests__/listening";

vi.setConfig({ testTimeout: 20_000 });

type H = Awaited<ReturnType<typeof b17Harness>>;
const press = (el: HTMLElement) => fireEvent.click(el);
const chosen = (label: string) => {
  const el = screen.getByText(label).closest("[aria-pressed],[aria-checked],[aria-selected]")!;
  return ["aria-pressed", "aria-checked", "aria-selected"].some((a) => el.getAttribute(a) === "true");
};
const sent = (h: H) => h.api.callsTo("/me/taste").map((c) => c.body);
const user = (h: H) => (h.deps.session.getState() as { user: { id: string; deleteAt?: string | null } }).user;

async function nextPerson(h: H) {
  await act(async () => { await h.deps.session.signOut(); });
  h.api.nextPerson();
  h.world.deletion = { scheduled: false, deleteAt: null, keepTakes: false, dueBy: null };
  await act(async () => {
    await h.deps.session.startPhone(h.api.phone);
    await h.deps.session.verifyPhone(h.api.phone, "123456");
  });
}

async function askToDelete() {
  press(await screen.findByTestId("delete-start"));
  fireEvent.change(await screen.findByTestId("delete-word"), { target: { value: "DELETE" } });
  press(screen.getByTestId("delete-confirm"));
}

beforeEach(() => {
  vi.clearAllMocks();
  // The fake's deletion date is 15 Dec 2026.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-09T09:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Interests on a new sign-in", () => {
  it("shows the tastes the account holds, and a save of something else leaves them alone", async () => {
    const h = await b17Harness();
    h.api.keepTastes(["rooftops", "brunch"]);
    render(h.wrap(<SettingsPageView page="interests" />));
    await screen.findByText("Rooftops");
    expect(chosen("Rooftops")).toBe(true);
    expect(chosen("Brunch")).toBe(true);
    expect(chosen("Gardens")).toBe(false);
    press(screen.getByText("Family"));
    press(screen.getByTestId("interests-save"));
    await screen.findByText("Saved.");
    expect(sent(h)).toEqual([]);
    expect(h.api.savedTastes()).toEqual(["rooftops", "brunch"]);
  });

  it("a changed taste is sent with the ones the account already holds, also one this page does not offer", async () => {
    const h = await b17Harness();
    h.api.keepTastes(["karaoke", "rooftops"]);
    render(h.wrap(<SettingsPageView page="interests" />));
    press(await screen.findByText("Gardens"));
    press(screen.getByTestId("interests-save"));
    await screen.findByText("Saved.");
    expect(sent(h)).toEqual([{ tiles: ["karaoke", "rooftops", "gardens"] }]);
    // Saved once: a second Save has nothing new to send.
    press(screen.getByTestId("interests-save"));
    await waitFor(() => expect(screen.getByText("Saved.")).toBeTruthy());
    expect(sent(h)).toHaveLength(1);
  });

  it("all of them taken off on purpose is saved", async () => {
    const h = await b17Harness();
    h.api.keepTastes(["rooftops"]);
    render(h.wrap(<SettingsPageView page="interests" />));
    press(await screen.findByText("Rooftops"));
    press(screen.getByTestId("interests-save"));
    await screen.findByText("Saved.");
    expect(sent(h)).toEqual([{ tiles: [] }]);
  });

  it("when the account cannot be read, nothing can be saved over it", async () => {
    const h = await b17Harness();
    h.api.keepTastes(["rooftops"]);
    h.api.lose("GET /me/taste");
    render(h.wrap(<SettingsPageView page="interests" />));
    await screen.findByText(/We can't reach Plansy/);
    expect(screen.queryByTestId("interests-save")).toBeNull();
    press(screen.getByText("Try again"));
    await screen.findByText("Rooftops");
    expect(chosen("Rooftops")).toBe(true);
  });

  it("an account that holds none (cleared by a no) shows this phone's picks, and Save sends them", async () => {
    const h = await b17Harness();
    await h.kv.set(accountKeys.localAnswers(ME), JSON.stringify({ areas: [], tastes: ["gardens"], budget: null }));
    render(h.wrap(<SettingsPageView page="interests" />));
    await screen.findByText("Gardens");
    expect(chosen("Gardens")).toBe(true);
    press(screen.getByTestId("interests-save"));
    await screen.findByText("Saved.");
    expect(sent(h)).toEqual([{ tiles: ["gardens"] }]);
  });
});

describe("the delete page when the session ends", () => {
  it("a refused Keep my account says the account is still set to be deleted, with the way back", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsPageView page="delete" />));
    await askToDelete();
    await screen.findByTestId("deletion-keep");
    h.api.endAll();
    h.world.deletionRefused = true;
    press(screen.getByTestId("deletion-keep"));
    await waitFor(() => expect(h.deps.session.getState().status).toBe("signedOut"));
    expect(await screen.findByText(/You were signed out\. Your account is still set to be deleted on .*15 Dec.*Sign in to keep it\./)).toBeTruthy();
    expect(screen.getByTestId("sign-in")).toBeTruthy();
  });

  it("says so too when the deletion was only known from the server", async () => {
    const h = await b17Harness();
    h.world.deletion = { scheduled: true, deleteAt: "2026-12-15T09:00:00.000Z", keepTakes: false, dueBy: "2026-12-16" };
    render(h.wrap(<SettingsPageView page="delete" />));
    await screen.findByTestId("deletion-keep");
    h.api.endAll();
    h.world.deletionRefused = true;
    press(screen.getByTestId("deletion-keep"));
    expect(await screen.findByText(/still set to be deleted/)).toBeTruthy();
  });

  it("someone who chose to sign out is not told they were signed out", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsPageView page="delete" />));
    await askToDelete();
    press(await screen.findByTestId("deletion-leave"));
    await waitFor(() => expect(h.deps.session.getState().status).toBe("signedOut"));
    expect(screen.queryByText(/still set to be deleted/)).toBeNull();
  });
});

describe("keeping Takes", () => {
  it("says that the photos in them stay, before the choice and after it", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsPageView page="delete" />));
    press(await screen.findByLabelText("Keep my Takes public"));
    expect(screen.getByText(/Photos you put in them stay too/)).toBeTruthy();
    await askToDelete();
    await screen.findByTestId("account-deletion-pending");
    expect(screen.getByText(/Photos you put in them stay too/)).toBeTruthy();
  });
});

describe("the delete page, two people in turn", () => {
  it("starts afresh for the next person", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsPageView page="delete" />));
    press(await screen.findByLabelText("Keep my Takes public"));
    await nextPerson(h);
    await askToDelete();
    await screen.findByTestId("account-deletion-pending");
    expect(h.world.deleted).toEqual({ confirm: "DELETE", keepTakes: false });
  });

  it("starts afresh after Keep my account", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsPageView page="delete" />));
    press(await screen.findByLabelText("Keep my Takes public"));
    await askToDelete();
    press(await screen.findByTestId("deletion-keep"));
    await askToDelete();
    await screen.findByTestId("account-deletion-pending");
    expect(h.world.deleted).toEqual({ confirm: "DELETE", keepTakes: false });
  });

  it("a late answer about one account is never put on the next", async () => {
    const h = await b17Harness();
    let open!: () => void;
    h.world.deletionGate = new Promise<void>((r) => (open = r));
    render(h.wrap(<SettingsPageView page="delete" />));
    await askToDelete();
    await waitFor(() => expect(h.world.deleted).not.toBeNull());
    await nextPerson(h);
    await act(async () => {
      open();
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(user(h).id).not.toBe(ME);
    expect(user(h).deleteAt ?? null).toBeNull();
    expect(screen.queryByTestId("account-deletion-pending")).toBeNull();
  });
});

describe("pwfix35: profile, interests, data, delete", () => {
  it.each([["account", "first-name"], ["interests", null]] as const)("Back asks first when something changed on %s, and not otherwise", async (page, field) => {
    const h = await b17Harness();
    render(h.wrap(<SettingsPageView page={page} />));
    await screen.findByTestId(`settings-${page}-page`);
    press(screen.getByRole("button", { name: "Back" }));
    expect(router.back).toHaveBeenCalledTimes(1);
    if (field) fireEvent.change(screen.getByTestId(field), { target: { value: "Made-up Amina" } });
    else press(screen.getByText("Gardens"));
    press(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByText("Leave without saving?")).toBeTruthy();
    expect(router.back).toHaveBeenCalledTimes(1);
    press(screen.getByTestId("leave-unsaved"));
    expect(router.back).toHaveBeenCalledTimes(2);
  });

  it("after a save there is nothing to ask about", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsPageView page="interests" />));
    press(await screen.findByText("Gardens"));
    press(screen.getByTestId("interests-save"));
    await screen.findByText("Saved.");
    await hookedUp();
    press(screen.getByRole("button", { name: "Back" }));
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("a sixth area says why nothing happened", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsPageView page="interests" />));
    await screen.findByTestId("settings-interests-page");
    const line = "You can pick up to 5. Take one off first.";
    for (const a of AREAS.slice(0, 5)) press(screen.getByText(a.name));
    expect(screen.queryByText(line)).toBeNull();
    press(screen.getByText(AREAS[5]!.name));
    expect(screen.getByText(line)).toBeTruthy();
    press(screen.getByText(AREAS[0]!.name));
    expect(screen.queryByText(line)).toBeNull();
  });

  it("when the account kept no tastes, it does not say plain Saved", async () => {
    const h = await b17Harness();
    await h.deps.api.call("recordConsent", { body: { type: "personalisation", granted: false, wordingVersion: "c-per-1", surface: "ios.settings" } });
    render(h.wrap(<SettingsPageView page="interests" />));
    press(await screen.findByText("Gardens"));
    press(screen.getByTestId("interests-save"));
    expect(await screen.findByText(/your taste picks weren't, because popular picks is on/)).toBeTruthy();
    expect(screen.queryByText("Saved.")).toBeNull();
    expect(screen.queryByText(/Your picks shape your suggestions/)).toBeNull();
  });

  it("Language has no button named Selected", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsPageView page="language" />));
    expect(await screen.findByText("Selected")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Selected" })).toBeNull();
  });

  it("the download page says how often", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsPageView page="data" />));
    expect(await screen.findByText("Up to 3 times an hour and 10 a day. It can take a moment.")).toBeTruthy();
  });

  it("after Keep my account the page says so", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsPageView page="delete" />));
    await askToDelete();
    press(await screen.findByTestId("deletion-keep"));
    expect(await screen.findByText("Your account is kept. Nothing will be deleted.")).toBeTruthy();
  });
});
