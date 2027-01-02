/** What the person sees, on any screen, when the session ended with an "I'm home" the crew never had. */
import { ThemeProvider } from "@tonightly/ui-native/v2";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { stopHomeSafeRetries } from "@/src/features/night/data/homeSafeTell";
import { keepLateTap, loadNotTold } from "@/src/features/night/data/notTold";
import { nightKeys, saveHomeSafe } from "@/src/features/night/data/store";
import { SettingsHome } from "@/src/features/settings/Home";
import { memoryKv } from "../kv.web";
import { NotToldBanner } from "../NotToldBanner";
import { bootShell, ShellProvider } from "../Shell";
import { router } from "./setup";
import { hookedUp } from "@/src/shell/__tests__/listening";

/** Runs once, in the moment before the next page starts to listen for "the crew was told". */
const gap = vi.hoisted(() => ({ before: null as (() => void) | null }));
vi.mock("@/src/features/night/data/homeSafeTell", async (real) => {
  const all = await real<typeof import("@/src/features/night/data/homeSafeTell")>();
  return { ...all, onHomeSafeTold: (fn: () => void) => { const f = gap.before; gap.before = null; f?.(); return all.onHomeSafeTold(fn); } };
});

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const PLAN = "cccccccc-0000-4000-8000-000000000001";

/** One made-up account. `end()` ends its session on the server; `home` is what the home-safe route answers. */
async function phone() {
  let n = 0;
  let live = new Set<string>();
  const net = { home: 200, sent: 0 };
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const session = () => {
    const [a, r] = [`access-${++n}`, `refresh-${n}`];
    live.add(a).add(r);
    return json(200, { accessToken: a, refreshToken: r, expiresAt: new Date(Date.now() + 900_000).toISOString(), sessionId: `s-${n}`, isNewAccount: false, user: { id: A, firstName: "Made-up" } });
  };
  const refuse = (status: number) => json(status, { error: { code: status === 401 ? "unauthorised" : "conflict", message: "No." } });
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname;
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, string>) : {};
    const token = (init?.headers as Record<string, string>).authorization?.replace("Bearer ", "") ?? "";
    if (path === "/auth/otp/verify") return session();
    if (path === "/auth/refresh") return live.delete(body.refreshToken!) ? session() : json(401, { error: { code: "session_ended", message: "No." } });
    if (path.startsWith("/auth/") || path.startsWith("/events")) return json(200, { ok: true });
    if (!live.has(token)) return refuse(401);
    if (path.includes("home-safe")) {
      net.sent++;
      return net.home === 200 ? json(200, {}) : refuse(net.home);
    }
    return json(200, {});
  }) as typeof fetch;
  const data = memoryKv();
  const deps = await bootShell({ kv: data, fetch: fetchImpl, baseUrl: "http://api.test" });
  await deps.session.verifyPhone("+254000000001", "123456");
  const draw = (rest = <></>) => render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider theme="light">
        <ShellProvider deps={deps}><NotToldBanner top={0} />{rest}</ShellProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  return { deps, data, net, draw, end: () => { live = new Set(); }, signIn: () => act(async () => void (await deps.session.verifyPhone("+254000000001", "123456"))) };
}
const tapped = { on: true, at: 1, homeAt: 0, snoozedAt: null, told: false };
const banner = () => screen.findByTestId("not-told");

beforeEach(async () => {
  router.push.mockClear();
  await loadNotTold(memoryKv());
});
afterEach(() => {
  cleanup();
  stopHomeSafeRetries();
});

describe("the crew hasn't been told", () => {
  it("says so on any screen when the server ends the session, offers sign-in, and clears once it is sent", async () => {
    const p = await phone();
    await saveHomeSafe(p.deps.kv, A, PLAN, { ...tapped, homeAt: Date.now() });
    p.draw();
    expect(screen.queryByTestId("not-told")).toBeNull();
    p.end();
    await act(async () => void (await p.deps.session.refresh()));
    expect((await banner()).textContent).toMatch(/You were signed out.*your crew hasn't been told you're home/i);
    fireEvent.click(screen.getByTestId("not-told-sign-in"));
    expect(router.push).toHaveBeenCalledWith("/welcome");
    await p.signIn();
    await waitFor(() => expect(screen.getByTestId("not-told").textContent).toContain("Your crew knows you're home"));
    expect(p.net.sent).toBe(1);
    fireEvent.click(screen.getByTestId("not-told-ok"));
    expect(screen.queryByTestId("not-told")).toBeNull();
  });

  it("says so after the Sign out button, when its own last try is what ended the session", async () => {
    const p = await phone();
    await saveHomeSafe(p.deps.kv, A, PLAN, { ...tapped, homeAt: Date.now() });
    p.draw(<SettingsHome />);
    p.end();
    fireEvent.click(screen.getByTestId("sign-out"));
    expect((await banner()).textContent).toContain("hasn't been told you're home");
    expect(p.deps.session.getState().status).toBe("signedOut");
  });

  it("after 'Sign out anyway' nothing is kept or said, even if the session ends on the way out", async () => {
    const p = await phone();
    p.net.home = 503;
    await saveHomeSafe(p.deps.kv, A, PLAN, { ...tapped, homeAt: Date.now() });
    p.draw(<SettingsHome />);
    fireEvent.click(screen.getByTestId("sign-out"));
    const anyway = await screen.findByTestId("sign-out-anyway");
    p.end();
    p.deps.session.invalidateAccess();
    fireEvent.click(anyway);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/tonight"));
    expect(p.data.data["tonightly.night.not-told"]).toBeUndefined();
    expect(screen.queryByTestId("not-told")).toBeNull();
  });

  it("the sign-out question goes away when the crew is told after all", async () => {
    const p = await phone();
    p.net.home = 503;
    await saveHomeSafe(p.deps.kv, A, PLAN, { ...tapped, homeAt: Date.now() });
    p.draw(<SettingsHome />);
    fireEvent.click(screen.getByTestId("sign-out"));
    await screen.findByTestId("crew-not-told");
    await hookedUp();
    p.net.home = 200;
    const { tellCrew } = await import("@/src/features/night/data/homeSafeTell");
    await act(async () => void (await tellCrew(p.deps.api, p.deps.kv, A, PLAN)));
    await waitFor(() => expect(screen.queryByTestId("crew-not-told")).toBeNull());
    expect(p.deps.session.getState().status).toBe("signedIn");
  });

  it("told in the moment before the question starts to listen: the question goes away too", async () => {
    const p = await phone();
    p.net.home = 503;
    const at = Date.now();
    await saveHomeSafe(p.deps.kv, A, PLAN, { ...tapped, homeAt: at });
    p.draw(<SettingsHome />);
    let ran = 0;
    // As another try writes it, and tells whoever listens: nobody does yet.
    gap.before = () => { ran++; p.data.data[nightKeys.homeSafe(A, PLAN)] = JSON.stringify({ ...tapped, homeAt: at, told: true }); };
    fireEvent.click(screen.getByTestId("sign-out"));
    await waitFor(() => expect(ran).toBe(1));
    await waitFor(() => expect(screen.queryByTestId("crew-not-told")).toBeNull());
    expect(p.deps.session.getState().status).toBe("signedIn");
  });

  it.each([["refused", 409, 0], ["too old by now", 503, 1]])("%s: that look leaves the question where it is", async (_n, status, old) => {
    const p = await phone();
    p.net.home = status;
    const at = Date.now();
    await saveHomeSafe(p.deps.kv, A, PLAN, { ...tapped, homeAt: at });
    p.draw(<SettingsHome />);
    let ran = 0;
    gap.before = () => { ran++; if (old) p.data.data[nightKeys.homeSafe(A, PLAN)] = JSON.stringify({ ...tapped, homeAt: at - 48 * 3600_000 }); };
    fireEvent.click(screen.getByTestId("sign-out"));
    await screen.findByTestId("crew-not-told");
    await waitFor(() => expect(ran).toBe(1));
    await hookedUp();
    await hookedUp();
    expect(screen.getByTestId("crew-not-told")).toBeTruthy();
  });

  it("refused by the try before a sign-out: asks first, says why, and does not promise to keep trying", async () => {
    const p = await phone();
    await saveHomeSafe(p.deps.kv, A, PLAN, { ...tapped, homeAt: Date.now() });
    p.net.home = 409;
    p.draw(<SettingsHome />);
    fireEvent.click(screen.getByTestId("sign-out"));
    const ask = await screen.findByTestId("crew-not-told");
    await waitFor(() => expect(ask.textContent).toContain("Your crew wasn't told you're home"));
    expect(ask.textContent).not.toContain("keep trying");
    expect(screen.getByTestId("not-told").textContent).toContain("This plan isn't on right now");
    expect(p.deps.session.getState().status).toBe("signedIn");
  });

  it("signed in again but still no connection: says it is still trying; a refusal is said too", async () => {
    const p = await phone();
    await saveHomeSafe(p.deps.kv, A, PLAN, { ...tapped, homeAt: Date.now() });
    p.end();
    await p.deps.session.refresh();
    p.net.home = 503;
    p.draw();
    await p.signIn();
    await waitFor(() => expect(screen.getByTestId("not-told").textContent).toContain("We'll keep trying"));
    p.net.home = 409;
    const { retryHomeSafe } = await import("@/src/features/night/data/homeSafeTell");
    await act(async () => void (await retryHomeSafe(p.deps.api, p.deps.kv, A)));
    expect(screen.getByTestId("not-told").textContent).toContain("This plan isn't on right now");
    expect(screen.getByTestId("not-told").textContent).not.toContain("keep trying");
  });

  it("too late to send: says the crew was never told", async () => {
    const p = await phone();
    await saveHomeSafe(p.deps.kv, A, PLAN, { ...tapped, homeAt: Date.now() - 13 * 3600_000 });
    p.end();
    await p.deps.session.refresh();
    p.draw();
    expect((await banner()).textContent).toContain("never told");
    await p.signIn();
    expect((await banner()).textContent).toContain("never told");
    expect(p.net.sent).toBe(0);
  });

  it("a tap made while the session was ending is kept", async () => {
    const p = await phone();
    p.draw();
    p.end();
    await act(async () => void (await p.deps.session.refresh()));
    // The phone's store already refuses this account's saves.
    await saveHomeSafe(p.deps.kv, A, PLAN, { ...tapped, homeAt: Date.now() });
    await act(async () => void (await keepLateTap(p.deps.kv, A, PLAN, Date.now())));
    expect((await banner()).textContent).toContain("hasn't been told you're home");
  });

  it("a set check is said to be off", async () => {
    const p = await phone();
    await saveHomeSafe(p.deps.kv, A, PLAN, { on: true, at: Date.now() + 3600_000, homeAt: null, snoozedAt: null, told: false });
    p.end();
    await p.deps.session.refresh();
    p.draw();
    expect((await banner()).textContent).toMatch(/You were signed out.*check is off/);
  });
});
