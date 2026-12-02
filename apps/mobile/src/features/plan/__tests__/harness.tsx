import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { ThemeProvider } from "@tonightly/ui-native";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { localBookings, type LocalBookings } from "../data/booking";
import { BookingPortProvider } from "../data/bookingPort";
import { localDesk, type LocalDesk } from "../data/deskBooking";
import { DeskPortProvider } from "../data/deskPort";
import { forgetPlanMemory } from "../data/usePlan";
import { fakePlanApi } from "./fakePlanApi";

/** A signed-in app around one Plan screen, on the in-memory Plan API (three people). */
export async function planHarness(o: { theme?: "light" | "dark"; bookings?: LocalBookings; desk?: LocalDesk } = {}) {
  forgetPlanMemory();
  const api = fakePlanApi();
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  await session.startPhone(api.auth.phone);
  await session.verifyPhone(api.auth.phone, "123456");
  const transport = memoryTransport();
  const analytics = createAnalytics({ platform: "ios", transport, strict: true });
  const client = sessionClient(session, cd);
  const deps: ShellDeps = { api: client, session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const bookings = o.bookings ?? localBookings({ seenAfterMs: 10 });
  const desk = o.desk ?? localDesk();
  const wrap = (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider theme={o.theme ?? "light"} fonts="system">
        <ShellProvider deps={deps}>
          <BookingPortProvider port={bookings}><DeskPortProvider port={desk}>{ui}</DeskPortProvider></BookingPortProvider>
        </ShellProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  return { api, kv, deps, client, analytics, transport, bookings, desk, wrap };
}
