import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { vi } from "vitest";
import { AppTheme } from "@/src/shell/AppTheme";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { fakeApi } from "@/src/shell/__tests__/fakeApi";
import { OnboardingProvider } from "../Onboarding";
import type { Permissions } from "../permissions";
import { noteSignIn } from "../terms";

/** A signed-in (or signed-out) app around one screen, on the fake API. */
export async function harness(o: { signedIn?: boolean; newAccount?: boolean; firstName?: string; invite?: string; theme?: "light" | "dark"; deleteAt?: string; askTerms?: boolean } = {}) {
  const api = fakeApi({ newAccount: o.newAccount, firstName: o.firstName, invite: o.invite, deleteAt: o.deleteAt, askTerms: o.askTerms });
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd), onSignedIn: (s) => noteSignIn(kv, s) });
  await session.restore();
  if (o.signedIn !== false) {
    await session.startPhone(api.phone);
    await session.verifyPhone(api.phone, "123456");
    api.calls.length = 0;
  }
  const transport = memoryTransport();
  const analytics = createAnalytics({ platform: "ios", transport, strict: true });
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const order: string[] = [];
  const permissions: Permissions = {
    location: vi.fn(async () => {
      // What the API had recorded when the phone's pop-up was asked for.
      order.push(`os:location after ${api.callsTo("/me/consents").map((c) => (c.body as { type: string }).type).join(",")}`);
      return false;
    }),
    contacts: vi.fn(async () => {
      order.push(`os:contacts after ${api.callsTo("/me/consents").map((c) => (c.body as { type: string }).type).join(",")}`);
      return true;
    }),
  };
  const wrap = (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <AppTheme theme={o.theme ?? "light"} fonts="system">
        <ShellProvider deps={deps}>
          <OnboardingProvider permissions={permissions}>{ui}</OnboardingProvider>
        </ShellProvider>
      </AppTheme>
    </SafeAreaProvider>
  );
  return { api, kv, deps, analytics, transport, permissions, order, wrap };
}
