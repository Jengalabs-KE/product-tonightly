/**
 * Find friends, an invite link and "Did you go?" in light and dark (plskin fixr2): each draws with the v2 kit
 * and the space tokens, and the two themes look different but say the same words.
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sessionClient } from "@/src/shell/api";
import { describePage, words } from "../../me/__tests__/describePage";
import { b17Harness } from "../../me/__tests__/harness";
import { DidYouGoQuestion } from "../../takes/DidYouGo";
import { FindFriendsScreen } from "../FindFriends";
import { InviteScreen } from "../Invite";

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
vi.setConfig({ testTimeout: 30_000 });

const TOKEN = `${"a".repeat(27)}.${"b".repeat(22)}`;
const OTHER = "6a1d4c1e-0b5f-4a43-9d38-3f1f4e5a7c21";
const person = { userId: OTHER, handle: "zawadi", firstName: "Zawadi", lastName: null, photoPath: null, sharedCrews: 2, sharedPlans: 1, following: false };

type Harness = Awaited<ReturnType<typeof b17Harness>>;
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

/** Static answers in front of the harness's fake, for the shell's client and the global fetch. */
function serve(h: Harness, routes: Record<string, unknown>) {
  const next = globalThis.fetch;
  const mine = (async (url: string, init?: RequestInit) => {
    const u = new URL(url, "http://api.test");
    const key = `${init?.method ?? "GET"} ${u.pathname.replace(/^\/api/, "")}`;
    return key in routes ? json(routes[key]) : next(url, init);
  }) as typeof fetch;
  vi.stubGlobal("fetch", mine);
  h.deps.api = sessionClient(h.deps.session, { deviceId: h.deps.deviceId, fetch: mine, baseUrl: "http://api.test", validate: false });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const SCREENS: Array<{ name: string; routes: Record<string, unknown>; element: () => ReactNode; ready: () => Promise<unknown> }> = [
  { name: "Find friends", routes: { "GET /me/planned-with": { people: [person] } }, element: () => <FindFriendsScreen />, ready: () => screen.findByTestId(`friend-${OTHER}`) },
  { name: "Invite", routes: { [`GET /seen/invites/${TOKEN}`]: { inviter: { id: OTHER, handle: "zawadi", firstName: "Zawadi", photoPath: null }, following: false, mine: false } }, element: () => <InviteScreen token={TOKEN} />, ready: () => screen.findByText("Zawadi invited you to Plansy") },
  { name: "Did you go?", routes: {}, element: () => <DidYouGoQuestion ask={{ target: { kind: "place", id: "p1", name: "Saffron Yard" }, title: "Friday dinner" }} busy={null} error={null} onYes={() => undefined} onNo={() => undefined} onClose={() => undefined} />, ready: () => screen.findByTestId("did-you-go") },
];

describe("Find friends, Invite and Did you go? render in light and dark", () => {
  for (const s of SCREENS) {
    it(`${s.name}: a snapshot in each theme, and the two differ`, async () => {
      const pages: Record<string, string> = {};
      for (const theme of ["light", "dark"] as const) {
        const h = await b17Harness({ theme });
        serve(h, s.routes);
        const { container } = render(h.wrap(s.element()));
        await s.ready();
        await waitFor(() => expect(container.querySelector('[role="progressbar"]')).toBeNull());
        pages[theme] = describePage(container);
        expect(pages[theme]).toMatchSnapshot(theme);
        cleanup();
        vi.unstubAllGlobals();
      }
      expect(pages.light).not.toBe(pages.dark);
      expect(words(pages.light!)).toEqual(words(pages.dark!));
    });
  }
});
