import { configure } from "@testing-library/react";
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { vi } from "vitest";
import { watchReads } from "@/src/shell/__tests__/reads";
import { AppTheme } from "@/src/shell/AppTheme";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { fakeApi } from "@/src/shell/__tests__/fakeApi";
import { MediaProvider, type Media } from "../../takes/media";
import { forgetPerson } from "@/src/shell/personMemory";
import { clearNameCache } from "../data/names";
import { b17World } from "./b17Fake";

// A busy machine (other sessions share it) can take over a second to settle a screen.
configure({ asyncUtilTimeout: 4000 });

// Native modules B17 adds (the shell's setup mocks the rest).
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

/** A signed-in app around one B17 screen, on the shell's fake API plus B17's routes. */
export async function b17Harness(o: { signedIn?: boolean; theme?: "light" | "dark"; media?: Partial<Media> } = {}) {
  clearNameCache();
  // Each harness is a new world: nothing an earlier test read may be drawn in it.
  forgetPerson();
  const api = fakeApi({ newAccount: false });
  const world = b17World();
  const through = world.wrap(api.fetch);
  /** Calls a test holds back, by "METHOD /path" (the start of the path is enough; a "$" at the end asks for exactly this path). */
  const held: Array<{ call: string; wait: Promise<Response | null> }> = [];
  const serveCall = (async (url: string, init?: RequestInit) => {
    const call = `${init?.method ?? "GET"} ${new URL(url, "http://api.test").pathname.replace(/^\/api/, "")}`;
    const i = held.findIndex((x) => (x.call.endsWith("$") ? `${call}$` === x.call : call.startsWith(x.call)));
    if (i >= 0) {
      const refused = await held.splice(i, 1)[0]!.wait;
      if (refused) return refused;
    }
    return through(url, init);
  }) as typeof fetch;
  const { fetch: f, answered } = watchReads(serveCall);
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  /** The next such call waits: `answer()` lets it through, or answers with `body`; `refuse()` answers with an error;
   *  `lose()` is a dead connection. Only a plain `answer()` reaches the server. */
  const hold = (call: string) => {
    let settle!: (r: Response | null) => void;
    let lose!: (e: Error) => void;
    held.push({ call, wait: new Promise((r, no) => { settle = r; lose = no; }) });
    return {
      answer: (body?: unknown) => settle(body === undefined ? null : reply(200, body)),
      refuse: (status = 500, message = "Something went wrong.") => settle(reply(status, { error: { code: status === 404 ? "not_found" : status === 403 ? "forbidden" : "internal", message } })),
      lose: () => lose(new TypeError("Network request failed")),
      /** An answer from something between the phone and the server, with its own body, or its own page. */
      other: (status: number, body: string) => settle(new Response(body, { status, headers: { "content-type": "application/json" } })),
      foreign: (status: number) => settle(new Response("<html>Not ours</html>", { status, headers: { "content-type": "text/html" } })),
    };
  };
  vi.stubGlobal("fetch", f);
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: f, baseUrl: "http://api.test", validate: false };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  if (o.signedIn !== false) {
    await session.startPhone(api.phone);
    await session.verifyPhone(api.phone, "123456");
    api.calls.length = 0;
  }
  const transport = memoryTransport();
  const analytics = createAnalytics({ platform: "ios", transport, strict: true });
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const media: Media = {
    pickPhotos: vi.fn(async () => ["file:///photo-1.jpg"]),
    cleanPhoto: vi.fn(async (uri: string) => ({ uri: `${uri}.clean.jpg`, bytes: 1234 })),
    size: vi.fn(async () => 4321),
    upload: vi.fn(async () => undefined),
    micPermission: vi.fn(async () => true),
    locationPermission: vi.fn(async () => true),
    here: vi.fn(async () => ({ lat: -1.26, lng: 36.8, accuracyM: 20 })),
    discard: vi.fn(async () => undefined),
    ...o.media,
  };
  const wrap = (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <AppTheme theme={o.theme ?? "light"} fonts="system">
        <ShellProvider deps={deps}>
          <MediaProvider value={media}>{ui}</MediaProvider>
        </ShellProvider>
      </AppTheme>
    </SafeAreaProvider>
  );
  const events = async () => {
    await analytics.flush();
    return transport.sent.filter((e) => e.name !== "app_opened").map((e) => [e.name, e.properties]);
  };
  return { api, world, kv, deps, analytics, transport, media, wrap, events, hold, answered };
}
