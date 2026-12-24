/**
 * A save with more than one step stays with the account that tapped it: once somebody else is signed in, no further
 * step is sent. And Notifications says On only when this phone was put on the account's list. Made-up people only.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { b17Harness } from "../../me/__tests__/harness";
import { NotifyAsk } from "../../plan/ui/NotifyAsk";
import { SettingsPageView } from "../index";
import { NotificationsPage } from "../Notifications";
import { PermissionsPage } from "../Privacy";

vi.setConfig({ testTimeout: 20_000 });

type H = Awaited<ReturnType<typeof b17Harness>>;
const press = (el: HTMLElement) => fireEvent.click(el);
const tid = (id: string) => screen.getByTestId(id);
const TOKEN = "ExponentPushToken[made-up-0003]";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** A gate that the test opens when it likes. */
function gate() {
  let open!: () => void;
  const shut = new Promise<void>((r) => (open = r));
  return { shut, open };
}

/** The next `name` is carried out at once, and its answer waits for `open`. Every call's name is kept. */
function slow(h: H, name: string) {
  const g = gate();
  const names: string[] = [];
  const real = h.deps.api.call.bind(h.deps.api) as (n: string, r?: unknown) => Promise<unknown>;
  let held = false;
  h.deps.api.call = (async (n: string, r?: unknown) => {
    names.push(n);
    const res = await real(n, r);
    if (n === name && !held) {
      held = true;
      await g.shut;
    }
    return res;
  }) as typeof h.deps.api.call;
  return { open: g.open, names };
}

async function nextPerson(h: H) {
  await act(async () => { await h.deps.session.signOut(); });
  h.api.nextPerson();
  await act(async () => {
    await h.deps.session.startPhone(h.api.phone);
    await h.deps.session.verifyPhone(h.api.phone, "123456");
  });
}

/** Lets the held answer in and everything after it run. */
const release = (open: () => void) => act(async () => {
  open();
  await new Promise((r) => setTimeout(r, 50));
});

const consent = (h: H, type: string, granted: boolean) =>
  h.deps.api.call("recordConsent", { body: { type: type as never, granted, wordingVersion: "v-test", surface: "ios.onboarding" } });

/** A phone whose own pop-up waits until the test answers it. */
function slowPhone(allowed = false) {
  const g = gate();
  const state = { allowed };
  return {
    open: g.open,
    allowed: vi.fn(async () => state.allowed),
    request: vi.fn(async () => {
      await g.shut;
      state.allowed = true;
      return TOKEN;
    }),
  };
}

const phoneThat = (token: string | null) => ({ allowed: vi.fn(async () => true), request: vi.fn(async () => token) });

describe("a save with more than one step stays with the account that tapped it", () => {
  it("food needs: the details are not sent after somebody else signs in", async () => {
    const h = await b17Harness();
    const s = slow(h, "recordConsent");
    render(h.wrap(<SettingsPageView page="food" />));
    press(await screen.findByTestId("food-edit"));
    press(screen.getByText("Halal"));
    press(tid("food-consent"));
    press(tid("food-save"));
    await waitFor(() => expect(s.names).toContain("recordConsent"));
    await nextPerson(h);
    await release(s.open);
    expect(s.names).not.toContain("putMySensitive");
    expect(h.api.savedSensitive()).toBeNull();
  });

  it("interests: the tastes are not sent after somebody else signs in", async () => {
    const h = await b17Harness();
    const s = slow(h, "updateMyProfile");
    render(h.wrap(<SettingsPageView page="interests" />));
    press(await screen.findByText("Gardens"));
    press(screen.getByText("Family"));
    press(tid("interests-save"));
    await waitFor(() => expect(s.names).toContain("updateMyProfile"));
    await nextPerson(h);
    await release(s.open);
    expect(s.names).not.toContain("putMyTaste");
    expect(h.api.savedTastes()).toBeNull();
  });

  it("name and profile: the text is not sent after somebody else signs in", async () => {
    const h = await b17Harness();
    const s = slow(h, "updateMe");
    render(h.wrap(<SettingsPageView page="account" />));
    fireEvent.change(await screen.findByTestId("first-name"), { target: { value: "Made Up" } });
    fireEvent.change(tid("bio"), { target: { value: "A made-up line" } });
    press(tid("account-save"));
    await waitFor(() => expect(s.names).toContain("updateMe"));
    await nextPerson(h);
    await release(s.open);
    expect(s.names).not.toContain("updateMyProfile");
  });

  it("Notifications: the phone is not listed for whoever signs in while its pop-up is up", async () => {
    const h = await b17Harness();
    await consent(h, "notifications", true);
    const p = slowPhone();
    render(h.wrap(<NotificationsPage push={p} />));
    press(await screen.findByTestId("notify-turn-on"));
    await waitFor(() => expect(p.request).toHaveBeenCalled());
    await nextPerson(h);
    h.api.calls.length = 0;
    await release(p.open);
    expect(h.api.callsTo("/me/devices")).toEqual([]);
  });

  it("Notifications: the main switch is not turned on for whoever signs in meanwhile", async () => {
    const h = await b17Harness();
    await consent(h, "notifications", true);
    await h.deps.api.call("updateNotificationSetting", { params: { type: "all" }, body: { push: false } });
    const p = slowPhone();
    render(h.wrap(<NotificationsPage push={p} />));
    press(await screen.findByTestId("notify-turn-on"));
    await waitFor(() => expect(p.request).toHaveBeenCalled());
    const s = slow(h, "registerDevice");
    await release(p.open);
    await waitFor(() => expect(s.names).toContain("registerDevice"));
    await nextPerson(h);
    await release(s.open);
    expect(s.names).not.toContain("updateNotificationSetting");
  });

  it("Permissions: the phone is not asked or listed after somebody else signs in", async () => {
    const h = await b17Harness();
    await consent(h, "notifications", false);
    const p = slowPhone();
    render(h.wrap(<PermissionsPage push={p} />));
    press(await screen.findByTestId("perm-notifications-on"));
    const s = slow(h, "recordConsent");
    press(await screen.findByTestId("ask-notifications-yes"));
    await waitFor(() => expect(s.names).toContain("recordConsent"));
    await nextPerson(h);
    await release(s.open);
    await release(p.open);
    expect(p.request).not.toHaveBeenCalled();
    expect(h.api.callsTo("/me/devices")).toEqual([]);
  });

  it("the plan's own question: the phone is not listed for whoever signs in while its pop-up is up", async () => {
    const h = await b17Harness();
    const p = slowPhone();
    render(h.wrap(<NotifyAsk push={p} surface="plan" />));
    press(await screen.findByTestId("consent-notifications-yes"));
    await waitFor(() => expect(p.request).toHaveBeenCalled());
    await nextPerson(h);
    h.api.calls.length = 0;
    await release(p.open);
    expect(h.api.callsTo("/me/devices")).toEqual([]);
  });
});

describe("Notifications says On only when this phone was listed", () => {
  const off = async () => {
    expect((await screen.findByTestId("notify-off")).textContent).toContain("Off");
    expect(screen.queryByText("Invites to a plan")).toBeNull();
    expect(screen.queryByRole("switch", { name: /^Notifications/ })).toBeNull();
    expect(tid("notify-turn-on").textContent).toContain("Try again");
  };

  it("the phone gives no address: Off, with the reason and Try again", async () => {
    const h = await b17Harness();
    await consent(h, "notifications", true);
    const p = phoneThat(null);
    render(h.wrap(<NotificationsPage push={p} />));
    await off();
    expect(tid("notify-off").textContent).toContain("couldn't be set up");
    press(tid("notify-turn-on"));
    await waitFor(() => expect(p.request.mock.calls.length).toBeGreaterThan(1));
    await off();
  });

  it("the server does not take it: Off; Try again lists it and shows On", async () => {
    const h = await b17Harness();
    await consent(h, "notifications", true);
    const real = h.deps.api.call.bind(h.deps.api) as (n: string, r?: unknown) => Promise<unknown>;
    let refuse = true;
    h.deps.api.call = (async (n: string, r?: unknown) => {
      if (n === "registerDevice" && refuse) throw new Error("made-up refusal");
      return real(n, r);
    }) as typeof h.deps.api.call;
    render(h.wrap(<NotificationsPage push={phoneThat(TOKEN)} />));
    await off();
    expect(tid("notify-off").textContent).toContain("list");
    refuse = false;
    press(tid("notify-turn-on"));
    expect(await screen.findByText("Invites to a plan")).toBeTruthy();
  });

  it("listed: On, with the switches", async () => {
    const h = await b17Harness();
    await consent(h, "notifications", true);
    render(h.wrap(<NotificationsPage push={phoneThat(TOKEN)} />));
    expect(await screen.findByText("Invites to a plan")).toBeTruthy();
    expect(screen.queryByTestId("notify-off")).toBeNull();
  });
});
