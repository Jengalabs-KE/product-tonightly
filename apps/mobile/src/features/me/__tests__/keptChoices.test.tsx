/**
 * The choices that protect a person (who sees what, "I'm under 18", an unfollow, a consent turned off) are kept outside
 * the pages: "Saving…" from the first moment, never said as done before the server has them, and a refusal is told on
 * whatever page is open. Made-up people only.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FindFriendsScreen } from "../../seen/FindFriends";
import { AccountPage } from "../../settings/Account";
import { ConsentsPage } from "../../settings/ConsentsPage";
import { NotificationsPage } from "../../settings/Notifications";
import { FoodPage, PermissionsPage, PrivacyPage } from "../../settings/Privacy";
import { CHOICE_TIMEOUT_MS } from "../data/choices";
import { CrewsList, PeopleList, UserProfile } from "../People";
import { FRIEND } from "./b17Fake";
import { b17Harness } from "./harness";

vi.setConfig({ testTimeout: 20_000 });
type H = Awaited<ReturnType<typeof b17Harness>>;
const press = (el: HTMLElement) => fireEvent.click(el);
const tid = (id: string) => screen.getByTestId(id);
/** Lets answers land and the page settle. */
const calm = (ms = 40) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const open = (h: H, ui: ReactNode) => render(h.wrap(ui));
/** Leaves the page that is open and opens another. */
const goTo = (h: H, ui: ReactNode) => {
  cleanup();
  return open(h, ui);
};
/** A dead call is given up after a moment, not after the app's whole limit. */
const shortWait = () => {
  const real = globalThis.setTimeout;
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((f: () => void, ms?: number, ...a: unknown[]) => real(f, ms === CHOICE_TIMEOUT_MS ? 60 : ms, ...(a as []))) as typeof setTimeout);
};
const yes = (h: H, type: string) => h.deps.api.call("recordConsent", { body: { type: type as never, granted: true, wordingVersion: "v-test", surface: "ios.onboarding" } });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const LINE = "choices-lost";
const PATCH = "PATCH /me/profile";
const takesChip = (name: string) => within(screen.getByRole("radiogroup", { name: "My Takes" })).getByRole("button", { name });
const chosen = (el: HTMLElement) => el.getAttribute("aria-pressed") ?? el.getAttribute("aria-selected") ?? el.getAttribute("aria-checked");
const findMe = () => screen.getByRole("switch", { name: /Show me in search/ });

describe("Who sees what", () => {
  it("says Saving… beside the choice at once, and Hidden only when the server has it", async () => {
    const h = await b17Harness();
    open(h, <PrivacyPage />);
    await screen.findByText("People can find you by name.");
    const search = h.hold(PATCH);
    press(findMe());
    expect(findMe().getAttribute("aria-checked")).toBe("false");
    expect(findMe().textContent).toContain("Saving…");
    expect(screen.queryByText(/Hidden/)).toBeNull();
    search.answer();
    expect(await screen.findByText(/^Hidden/)).toBeTruthy();
    expect(screen.queryByText("Saving…")).toBeNull();
    const takes = h.hold(PATCH);
    press(takesChip("Only me"));
    expect(tid("saving-takes").textContent).toBe("Saving…");
    expect(screen.queryByTestId("saving-plans")).toBeNull();
    takes.answer();
    await waitFor(() => expect(screen.queryByTestId("saving-takes")).toBeNull());
    expect(chosen(takesChip("Only me"))).toBe("true");
    expect(screen.queryByTestId(LINE)).toBeNull();
  });

  it.each([
    ["refused", (s: ReturnType<H["hold"]>) => s.refuse(400), /^That wasn't saved: who sees your Takes\./],
    ["with no network", (s: ReturnType<H["hold"]>) => s.lose(), /^We couldn't confirm that was saved: who sees your Takes\. We can't reach Plansy/],
  ])("%s after the page was left: any page says so until it is read, and the choice is the server's", async (_how, end, line) => {
    const h = await b17Harness();
    open(h, <PrivacyPage />);
    await screen.findByText("My Takes");
    const send = h.hold(PATCH);
    press(takesChip("Only me"));
    goTo(h, <CrewsList />);
    await screen.findByText("Friday crew");
    end(send);
    expect(await screen.findByText(line)).toBeTruthy();
    // Kept from page to page.
    goTo(h, <PrivacyPage />);
    await screen.findByText("My Takes");
    expect(screen.getByText(line)).toBeTruthy();
    expect(chosen(takesChip("Everyone"))).toBe("true");
    expect(chosen(takesChip("Only me"))).not.toBe("true");
    press(tid("choices-read"));
    expect(screen.queryByTestId(LINE)).toBeNull();
    goTo(h, <CrewsList />);
    expect(screen.queryByTestId(LINE)).toBeNull();
  });

  it("opened again on the way: draws what is on its way, and an older read never comes back over the saved one", async () => {
    const h = await b17Harness();
    open(h, <PrivacyPage />);
    await screen.findByText("My Takes");
    const send = h.hold(PATCH);
    press(takesChip("Only me"));
    // This read is answered from before the save: once while it is on its way, once after it.
    goTo(h, <PrivacyPage />);
    await screen.findByText("My Takes");
    expect(tid("saving-takes")).toBeTruthy();
    expect(chosen(takesChip("Only me"))).toBe("true");
    const drawn: Array<string | null> = [];
    const watch = new MutationObserver(() => drawn.push(chosen(takesChip("Only me"))));
    watch.observe(document.body, { subtree: true, childList: true, attributes: true });
    send.answer();
    await waitFor(() => expect(screen.queryByTestId("saving-takes")).toBeNull());
    await calm();
    watch.disconnect();
    expect(chosen(takesChip("Only me"))).toBe("true");
    expect(drawn.every((x) => x === "true")).toBe(true);
  });

  it("a read that set out before the save and lands after it does not undo it", async () => {
    const h = await b17Harness();
    open(h, <PrivacyPage />);
    await screen.findByText("My Takes");
    const send = h.hold(PATCH);
    press(takesChip("Only me"));
    cleanup();
    const read = h.hold("GET /me/profile");
    open(h, <PrivacyPage />);
    send.answer();
    await calm();
    read.answer();
    await screen.findByText("My Takes");
    expect(chosen(takesChip("Only me"))).toBe("true");
  });

  it("two choices at once: the refusal of one stays when the other is saved, and each is drawn as the server has it", async () => {
    const h = await b17Harness();
    open(h, <PrivacyPage />);
    await screen.findByText("My Takes");
    const first = h.hold(PATCH);
    const second = h.hold(PATCH);
    press(takesChip("Only me"));
    press(findMe());
    expect(screen.getAllByText("Saving…")).toHaveLength(2);
    first.refuse(400);
    expect(await screen.findByText(/^That wasn't saved: who sees your Takes/)).toBeTruthy();
    second.answer();
    expect(await screen.findByText(/^Hidden/)).toBeTruthy();
    expect(screen.getByText(/^That wasn't saved: who sees your Takes/)).toBeTruthy();
    expect(chosen(takesChip("Everyone"))).toBe("true");
  });

  it("the same choice twice is sent once; a changed mind is sent after it, and the newest one stands", async () => {
    const h = await b17Harness();
    open(h, <PrivacyPage />);
    await screen.findByText("My Takes");
    const send = h.hold(PATCH);
    press(takesChip("Only me"));
    press(takesChip("Only me"));
    press(takesChip("Friends"));
    expect(chosen(takesChip("Friends"))).toBe("true");
    // The older one is refused: nothing to say, because a newer one is waiting.
    send.refuse();
    await waitFor(() => expect(screen.queryByTestId("saving-takes")).toBeNull());
    expect(chosen(takesChip("Friends"))).toBe("true");
    expect(screen.queryByTestId(LINE)).toBeNull();
    expect(h.world.callsTo("PATCH", "/me/profile").map((c) => c.body)).toEqual([{ privacy: { takes: "friends" } }]);
  });

  it("a call that never answers is given up: a plain line and a fresh read, and the next choice still goes", async () => {
    const h = await b17Harness();
    open(h, <PrivacyPage />);
    await screen.findByText("My Takes");
    shortWait();
    const dead = h.hold(PATCH);
    const reads = h.world.callsTo("GET", "/me/profile").length;
    press(takesChip("Only me"));
    expect(await screen.findByText(/^We couldn't confirm that was saved: who sees your Takes/)).toBeTruthy();
    await waitFor(() => expect(h.world.callsTo("GET", "/me/profile").length).toBe(reads + 1));
    await waitFor(() => expect(chosen(takesChip("Everyone"))).toBe("true"));
    expect(screen.queryByText("Saving…")).toBeNull();
    press(findMe());
    expect(await screen.findByText(/^Hidden/)).toBeTruthy();
    // Its answer comes after all: the page reads again, and there is nothing left to doubt.
    h.world.profilePrivacy.takes = "only_me";
    await act(async () => dead.answer());
    await waitFor(() => expect(chosen(takesChip("Only me"))).toBe("true"));
    expect(screen.queryByTestId(LINE)).toBeNull();
  });

  it("an answer that comes late over a newer choice says that nobody can be sure", async () => {
    const h = await b17Harness();
    open(h, <PrivacyPage />);
    await screen.findByText("My Takes");
    shortWait();
    const dead = h.hold(PATCH);
    press(takesChip("Friends"));
    await screen.findByTestId(LINE);
    press(takesChip("Only me"));
    expect(screen.queryByTestId(LINE)).toBeNull();
    await waitFor(() => expect(screen.queryByTestId("saving-takes")).toBeNull());
    h.world.profilePrivacy.takes = "friends";
    await act(async () => dead.answer());
    expect(await screen.findByText(/^We couldn't confirm that was saved: who sees your Takes/)).toBeTruthy();
    await waitFor(() => expect(chosen(takesChip("Friends"))).toBe("true"));
  });

  it("what waits its turn is not sent once the person has left", async () => {
    const h = await b17Harness();
    open(h, <PrivacyPage />);
    await screen.findByText("My Takes");
    const send = h.hold(PATCH);
    press(takesChip("Only me"));
    press(findMe());
    await act(async () => { await h.deps.session.signOut(); });
    send.refuse();
    await calm();
    goTo(h, <PrivacyPage />);
    expect(h.world.callsTo("PATCH", "/me/profile")).toEqual([]);
    expect(screen.queryByTestId(LINE)).toBeNull();
    expect(screen.queryByText("Saving…")).toBeNull();
  });
});

describe("I'm under 18", () => {
  const sw = () => screen.getByRole("switch", { name: "I'm under 18" });
  it("says Saving… at once and stops when it is saved", async () => {
    const h = await b17Harness();
    open(h, <AccountPage />);
    await screen.findByText("First name");
    const send = h.hold("PATCH /me");
    press(sw());
    expect(sw().getAttribute("aria-checked")).toBe("true");
    expect(sw().textContent).toContain("Saving…");
    // Opened again on the way.
    goTo(h, <AccountPage />);
    await screen.findByText("First name");
    expect(sw().getAttribute("aria-checked")).toBe("true");
    expect(sw().textContent).toContain("Saving…");
    send.answer();
    await waitFor(() => expect(sw().textContent).not.toContain("Saving…"));
    expect(sw().getAttribute("aria-checked")).toBe("true");
  });

  it.each([
    ["refused", (s: ReturnType<H["hold"]>) => s.refuse(400), /^That wasn't saved: "I'm under 18"/],
    ["with a server error", (s: ReturnType<H["hold"]>) => s.refuse(500), /^We couldn't confirm that was saved: "I'm under 18"/],
    ["with no network", (s: ReturnType<H["hold"]>) => s.lose(), /^We couldn't confirm that was saved: "I'm under 18"/],
  ])("%s after the page was left: the next page says so, and the switch is the server's", async (_how, end, line) => {
    const h = await b17Harness();
    open(h, <AccountPage />);
    await screen.findByText("First name");
    const send = h.hold("PATCH /me");
    press(sw());
    goTo(h, <CrewsList />);
    end(send);
    expect(await screen.findByText(line)).toBeTruthy();
    goTo(h, <AccountPage />);
    await screen.findByText("First name");
    expect(sw().getAttribute("aria-checked")).toBe("false");
    expect(screen.getByText(line)).toBeTruthy();
  });

  it("a lost answer to a saved choice: the fresh read shows it as saved", async () => {
    const h = await b17Harness();
    open(h, <AccountPage />);
    await screen.findByText("First name");
    h.api.lose("PATCH /me");
    press(sw());
    expect(await screen.findByText(/^We couldn't confirm that was saved: "I'm under 18"/)).toBeTruthy();
    await waitFor(() => expect(sw().getAttribute("aria-checked")).toBe("true"));
  });

  it("a name saved at the same time does not bring the old answer back", async () => {
    const h = await b17Harness();
    open(h, <AccountPage />);
    fireEvent.change(await screen.findByTestId("first-name"), { target: { value: "Made Up" } });
    const user = (h.deps.session.getState() as unknown as { user: object }).user;
    const name = h.hold("PATCH /me");
    press(tid("account-save"));
    press(sw());
    await waitFor(() => expect(sw().textContent).not.toContain("Saving…"));
    name.answer({ ...user, firstName: "Made Up", saidUnder18: false });
    expect(await screen.findByText("Saved.")).toBeTruthy();
    expect(sw().getAttribute("aria-checked")).toBe("true");
  });
});

describe("Unfollow", () => {
  const button = () => tid("follow").textContent;
  const UNFOLLOW = `DELETE /users/${FRIEND}/follow`;
  it("says Saving… beside the button at once, also on the page opened again, until the server has it", async () => {
    const h = await b17Harness();
    open(h, <UserProfile userId={FRIEND} />);
    await waitFor(() => expect(button()).toBe("Following"));
    const send = h.hold(UNFOLLOW);
    press(tid("follow"));
    expect(button()).toBe("Follow back");
    expect(tid("follow-saving").textContent).toBe("Saving…");
    goTo(h, <PeopleList list="followers" />);
    await screen.findByTestId(`person-${FRIEND}`);
    expect(screen.getByText("Saving…")).toBeTruthy();
    expect(screen.queryByText("Follow back")).toBeNull();
    goTo(h, <UserProfile userId={FRIEND} />);
    await screen.findByTestId("follow");
    expect(button()).toBe("Follow back");
    expect(tid("follow-saving")).toBeTruthy();
    send.answer({ ok: true });
    await waitFor(() => expect(screen.queryByTestId("follow-saving")).toBeNull());
    expect(button()).toBe("Follow back");
    expect(screen.queryByTestId(LINE)).toBeNull();
  });

  it.each([
    ["refused", (s: ReturnType<H["hold"]>) => s.refuse(400), /^That wasn't saved: unfollowing Wanjiru/],
    ["with a server error", (s: ReturnType<H["hold"]>) => s.refuse(500), /^We couldn't confirm that was saved: unfollowing Wanjiru/],
    ["with no network", (s: ReturnType<H["hold"]>) => s.lose(), /^We couldn't confirm that was saved: unfollowing Wanjiru/],
  ])("%s after the page was left: the next page says so, and the profile says Following", async (_how, end, line) => {
    const h = await b17Harness();
    open(h, <UserProfile userId={FRIEND} />);
    await waitFor(() => expect(button()).toBe("Following"));
    const send = h.hold(UNFOLLOW);
    press(tid("follow"));
    goTo(h, <CrewsList />);
    end(send);
    expect(await screen.findByText(line)).toBeTruthy();
    goTo(h, <UserProfile userId={FRIEND} />);
    await waitFor(() => expect(button()).toBe("Following"));
    expect(screen.getByText(line)).toBeTruthy();
  });

  it("waits for a follow of the same person made on another page, so it lands last", async () => {
    const h = await b17Harness();
    const listed = h.hold("GET /me/planned-with");
    open(h, <FindFriendsScreen />);
    listed.answer({ people: [{ userId: FRIEND, handle: "wanjiru.ke", firstName: "Wanjiru", photoPath: null, sharedCrews: 1, sharedPlans: 0, following: false }] });
    const follow = h.hold(`POST /users/${FRIEND}/follow`);
    press(await screen.findByTestId(`follow-${FRIEND}`));
    goTo(h, <UserProfile userId={FRIEND} />);
    await waitFor(() => expect(button()).toBe("Following"));
    press(tid("follow"));
    await calm();
    const sent = () => h.api.calls.filter((c) => c.path === `/users/${FRIEND}/follow`).map((c) => c.method);
    expect(sent()).toEqual([]);
    const unfollow = h.hold(UNFOLLOW);
    follow.answer({ ok: true });
    await calm();
    unfollow.answer({ ok: true });
    await waitFor(() => expect(screen.queryByTestId("follow-saving")).toBeNull());
    expect(button()).toBe("Follow back");
  });
});

describe("A consent or a permission turned off", () => {
  const CONSENT = "POST /me/consents";
  const row = (name: RegExp) => screen.getByRole("switch", { name });
  const turnOff = async (name: RegExp) => {
    press(row(name));
    press(await screen.findByTestId("turn-off-confirm"));
  };

  it("Permissions says Saving…, not Off, until the server has it", async () => {
    const h = await b17Harness();
    await yes(h, "location");
    open(h, <PermissionsPage />);
    const send = h.hold(CONSENT);
    press(await screen.findByTestId("perm-location-off"));
    expect(tid("perm-location").textContent).toContain("Saving…");
    expect(tid("perm-location").textContent).not.toContain("Off");
    send.answer();
    expect(await screen.findByTestId("perm-location-on")).toBeTruthy();
  });

  it.each([
    ["Permissions", () => <PermissionsPage />, async () => press(await screen.findByTestId("perm-location-off"))],
    ["Privacy and consents", () => <ConsentsPage />, async () => {
      await waitFor(() => expect(row(/^Location/).getAttribute("aria-checked")).toBe("true"));
      await turnOff(/^Location/);
    }],
  ])("%s: refused after the page was left, the next page says so and both pages draw it on", async (_page, page, off) => {
    const h = await b17Harness();
    await yes(h, "location");
    open(h, page());
    const send = h.hold(CONSENT);
    await off();
    // On its way, on the other page too.
    goTo(h, <ConsentsPage />);
    await waitFor(() => expect(row(/^Location/).textContent).toContain("Saving…"));
    expect(row(/^Location/).getAttribute("aria-checked")).toBe("false");
    goTo(h, <CrewsList />);
    send.refuse();
    expect(await screen.findByText(/^We couldn't confirm that was saved: turning off Location/)).toBeTruthy();
    goTo(h, <ConsentsPage />);
    await waitFor(() => expect(row(/^Location/).getAttribute("aria-checked")).toBe("true"));
    goTo(h, <PermissionsPage />);
    expect(await screen.findByTestId("perm-location-off")).toBeTruthy();
    expect(screen.getByText(/^We couldn't confirm that was saved: turning off Location/)).toBeTruthy();
  });

  it("two in a row: the second one's success leaves the first one's reason", async () => {
    const h = await b17Harness();
    await yes(h, "location");
    await yes(h, "contacts");
    open(h, <ConsentsPage />);
    await waitFor(() => expect(row(/^Location/).getAttribute("aria-checked")).toBe("true"));
    const first = h.hold(CONSENT);
    await turnOff(/^Location/);
    await turnOff(/^Contacts/);
    first.refuse();
    expect(await screen.findByText("Contacts are off. Your matches are deleted.")).toBeTruthy();
    expect(screen.getByText(/^We couldn't confirm that was saved: turning off Location/)).toBeTruthy();
    expect(row(/^Location/).getAttribute("aria-checked")).toBe("true");
  });

  it("with no connection at all, Permissions still says that the turn-off could not be confirmed", async () => {
    const h = await b17Harness();
    await yes(h, "location");
    open(h, <PermissionsPage />);
    const send = h.hold(CONSENT);
    press(await screen.findByTestId("perm-location-off"));
    h.hold("GET /me/consents").lose();
    send.lose();
    expect(await screen.findByText(/^We couldn't confirm that was saved: turning off Location/)).toBeTruthy();
    expect(await screen.findByText("Try again")).toBeTruthy();
    expect(tid(LINE)).toBeTruthy();
  });

  it("Notifications does not say On, or list this phone, while the yes is being taken back", async () => {
    const h = await b17Harness();
    await yes(h, "notifications");
    open(h, <PermissionsPage />);
    const send = h.hold(CONSENT);
    press(await screen.findByTestId("perm-notifications-off"));
    goTo(h, <NotificationsPage push={{ allowed: async () => true, request: async () => "ExponentPushToken[made-up-0003]" }} />);
    expect((await screen.findByTestId("notify-off")).textContent).toContain("Off");
    expect(h.api.callsTo("/me/devices")).toEqual([]);
    send.answer();
    await calm();
    expect(tid("notify-off")).toBeTruthy();
  });

  it("food details deleted: a refusal after the page was left is told, and nothing is called deleted early", async () => {
    const h = await b17Harness();
    await yes(h, "sensitive_profile");
    await h.deps.api.call("putMySensitive", { body: { allergies: ["peanuts"] } as never });
    open(h, <FoodPage />);
    press(await screen.findByTestId("food-delete"));
    const send = h.hold(CONSENT);
    press(await screen.findByTestId("food-delete-confirm"));
    expect(screen.queryByText(/^Deleted/)).toBeNull();
    goTo(h, <FoodPage />);
    expect(await screen.findByText("Turning health facts off. Saving…")).toBeTruthy();
    goTo(h, <CrewsList />);
    send.refuse();
    expect(await screen.findByText(/^We couldn't confirm that was saved: turning off health facts/)).toBeTruthy();
  });
});
