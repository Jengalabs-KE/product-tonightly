/**
 * Premium feel, group P8, the Ask half: M3-17 (every tap shows), M8-08 (new turns fade and rise, the header cross-fades
 * in a box of one height) and M9-08 (a skeleton holds the answer's place, no spinner).
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { MOTION } from "@tonightly/ui-native/v2";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import type { ReactNode } from "react";
import { Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeClient, sessionClient } from "@/src/shell/api";
import { AppTheme } from "@/src/shell/AppTheme";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { fakeApi } from "@/src/shell/__tests__/fakeApi";
import type { AskOption } from "../model/contract";
import { EMPTY_THREAD, threadReducer, type Turn } from "../model/thread";
import type { PosterPort } from "../poster/posterPort";

process.env.EXPO_PUBLIC_TILLY_FAST = "1";
process.env.EXPO_PUBLIC_TILLY = "fixture";

const params: Record<string, string | undefined> = {};
vi.mock("expo-router", async () => {
  const s = await import("@/src/shell/__tests__/setup");
  return { router: s.router, useRouter: () => s.router, useLocalSearchParams: () => params, usePathname: () => "/ask", useFocusEffect: () => undefined, Redirect: () => null };
});
vi.mock("../voice/recorder", () => ({ useRecorder: () => ({ available: false, requestPermission: async () => false, start: async () => undefined, stop: async () => null, cancel: async () => undefined, discard: () => undefined }) }));
// The real Appear, marked with how far it rises, so a test can see what arrives with what motion.
vi.mock("@/src/ui/motion", async (load) => {
  const real = await load<typeof import("@/src/ui/motion")>();
  return { ...real, Appear: (p: Parameters<typeof real.Appear>[0]) => <div data-appear={p.rise ?? "turn"}><real.Appear {...p} /></div> };
});

const { AskScreen } = await import("../AskScreen");
const { CrossFade } = await import("../components/CrossFade");
const { TurnView } = await import("../components/TurnView");
const { PosterSheet } = await import("../poster/PosterSheet");
const { LinkCard } = await import("../anywhere/shared/LinkCard");
const { PosterCard } = await import("../anywhere/shared/PosterCard");

const PHONE = { frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const frame = (ui: ReactNode) => (
  <SafeAreaProvider initialMetrics={PHONE}><AppTheme theme="light" fonts="system">{ui}</AppTheme></SafeAreaProvider>
);
const never = <T,>() => new Promise<T>(() => undefined);
const spinners = () => screen.queryAllByRole("progressbar");

async function app() {
  const api = fakeApi();
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  const analytics = createAnalytics({ platform: "ios", transport: memoryTransport(), strict: true });
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  return (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={PHONE}>
      <AppTheme theme="light" fonts="system"><ShellProvider deps={deps}>{ui}</ShellProvider></AppTheme>
    </SafeAreaProvider>
  );
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  for (const k of Object.keys(params)) delete params[k];
});

/* ---------------- M3-17 ---------------- */

describe("M3-17: everything tappable uses the shared press", () => {
  it("no screen in Ask or onboarding draws React Native's own Pressable, which shows nothing", () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? (e.name === "__tests__" ? [] : files(join(dir, e.name))) : e.name.endsWith(".tsx") ? [join(dir, e.name)] : []);
    const own = /import \{[^}]*\bPressable\b(?! as)[^}]*\} from "react-native"/;
    const found = ["src/features/ask", "src/features/onboarding"].flatMap((d) => files(resolve(process.cwd(), d)))
      .filter((f) => own.test(readFileSync(f, "utf8")))
      .map((f) => f.split("features/")[1]);
    // v3.tsx keeps it for the box behind the six code cells: it only puts the cursor in the field.
    expect(found).toEqual(["onboarding/v3.tsx"]);
  });
});

/* ---------------- M9-08 ---------------- */

const turn = (o: Partial<Turn> = {}): Turn => ({ id: "t1", text: "Dinner", mode: "text", status: "streaming", understood: [], searching: null, usedWeb: false, options: [], ...o });
const option: AskOption = {
  refId: "r1", origin: "database", level: 1, kind: "place", title: "Made-up Terrace", category: "restaurant", why: "Open late", trust: "verified",
  sources: [], cautions: [], actions: [], freshness: { checkedAt: "2026-12-04T11:05:00.000Z", label: "checked today" },
} as unknown as AskOption;
const handlers = { saved: new Set<string>(), onOpen: vi.fn(), onOpenIn: vi.fn(), onFollowUp: vi.fn(), onFeedback: vi.fn(), onPlanAll: vi.fn(), onRetry: vi.fn(), onNav: vi.fn(), onLink: vi.fn() };
const view = (t: Turn, o: { first?: boolean; chat?: boolean } = {}) => frame(<TurnView turn={t} first={o.first ?? true} chat={o.chat ?? false} now={0} latest h={handlers} />);

describe("M9-08: a skeleton holds the answer's place, no spinner", () => {
  it("on a results page, thinking and searching both hold the big card", () => {
    const { rerender } = render(view(turn()));
    expect(screen.getByTestId("thinking").textContent).toBe("Tilly is thinking…");
    expect(screen.getByTestId("option-skeleton-pick")).toBeTruthy();
    expect(spinners()).toHaveLength(0);
    rerender(view(turn({ searching: { step: "ours" } })));
    expect(screen.getByTestId("searching-ours")).toBeTruthy();
    expect(screen.getByTestId("option-skeleton-pick")).toBeTruthy();
    expect(spinners()).toHaveLength(0);
  });

  it("in a chat it holds a row, and the first card takes its place with a fade that does not move", () => {
    const { rerender } = render(view(turn(), { first: false, chat: true }));
    expect(screen.getByTestId("option-skeleton-row")).toBeTruthy();
    rerender(view(turn({ searching: { step: "web" }, options: [option] }), { first: false, chat: true }));
    expect(screen.queryByTestId("option-skeleton-row")).toBeNull();
    expect(screen.getByTestId("option-r1").closest("[data-appear]")?.getAttribute("data-appear")).toBe("0");
  });

  it("a failed or stopped turn holds nothing", () => {
    render(view(turn({ status: "failed", failure: "offline" })));
    expect(screen.queryByTestId("option-skeleton-pick")).toBeNull();
  });

  it("a link being read holds its answer's place", () => {
    render(frame(<LinkCard url="https://www.lantern-house.example/menu" reader={{ read: () => never() }} onScreenshot={vi.fn()} />));
    expect(screen.getByTestId("link-reading").textContent).toBe("Reading this page…");
    expect(screen.getByTestId("link-skeleton")).toBeTruthy();
    expect(spinners()).toHaveLength(0);
  });

  it("a poster being read holds the form's place, in the Tilly sheet and in the Ask sheet", async () => {
    const port = { mode: "fixture", readPoster: () => never(), readText: () => never(), confirm: () => never() } as unknown as PosterPort;
    const image = { uri: "blob:poster", mimeType: "image/png" as const, bytes: 1200, name: "made-up.png" };
    render(frame(<PosterCard image={image} port={port} signedIn onSignIn={vi.fn()} onPickAgain={vi.fn()} />));
    expect(screen.getByTestId("poster-reading").textContent).toBe("Reading the poster…");
    expect(screen.getByTestId("poster-skeleton")).toBeTruthy();
    expect(spinners()).toHaveLength(0);
    cleanup();

    render(frame(<PosterSheet open onClose={vi.fn()} port={port} signedIn onSignIn={vi.fn()} />));
    fireEvent.click(screen.getByTestId("poster-paste-open"));
    fireEvent.change(screen.getAllByTestId("poster-paste").at(-1)!, { target: { value: "Made-up breakfast, next Tuesday" } });
    await act(async () => {
      fireEvent.click(screen.getByTestId("poster-read"));
    });
    expect(screen.getByText("Tilly is reading it…")).toBeTruthy();
    expect(screen.getByTestId("poster-skeleton")).toBeTruthy();
    expect(spinners()).toHaveLength(0);
  });
});

/* ---------------- M8-08 ---------------- */

describe("M8-08: turns arrive and the header cross-fades", () => {
  const layers = { a: <Text>first shape</Text>, b: <Text>second shape</Text> };

  it("CrossFade shows one shape at rest; during a swap the old one stays on top, hidden from readers, then goes", () => {
    vi.useFakeTimers();
    const { rerender } = render(<CrossFade show="a" layers={layers} />);
    expect(screen.getByText("first shape")).toBeTruthy();
    expect(screen.queryByText("second shape")).toBeNull();
    rerender(<CrossFade show="b" layers={layers} />);
    expect(screen.getByText("second shape")).toBeTruthy();
    expect(screen.getByText("first shape").closest("[aria-hidden]")).toBeTruthy();
    expect(screen.getByText("second shape").closest("[aria-hidden]")).toBeNull();
    act(() => void vi.advanceTimersByTime(MOTION.state));
    expect(screen.queryByText("first shape")).toBeNull();
    expect(screen.getByText("second shape")).toBeTruthy();
  });

  it("CrossFade copes with a swap back before the first one ends", () => {
    vi.useFakeTimers();
    const { rerender } = render(<CrossFade show="a" layers={layers} />);
    rerender(<CrossFade show="b" layers={layers} />);
    rerender(<CrossFade show="a" layers={layers} />);
    act(() => void vi.advanceTimersByTime(MOTION.state));
    expect(screen.getByText("first shape").closest("[aria-hidden]")).toBeNull();
    expect(screen.queryByText("second shape")).toBeNull();
  });

  it("opened with a question, the header holds it from the first frame: nothing swaps as the screen arrives", async () => {
    params.q = "Live music tonight under 1,500";
    const wrap = await app();
    render(wrap(<AskScreen />));
    expect(screen.getByTestId("ask-question").textContent).toContain("Live music tonight under 1,500");
    expect(screen.queryByText("Your going-out concierge")).toBeNull();
  });

  it("on the Ask screen each turn arrives with the rise, and the header goes question, then Tilly", async () => {
    params.q = "Rooftop for 6 on Friday, halal, under 2k";
    const wrap = await app();
    render(wrap(<AskScreen />));
    const first = await screen.findByTestId("turn-done");
    expect(first.closest('[data-appear="turn"]')).toBeTruthy();
    expect(screen.getByTestId("ask-question")).toBeTruthy();

    fireEvent.change(screen.getByTestId("ask-input"), { target: { value: "Something cheaper" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask Tilly" }));
    await waitFor(() => expect(screen.queryByTestId("ask-question")).toBeNull());
    expect(screen.getByText("Your going-out concierge")).toBeTruthy();
    expect(document.querySelectorAll('[data-appear="turn"]')).toHaveLength(2);
  });
});

describe("the quiet lines under a list", () => {
  const lines = ["18 and over. If you've been drinking, get a ride home. Use a made-up ride app, a taxi, or a lift.", "Allergic to something? Tell the place before you order."];
  const many = Array.from({ length: 9 }, (_, i) => ({ ...option, refId: `r${i}`, title: `Made-up Terrace ${i}` }));
  it.each([["a results page", { first: true }], ["a chat, with the rest behind Show more", { first: false, chat: true }]])("stand once, whole, after the last card: %s", (_n, o) => {
    render(view(turn({ status: "done", options: many, goodToKnow: lines, answer: { kind: "options", runId: "r", levelReached: 1, cached: false, intro: "Here.", options: many, notes: [], goodToKnow: lines, feedback: "Wrong?", followUps: [] } }), o));
    const cards = screen.getAllByText(/^Made-up Terrace/);
    for (const l of lines) {
      const el = screen.getByText(l);
      expect(cards.at(-1)!.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      // No limit on its lines, so large letters or a small screen make it longer, never shorter.
      const css = getComputedStyle(el);
      expect(css.getPropertyValue("-webkit-line-clamp")).toBe("");
      expect([css.whiteSpace, css.textOverflow, css.overflow, css.maxHeight].join(" ")).not.toMatch(/nowrap|ellipsis|hidden/);
    }
  });
  it.each([["a results page", { first: true }], ["a chat", { first: false, chat: true }]])("stand once with no card at all: %s", (_n, o) => {
    const ride = ["If you've been drinking, get a ride home. Use a made-up ride app, a taxi, or a lift."];
    render(view(turn({ status: "done", options: [], goodToKnow: ride, answer: { kind: "no_results", runId: "r", levelReached: 1, cached: false, message: "Nothing on our list yet.", closest: [], notes: [], goodToKnow: ride, offerAlert: true, feedback: "Wrong?", followUps: [] } }), o));
    expect(screen.getAllByText(ride[0]!)).toHaveLength(1);
  });
  it("stay when the answer is cut short, and come from the early cards", () => {
    let t = threadReducer(EMPTY_THREAD, { type: "start", id: "t1", text: "bar", mode: "text" });
    t = threadReducer(t, { type: "event", id: "t1", event: { type: "options", level: 1, options: [{ ...option, category: "drinks" }], goodToKnow: lines } });
    t = threadReducer(t, { type: "stop", id: "t1" });
    render(view(t.turns[0]!));
    expect(screen.getByText(lines[0]!)).toBeTruthy();
  });
});

describe("the number to call", () => {
  const said = (message: string) => turn({ status: "done", options: [], answer: { kind: "off_topic", runId: "r", levelReached: 0, cached: false, message } });
  it.each([["a results page", { first: true }], ["a chat", { first: false, chat: true }]])("stands alone, with no other question under it: %s", (_n, o) => {
    render(view(said("Call 999 or 112 now if anyone is hurt."), o));
    expect(screen.getByText(/^Call 999/)).toBeTruthy();
    expect(screen.queryByText(/^Dinner for 6/)).toBeNull();
  });
  it("other words without cards keep their questions", () => {
    render(view(said("I help with going out.")));
    expect(screen.getByText(/^Dinner for 6/)).toBeTruthy();
  });
});
