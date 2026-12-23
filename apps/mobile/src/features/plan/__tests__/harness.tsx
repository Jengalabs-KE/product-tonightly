import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { ThemeProvider } from "@tonightly/ui-native";
import { ThemeProvider as KitV2ThemeProvider } from "@tonightly/ui-native/v2";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { localBookings, type LocalBookings } from "../data/booking";
import { BookingPortProvider } from "../data/bookingPort";
import { forgetPlanMemory } from "../data/usePlan";
import { fakePlanApi } from "./fakePlanApi";

export type Answers = (method: string, path: string, body: Record<string, unknown> | undefined, headers: Record<string, string>) => [status: number, body: unknown] | null;
const answering = (also: Answers, rest: typeof fetch): typeof fetch => (async (url: string, init?: RequestInit) => {
  const path = new URL(url, "http://api.test").pathname.replace(/^\/api/, "");
  const headers = Object.fromEntries([...new Headers(init?.headers)].map(([k, v]) => [k.toLowerCase(), v]));
  const a = also(init?.method ?? "GET", path, init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined, headers);
  return a ? new Response(JSON.stringify(a[1]), { status: a[0], headers: { "content-type": "application/json" } }) : rest(url, init);
}) as typeof fetch;

/** A signed-in app around one Plan screen, on the in-memory Plan API (three people). */
export async function planHarness(o: { theme?: "light" | "dark"; bookings?: LocalBookings; /** Answers some routes itself (null: the plan fake does). */ also?: Answers; signedOut?: boolean } = {}) {
  forgetPlanMemory();
  const api = fakePlanApi();
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: o.also ? answering(o.also, api.fetch) : api.fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  if (!o.signedOut) {
    await session.startPhone(api.auth.phone);
    await session.verifyPhone(api.auth.phone, "123456");
  }
  const transport = memoryTransport();
  const analytics = createAnalytics({ platform: "ios", transport, strict: true });
  const client = sessionClient(session, cd);
  const deps: ShellDeps = { api: client, session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId, net: { fetch: cd.fetch, baseUrl: cd.baseUrl, validate: true } };
  const bookings = o.bookings ?? localBookings({ seenAfterMs: 10 });
  const wrap = (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider theme={o.theme ?? "light"} fonts="system">
        <KitV2ThemeProvider theme={o.theme ?? "light"}>
          <ShellProvider deps={deps}>
            <BookingPortProvider port={bookings}>{ui}</BookingPortProvider>
          </ShellProvider>
        </KitV2ThemeProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  return { api, kv, deps, client, analytics, transport, bookings, wrap };
}
