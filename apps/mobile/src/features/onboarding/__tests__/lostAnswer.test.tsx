/** A save whose answer never arrived may have been kept: the page never treats it as one that did not happen. */
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { C_SEN } from "@/src/shell/consents";
import { memoryKv } from "@/src/shell/kv.web";
import { bootShell } from "@/src/shell/Shell";
import { fakeApi, fakeAreaId } from "@/src/shell/__tests__/fakeApi";
import { router } from "@/src/shell/__tests__/setup";
import { useOnboarding } from "../Onboarding";
import { keepPhonePlan, movePhonePlans, readPhonePlans } from "../phonePlans";
import { FoodConsentScreen } from "../screens/FoodConsent";
import { NeedsScreen } from "../screens/Needs";
import { TasteScreen } from "../screens/Taste";
import { harness } from "./harness";

type H = Awaited<ReturnType<typeof harness>>;
const SAVE = "PUT /me/sensitive";
const byTestId = (id: string) => screen.getByTestId(id);
const quiet = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });
const tap = async (el: HTMLElement) => { fireEvent.click(el); await quiet(); };
/** The nth change was answered, or its answer was lost: only then is the next one set up. */
const sent = async (h: H, path: string, n: number) => { await waitFor(() => expect(h.api.callsTo(path)).toHaveLength(n)); await quiet(); };
const answer = (h: H, granted: boolean) => h.deps.api.call("recordConsent", { body: { type: "sensitive_profile", granted, wordingVersion: C_SEN.version, surface: "ios.onboarding" } });
const wentOn = () => router.push.mock.calls.some(([to]) => String(to).startsWith("/moved"));
/** The consent page while a food need waits for its answer, over the needs page. */
function Steps() {
  const { draft } = useOnboarding();
  return <><NeedsScreen />{draft.pendingNeed !== null ? <FoodConsentScreen /> : null}</>;
}
/** The person leaves the page and comes back to it. */
function Again({ page: Page }: { page: typeof NeedsScreen }) {
  const [n, setN] = useState(0);
  return <><button data-testid="again" onClick={() => setN(n + 1)} /><Page key={n} /></>;
}
/** Saved: Halal. */
async function halal(page = <Steps />) {
  const h = await harness();
  await answer(h, true);
  await h.deps.api.call("putMySensitive", { body: { faithRules: ["halal"] } });
  render(h.wrap(page));
  await screen.findByText(/^Saved, with your yes/);
  return h;
}

beforeEach(() => {
  vi.clearAllMocks();
  router.canGoBack.mockImplementation(() => true);
});

describe("a food need", () => {
  it("whose save and whose removal both went unanswered is not called saved, and Done sends the full answer", async () => {
    const h = await halal();
    h.api.lose(SAVE);
    await tap(screen.getByText("Nut allergy"));
    await sent(h, "/me/sensitive", 2);
    h.api.failNext(503, "unavailable", "Try again.");
    await tap(screen.getByText("Nut allergy"));
    // The account could not be read after the lost answer, so nothing more is sent yet.
    await sent(h, "/me/sensitive", 2);
    expect(h.api.savedSensitive()).toMatchObject({ allergies: ["peanut", "tree_nut"] });
    expect(screen.queryByText(/^Saved, with your yes/)).toBeNull();
    expect(screen.getByText(/^Your last change isn't saved yet/)).toBeTruthy();
    await tap(byTestId("done"));
    await sent(h, "/me/sensitive", 3);
    expect(h.api.savedSensitive()).toMatchObject({ faithRules: ["halal"], allergies: [] });
    expect(wentOn()).toBe(true);
  });

  it("is not called saved while a change is still on its way", async () => {
    const h = await halal();
    const open = h.api.hold(SAVE);
    await tap(screen.getByText("Nut allergy"));
    await tap(screen.getByText("Nut allergy"));
    expect(screen.queryByText(/^Saved, with your yes/)).toBeNull();
    open();
    await screen.findByText(/^Saved, with your yes/);
    expect(h.api.savedSensitive()).toMatchObject({ faithRules: ["halal"], allergies: [] });
  });
});

describe("the phone's own back on the health page", () => {
  /** The phone closes the page itself: nothing on the page is pressed. */
  function Closable() {
    const { draft } = useOnboarding();
    const [closed, setClosed] = useState(false);
    return <><button data-testid="phone-back" onClick={() => setClosed(true)} /><NeedsScreen />{draft.pendingNeed !== null && !closed ? <FoodConsentScreen /> : null}</>;
  }

  it("after a Save that went unanswered, the needs page shows what the account holds", async () => {
    const h = await harness();
    render(h.wrap(<Closable />));
    await tap(await screen.findByText("Halal"));
    await tap(await screen.findByTestId("consent-tick"));
    h.api.lose(SAVE);
    await tap(byTestId("consent-save"));
    await sent(h, "/me/sensitive", 1);
    await tap(byTestId("phone-back"));
    expect(await screen.findByText(/^Saved, with your yes/)).toBeTruthy();
  });

  it("while the Save is on its way, its late answer does not move the person again", async () => {
    const h = await harness();
    render(h.wrap(<Closable />));
    await tap(await screen.findByText("Halal"));
    await tap(await screen.findByTestId("consent-tick"));
    const open = h.api.hold(SAVE);
    await tap(byTestId("consent-save"));
    await tap(byTestId("phone-back"));
    open();
    expect(await screen.findByText(/^Saved, with your yes/)).toBeTruthy();
    await quiet();
    expect(router.back).not.toHaveBeenCalled();
  });
});

describe("Back on the health page after a Save that went unanswered", () => {
  async function backedOut(before: (h: H) => void = () => undefined) {
    const h = await harness();
    render(h.wrap(<Steps />));
    await tap(await screen.findByText("Halal"));
    await tap(await screen.findByTestId("consent-tick"));
    h.api.lose(SAVE);
    await tap(byTestId("consent-save"));
    await sent(h, "/me/sensitive", 1);
    await waitFor(() => expect(byTestId("consent-save").getAttribute("aria-disabled")).not.toBe("true"));
    before(h);
    await tap(screen.getAllByLabelText("Back").at(-1)!);
    return h;
  }

  it("shows what the account holds, and it can be taken off", async () => {
    const h = await backedOut();
    expect(await screen.findByText(/^Saved, with your yes/)).toBeTruthy();
    await tap(screen.getByText("Halal"));
    await waitFor(() => expect(h.api.savedSensitive()).toMatchObject({ faithRules: [] }));
  });

  it("when that cannot be read, says so; Done looks again and shows it before going on", async () => {
    const h = await backedOut((x) => x.api.failNext(503, "unavailable", "Try again."));
    expect(await screen.findByText(/^We couldn't check/)).toBeTruthy();
    expect(screen.queryByTestId("needs-skip")).toBeNull();
    await tap(byTestId("done"));
    expect(await screen.findByText(/^Saved, with your yes/)).toBeTruthy();
    expect(wentOn()).toBe(false);
    expect(screen.getByText(/^We looked at your account/)).toBeTruthy();
    await tap(screen.getByText("Halal"));
    await tap(byTestId("done"));
    expect(wentOn()).toBe(true);
    expect(h.api.savedSensitive()).toMatchObject({ faithRules: [] });
  });

  it("while the Save is on its way, its late answer does not move the person a second time", async () => {
    const h = await harness();
    render(h.wrap(<Steps />));
    await tap(await screen.findByText("Halal"));
    await tap(await screen.findByTestId("consent-tick"));
    const open = h.api.hold(SAVE);
    await tap(byTestId("consent-save"));
    await tap(screen.getAllByLabelText("Back").at(-1)!);
    open();
    expect(await screen.findByText(/^Saved, with your yes/)).toBeTruthy();
    await quiet();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("a no that went unanswered is shown as a no", async () => {
    const h = await harness();
    render(h.wrap(<Steps />));
    await tap(await screen.findByText("Halal"));
    h.api.lose("POST /me/consents");
    await tap(await screen.findByTestId("consent-skip"));
    await sent(h, "/me/consents", 1);
    await tap(screen.getAllByLabelText("Back").at(-1)!);
    expect(await screen.findByText(/^Food needs not saved/)).toBeTruthy();
    expect(h.api.consent("sensitive_profile")).toBe(false);
  });
});

it("a spending limit and an area taken off after an unanswered save leave the account at Done, and Skip is not offered", async () => {
  const h = await harness();
  render(h.wrap(<NeedsScreen />));
  await quiet();
  await tap(screen.getByText("2,000"));
  await tap(screen.getByText("Karen"));
  h.api.lose(SAVE);
  await tap(byTestId("done"));
  await waitFor(() => expect(h.api.savedSensitive()).toMatchObject({ maxSpendMinor: 200_000, cantTravelAreaIds: [fakeAreaId("karen")] })); await quiet();
  expect(wentOn()).toBe(false);
  await tap(screen.getByText("2,000"));
  await tap(screen.getByText("Karen"));
  expect(screen.queryByTestId("needs-skip")).toBeNull();
  await tap(byTestId("done"));
  await waitFor(() => expect(h.api.savedSensitive()).toMatchObject({ maxSpendMinor: null, cantTravelAreaIds: [] })); await quiet();
  expect(wentOn()).toBe(true);
});

it("health facts turned off somewhere else: the page says so when it is opened again, and Done puts nothing back", async () => {
  const h = await halal(<Again page={NeedsScreen} />);
  await tap(screen.getByText("2,000"));
  await tap(byTestId("done"));
  await waitFor(() => expect(h.api.savedSensitive()).toMatchObject({ maxSpendMinor: 200_000 })); await quiet();
  await answer(h, false);
  await tap(byTestId("again"));
  expect(await screen.findByText(/^Food needs not saved/)).toBeTruthy();
  await tap(byTestId("done"));
  expect(h.api.savedSensitive()).toBeNull();
});

it("the same when Done is tapped before the page has looked", async () => {
  const h = await halal(<Again page={NeedsScreen} />);
  await tap(screen.getByText("2,000"));
  await tap(byTestId("done"));
  await waitFor(() => expect(h.api.savedSensitive()).toMatchObject({ maxSpendMinor: 200_000 }));
  await answer(h, false);
  const open = h.api.hold("GET /me/sensitive");
  await tap(byTestId("again"));
  await tap(byTestId("done"));
  open();
  await quiet();
  expect(h.api.savedSensitive()).toBeNull();
});

it("personalisation: a slow yes never lands after the no that followed it", async () => {
  const h = await harness();
  render(h.wrap(<Again page={TasteScreen} />));
  const open = h.api.hold("POST /me/consents", "before");
  await tap(screen.getByText("Personalise for me"));
  await tap(byTestId("again"));
  await tap(screen.getByText("Show popular picks"));
  open();
  await quiet();
  expect(h.api.consent("personalisation")).toBe(false);
});

it("a plan kept before sign-in is not written back once the account has left", async () => {
  const kv = memoryKv();
  const soon = new Date(Date.now() + 5 * 86_400_000);
  expect(await keepPhonePlan(kv, {
    id: "k-1111", title: "Made-up Friday", occasion: "dinner", mode: "open", tillyPicks: false, planDate: soon.toISOString().slice(0, 10),
    window: { start: soon.toISOString(), end: new Date(soon.getTime() + 3 * 3_600_000).toISOString() }, cards: [], savedAt: new Date().toISOString(),
  })).toBe("kept");
  let here = true;
  const call = vi.fn(async () => { throw new Error("not signed in"); });
  // The store clears as the account leaves, just after this read of it began.
  const leaving = { ...kv, get: async (k: string) => {
    const v = await kv.get(k);
    if (v && here && ++reads === 3) { here = false; await kv.remove(k); }
    return v;
  } };
  let reads = 0;
  await movePhonePlans({ call: call as never }, leaving, undefined, new Date(), false, () => here);
  expect(here).toBe(false);
  expect(await readPhonePlans(kv)).toEqual([]);
  expect(call).not.toHaveBeenCalled();
});

describe("app use events", () => {
  it("still waiting when a session ends are not sent for the next person", async () => {
    const transport = memoryTransport();
    const a = createAnalytics({ platform: "ios", transport, flushIntervalMs: 0 });
    a.track("consent_given", { type: "sensitive_profile" });
    a.discard();
    expect(a.pending()).toBe(0);
    await a.flush();
    expect(transport.sent).toEqual([]);
  });

  it("the app empties them at sign-out, also when they could not be sent", async () => {
    const api = fakeApi();
    const d = await bootShell({ kv: memoryKv(), fetch: api.fetch, baseUrl: "http://api.test" });
    await d.session.startPhone(api.phone);
    await d.session.verifyPhone(api.phone, "123456");
    d.analytics.track("consent_given", { type: "sensitive_profile" });
    expect(d.analytics.pending()).toBeGreaterThan(0);
    await d.session.signOut();
    await waitFor(() => expect(d.analytics.pending()).toBe(0));
    await d.analytics.shutdown();
  });
});
