/**
 * Phone settings walk (pwalk12 majors A, B, C): Me counts are true each time Me is shown; Notifications
 * says Off when the person gets none, with a button that asks; no question asks a yes for contacts or
 * voice notes while they do not exist. Made-up people only.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MeProfile } from "../../me/Profile";
import { MeStack } from "../../me/__tests__/meStack";
import { b17Harness } from "../../me/__tests__/harness";
import { PLACE } from "../../me/__tests__/b17Fake";
import { Composer } from "../../takes/Composer";
import { ConsentsPage } from "../ConsentsPage";
import { NotificationsPage } from "../Notifications";
import { PermissionsPage } from "../Privacy";
import { hookedUp } from "@/src/shell/__tests__/listening";

// The shared mock runs a focus effect once; this one can also "show the screen again".
const focus = vi.hoisted(() => ({ fns: new Set<() => void>() }));
vi.mock("expo-router", async () => {
  const React = await import("react");
  const router = { push: vi.fn(), replace: vi.fn(), back: vi.fn(), navigate: vi.fn(), canGoBack: () => true, setParams: vi.fn() };
  return {
    router,
    useRouter: () => router,
    useLocalSearchParams: () => ({}),
    useFocusEffect: (fn: () => void | (() => void)) => React.useEffect(() => {
      focus.fns.add(fn);
      const off = fn();
      return () => {
        focus.fns.delete(fn);
        off?.();
      };
    }, [fn]),
    usePathname: () => "/",
    Redirect: () => null,
    Stack: Object.assign(() => null, { Screen: () => null }),
    Tabs: Object.assign(() => null, { Screen: () => null }),
  };
});
vi.mock("expo-audio", () => ({
  RecordingPresets: { HIGH_QUALITY: {} },
  requestRecordingPermissionsAsync: vi.fn(async () => ({ granted: true })),
  setAudioModeAsync: vi.fn(async () => undefined),
  useAudioRecorder: () => ({ prepareToRecordAsync: async () => undefined, record: () => undefined, stop: async () => undefined, uri: "file:///voice.m4a" }),
}));
vi.mock("expo-image-picker", () => ({ launchImageLibraryAsync: vi.fn(async () => ({ canceled: true, assets: [] })) }));
vi.mock("expo-image-manipulator", () => ({ ImageManipulator: {}, SaveFormat: { JPEG: "jpeg" } }));
vi.mock("expo-file-system/legacy", () => ({ cacheDirectory: "file:///cache/", deleteAsync: vi.fn(async () => undefined) }));
vi.mock("expo-linking", () => ({ openURL: vi.fn(async () => true) }));

vi.setConfig({ testTimeout: 20_000 });

const tid = (id: string) => screen.getByTestId(id);
const press = (el: HTMLElement) => fireEvent.click(el);
const label = (id: string) => tid(id).getAttribute("aria-label") ?? "";
const showAgain = () => act(async () => { [...focus.fns].forEach((f) => f()); });

afterEach(() => {
  cleanup();
  focus.fns.clear();
  vi.unstubAllGlobals();
  localStorage.clear();
});

type Harness = Awaited<ReturnType<typeof b17Harness>>;
const consent = (h: Harness, type: string, granted: boolean) =>
  h.deps.api.call("recordConsent", { body: { type: type as never, granted, wordingVersion: "v-test", surface: "ios.onboarding" } });
const writes = (h: Harness, type: string) =>
  h.api.calls.filter((c) => c.path === "/me/consents" && c.method === "POST" && (c.body as { type: string }).type === type).map((c) => (c.body as { granted: boolean }).granted);

describe("A: Me counts are true each time Me is shown", () => {
  it("reads saves, Takes and Groups again when the tab is shown again", async () => {
    const h = await b17Harness();
    render(h.wrap(<MeProfile />));
    await waitFor(() => expect(label("open-spots")).toContain("Want to go, 1"));
    await waitFor(() => expect(label("open-crews")).toContain("Groups, 2"));
    await waitFor(() => expect(label("open-takes")).toContain("Your Takes, 1"));
    h.world.saveEvent("44444444-4444-4444-8444-000000000001");
    const crews = h.world.callsTo("GET", "/crews").length;
    const takes = h.world.callsTo("GET", "/me/takes").length;
    await showAgain();
    await waitFor(() => expect(label("open-spots")).toContain("Want to go, 2"));
    expect(h.world.callsTo("GET", "/crews").length).toBeGreaterThan(crews);
    expect(h.world.callsTo("GET", "/me/takes").length).toBeGreaterThan(takes);
  });

  it("reads the count again on the way back from Saved places", async () => {
    const h = await b17Harness();
    render(h.wrap(<MeStack />));
    await waitFor(() => expect(label("open-spots")).toContain("Want to go, 1"));
    press(tid("open-spots"));
    await screen.findByTestId("me-spots");
    // The list on the server changes while Saved places is open (a removal there, a save elsewhere).
    h.world.saveEvent("44444444-4444-4444-8444-000000000002");
    press(screen.getByLabelText("Back to Me"));
    expect(screen.queryByTestId("me-spots")).toBeNull();
    // Back on Me, the phone gives it the focus again.
    await showAgain();
    await waitFor(() => expect(label("open-spots")).toContain("Want to go, 2"));
  });

  it("a count that failed comes back, and one that cannot be read again shows –", async () => {
    const h = await b17Harness();
    h.world.failing.add("GET /me/saves");
    render(h.wrap(<MeProfile />));
    await waitFor(() => expect(label("open-spots")).toContain("Want to go, –"));
    h.world.failing.delete("GET /me/saves");
    await showAgain();
    await waitFor(() => expect(label("open-spots")).toContain("Want to go, 1"));
    h.world.failing.add("GET /me/saves");
    await showAgain();
    await waitFor(() => expect(label("open-spots")).toContain("Want to go, –"));
  });
});

describe("B: Notifications says Off when the person gets none", () => {
  const push = (allowed: { now: boolean }, grant = true) => ({
    allowed: vi.fn(async () => allowed.now),
    request: vi.fn(async () => {
      if (!grant) return null;
      allowed.now = true;
      return "ExponentPushToken[made-up-0002]";
    }),
  });

  for (const [who, answer] of [["never asked", null], ["said Not now", false]] as const) {
    it(`${who}: says Off, shows no switches, and the button asks`, async () => {
      const h = await b17Harness();
      if (answer !== null) await consent(h, "notifications", answer);
      h.api.calls.length = 0;
      const p = push({ now: false });
      render(h.wrap(<NotificationsPage push={p} />));
      expect((await screen.findByTestId("notify-off")).textContent).toContain("Off");
      expect(screen.queryByText("Invites to a plan")).toBeNull();
      expect(screen.queryByRole("switch", { name: /^Notifications/ })).toBeNull();
      press(tid("notify-turn-on"));
      expect(await screen.findByText("Get plan updates?")).toBeTruthy();
      expect(p.request).not.toHaveBeenCalled();
      press(tid("ask-notifications-yes"));
      expect(await screen.findByText("Invites to a plan")).toBeTruthy();
      expect(writes(h, "notifications")).toEqual([true]);
      expect(p.request).toHaveBeenCalled();
      await waitFor(() => expect(h.api.callsTo("/me/devices")).toHaveLength(1));
    });
  }

  it("yes on record but the phone does not allow them: Off, and the button asks the phone", async () => {
    const h = await b17Harness();
    await consent(h, "notifications", true);
    const p = push({ now: false }, false);
    render(h.wrap(<NotificationsPage push={p} />));
    expect((await screen.findByTestId("notify-off")).textContent).toContain("phone");
    press(tid("notify-turn-on"));
    await waitFor(() => expect(p.request).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/turn them on in its settings/)).toBeTruthy();
    expect(screen.queryByText("Invites to a plan")).toBeNull();
  });

  it("yes on record and the phone allows them: On, with the switches", async () => {
    const h = await b17Harness();
    await consent(h, "notifications", true);
    render(h.wrap(<NotificationsPage push={push({ now: true })} />));
    expect(await screen.findByText("Invites to a plan")).toBeTruthy();
    expect(screen.queryByTestId("notify-off")).toBeNull();
  });

  it("Permissions can ask for plan notifications too", async () => {
    const h = await b17Harness();
    await consent(h, "notifications", false);
    const p = push({ now: false });
    render(h.wrap(<PermissionsPage push={p} />));
    press(await screen.findByTestId("perm-notifications-on"));
    press(await screen.findByTestId("ask-notifications-yes"));
    await waitFor(() => expect(p.request).toHaveBeenCalled());
    await screen.findByTestId("perm-notifications-off");
  });
});

describe("C: no question for contacts or voice notes while they do not exist", () => {
  it("Permissions says opens soon and offers no Turn on", async () => {
    const h = await b17Harness();
    render(h.wrap(<PermissionsPage />));
    await screen.findByTestId("perm-contacts");
    for (const type of ["contacts", "microphone"]) {
      expect(screen.queryByTestId(`perm-${type}-on`)).toBeNull();
      expect(tid(`perm-${type}`).textContent).toMatch(/open(s)? soon/i);
      expect(tid(`perm-${type}`).textContent).not.toContain("website");
    }
    expect(tid("perm-location-on")).toBeTruthy();
  });

  it("Permissions still lets an earlier yes be withdrawn", async () => {
    const h = await b17Harness();
    await consent(h, "contacts", true);
    render(h.wrap(<PermissionsPage />));
    press(await screen.findByTestId("perm-contacts-off"));
    await waitFor(() => expect(writes(h, "contacts")).toEqual([true, false]));
    await waitFor(() => expect(screen.queryByTestId("perm-contacts-on")).toBeNull());
  });

  it("Privacy and consents: the Contacts switch asks nothing and says opens soon", async () => {
    const h = await b17Harness();
    render(h.wrap(<ConsentsPage />));
    const row = await screen.findByTestId("consent-contacts");
    expect(row.textContent).toContain("opens soon");
    press(row);
    expect(screen.queryByTestId("ask-contacts")).toBeNull();
    expect(writes(h, "contacts")).toEqual([]);
  });

  it("the Take page: the voice button says opens soon and asks nothing", async () => {
    const h = await b17Harness();
    render(h.wrap(<Composer target={{ kind: "place", id: PLACE }} />));
    await screen.findByText("How was Saffron Yard?");
    await waitFor(() => expect(tid("voice").getAttribute("aria-disabled")).not.toBe("true"));
    await hookedUp();
    press(tid("voice"));
    expect(await screen.findByText(/Voice notes open soon/)).toBeTruthy();
    expect(screen.queryByTestId("ask-microphone")).toBeNull();
    expect(writes(h, "microphone")).toEqual([]);
    expect(h.media.micPermission).not.toHaveBeenCalled();
  });
});

