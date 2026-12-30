// "via NAME": the event page's one line about where we found it. Made-up events and names; nothing real is opened.
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Linking } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppTheme } from "@/src/shell/AppTheme";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { hubFake } from "../../explore/__tests__/hubFake";

const params = vi.hoisted(() => ({ value: {} as Record<string, string> }));
vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  const React = await import("react");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => params.value, usePathname: () => "/", Redirect: () => null, useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]) };
});

const { EventScreen } = await import("../EventScreen");

let restore: (() => void) | null = null;
afterEach(() => {
  cleanup();
  restore?.();
  restore = null;
  vi.restoreAllMocks();
});

/** The event page, with these fields put on the server's answer. */
async function open(extra: Record<string, unknown>, theme: "light" | "dark" = "light") {
  const api = hubFake({});
  const e = api.events[0]!;
  const fetch = (async (url: string, init?: RequestInit) => {
    const r = await api.fetch(String(url).replace(/^\/api/, "http://api.test"), init);
    if (!new URL(String(url), "http://api.test").pathname.endsWith(`/events/${e.id}`)) return r;
    const body = (await r.json()) as { event: Record<string, unknown> };
    return new Response(JSON.stringify({ event: { ...body.event, ...extra } }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof globalThis.fetch;
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  const transport = memoryTransport();
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics: createAnalytics({ platform: "ios", transport, strict: true }), prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const real = globalThis.fetch;
  globalThis.fetch = fetch;
  restore = () => void (globalThis.fetch = real);
  params.value = { eventId: e.id, from: "feed" };
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 320, height: 640 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <AppTheme theme={theme} fonts="system"><ShellProvider deps={deps}><EventScreen /></ShellProvider></AppTheme>
    </SafeAreaProvider>,
  );
  await screen.findByText(e.title);
  return transport;
}
const SOURCE = { name: "Made-up Rooftop", url: "https://rooftop.example/events/7" };

describe("the event page's source line", () => {
  it.each(["light", "dark"] as const)("is a link that opens the event at the source (%s), and counts no ticket tap", async (theme) => {
    const opened = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const transport = await open({ source: SOURCE }, theme);
    const link = screen.getByRole("link", { name: "via Made-up Rooftop" });
    expect(link.textContent).toBe("via Made-up Rooftop");
    fireEvent.click(link);
    await waitFor(() => expect(opened).toHaveBeenCalledWith(SOURCE.url));
    expect(transport.sent.filter((x) => /link_tapped/.test(x.name))).toEqual([]);
  });

  it("says so when the link does not open", async () => {
    vi.spyOn(Linking, "openURL").mockRejectedValue(new Error("no"));
    await open({ source: SOURCE });
    fireEvent.click(screen.getByTestId("event-source"));
    expect(await screen.findByText("That link didn't open on this phone.")).toBeTruthy();
  });

  it("is plain words when there is no https link", async () => {
    for (const url of [null, "http://rooftop.example/events/7", "javascript:alert(1)"]) {
      await open({ source: { ...SOURCE, url } });
      expect(screen.getByText("via Made-up Rooftop")).toBeTruthy();
      expect(screen.queryByTestId("event-source"), String(url)).toBeNull();
      cleanup();
      restore?.();
    }
  });

  it("is the only line about the source; organiser, checked time and tickets stay", async () => {
    for (const label of ["found", "verified", "unconfirmed"]) {
      await open({ source: SOURCE, label });
      expect(screen.getAllByText(/^via /), label).toHaveLength(1);
      expect(screen.queryByText(/^Source:|public page|two sources/)).toBeNull();
      expect(screen.getByText("Organiser: Made-up Events (fixture)")).toBeTruthy();
      expect(screen.getByText(/^Checked/)).toBeTruthy();
      expect(screen.getByTestId("get-tickets")).toBeTruthy();
      expect(!!screen.queryByText("Check details before you buy."), label).toBe(label === "found");
      expect(!!screen.queryByText("Not confirmed yet. Check the organiser's link before you go."), label).toBe(label === "unconfirmed");
      cleanup();
      restore?.();
    }
  });

  it("is not there without a credit, or from an older server: the page is as it was", async () => {
    await open({});
    expect(screen.queryByText(/^via /)).toBeNull();
    expect(screen.getByText("Source: Made-up Events (fixture)")).toBeTruthy();
    expect(screen.getByText("Listed by two sources, or checked by our team.")).toBeTruthy();
  });
});
