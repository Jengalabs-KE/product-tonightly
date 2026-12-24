// pt5: the testers' feedback button on the phone. Made-up person; nothing is sent anywhere real.
import { FEEDBACK_PICTURE_SCREENS, FEEDBACK_SCREENS } from "@tonightly/contracts";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppTheme } from "@/src/shell/AppTheme";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";

const at = vi.hoisted(() => ({ path: "/tonight" }));
vi.mock("expo-router", () => ({ usePathname: () => at.path }));
const pick = vi.hoisted(() => vi.fn(async (): Promise<string | null> => "AAAA"));
vi.mock("../picture", () => ({ pickPicture: pick }));

const { FeedbackButton } = await import("../FeedbackButton");
const { feedbackScreen } = await import("../screen");
const { APP_VERSION } = await import("@/src/shell/config");

afterEach(() => {
  cleanup();
  at.path = "/tonight";
  pick.mockClear();
});

function show(user: Record<string, unknown> | null) {
  const call = vi.fn(async () => ({ received: true, repeat: false }));
  const state = user ? { status: "signedIn", user, isNewAccount: false } : { status: "signedOut" };
  const deps = {
    api: { call }, session: { subscribe: () => () => undefined, getState: () => state },
    analytics: { track: vi.fn() },
  } as unknown as ShellDeps;
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <AppTheme theme="light" fonts="system">
        <ShellProvider deps={deps}>
          <FeedbackButton />
        </ShellProvider>
      </AppTheme>
    </SafeAreaProvider>,
  );
  return call;
}
const tap = async (el: Element) => act(async () => void fireEvent.click(el));
const words = (value: string) => fireEvent.change(screen.getByTestId("feedback-words"), { target: { value } });

describe("who sees the button", () => {
  it("nobody who is not a tester", () => {
    for (const user of [null, { id: "1", kind: "member" }, { id: "1", kind: "member", tester: false }]) {
      show(user);
      expect(screen.queryByTestId("feedback-open")).toBeNull();
      cleanup();
    }
  });

  it("a tester does, on every main screen, and not during sign-up", () => {
    for (const path of ["/tonight", "/explore", "/plans", "/activity", "/me", "/plan/abc/vote", "/place/abc"]) {
      at.path = path;
      show({ id: "1", tester: true });
      expect(screen.queryByTestId("feedback-open"), path).not.toBeNull();
      cleanup();
    }
    at.path = "/code";
    show({ id: "1", tester: true });
    expect(screen.queryByTestId("feedback-open")).toBeNull();
  });
});

describe("sending", () => {
  it("shows the screen and version first, and sends the words and mood with them", async () => {
    at.path = "/plan/abc/vote";
    const call = show({ id: "1", tester: true });
    await tap(screen.getByTestId("feedback-open"));
    expect(screen.getByText(/We add the screen \(Voting\) and the app version \(web /)).toBeTruthy();
    expect(screen.getByText(/Only the Plansy team reads it\. We keep it for up to 3 years\. If you delete your account, it goes too\./)).toBeTruthy();
    words("  The vote did not stick ");
    await tap(screen.getByText("Not good"));
    await tap(screen.getByTestId("feedback-send"));
    expect(call).toHaveBeenCalledWith("sendFeedback", { body: { screen: "plan/vote", platform: "web", version: APP_VERSION, words: "The vote did not stick", mood: "bad" } });
    expect(screen.getByText("Thanks. The Plansy team reads every one.")).toBeTruthy();
    expect(pick).not.toHaveBeenCalled();
  });

  it("adds a picture only when asked, shows it, and can take it off again", async () => {
    at.path = "/thing/abc";
    const call = show({ id: "1", tester: true });
    await tap(screen.getByTestId("feedback-open"));
    await tap(screen.getByTestId("feedback-picture"));
    await screen.findByLabelText("The picture you chose to send");
    await tap(screen.getByText("Remove the picture"));
    words("No picture after all");
    await tap(screen.getByTestId("feedback-send"));
    expect((call.mock.calls[0] as unknown[])[1]).not.toHaveProperty("body.picture");
  });

  it("sends the picture that was shown", async () => {
    at.path = "/thing/abc";
    const call = show({ id: "1", tester: true });
    await tap(screen.getByTestId("feedback-open"));
    await tap(screen.getByTestId("feedback-picture"));
    await screen.findByLabelText("The picture you chose to send");
    words("See this");
    await tap(screen.getByTestId("feedback-send"));
    expect((call.mock.calls[0] as unknown[])[1]).toHaveProperty("body.picture", "AAAA");
  });

  it("offers no picture where another person's number, address, debt, name or whereabouts can show", async () => {
    for (const path of ["/plan/abc/square-up", "/party/abc", "/parties", "/plan/abc/home-safe", "/plan/abc", "/plan/abc/booking", "/tonight", "/explore", "/place/abc", "/event/abc", "/u1/events/abc", "/activity", "/me", "/settings", "/a-new-screen"]) {
      at.path = path;
      show({ id: "1", tester: true });
      await tap(screen.getByTestId("feedback-open"));
      expect(screen.queryByTestId("feedback-picture"), path).toBeNull();
      cleanup();
    }
  });
});

describe("the screen's name", () => {
  const APP = join(__dirname, "../../../../app");
  const routes = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? routes(join(dir, e.name)) : /^(?![_+]).*\.tsx$/.test(e.name) ? [join(dir, e.name)] : []);
  const address = (file: string) =>
    `/${relative(APP, file).split(sep).join("/")}`.replace(/\.tsx$/, "").replace(/\/\([^)]+\)/g, "").replace(/\/index$/, "").replace(/\[[^\]]+\]/g, "abc123") || "/";

  it("is known for every route but a few, and never holds an id", () => {
    vi.stubEnv("EXPO_PUBLIC_PARTIES", "on"); // off, the party routes are the "not found" page (party/__tests__/off.test.tsx)
    const found = routes(APP).map((f) => [address(f), feedbackScreen(address(f))] as const);
    expect(found.length).toBeGreaterThan(30);
    const other = found.filter(([, s]) => s === "other").map(([a]) => a);
    // The opening screen, the developers' kit, and the source and photo lists of a sample place.
    expect(other.filter((a) => !["/", "/kit", "/u1/sources", "/u1/places/abc123/sources", "/u1/places/abc123/photos"].includes(a))).toEqual([]);
    for (const [, s] of found) expect(Object.keys(FEEDBACK_SCREENS)).toContain(s);
    vi.unstubAllEnvs();
  });

  it("lets a picture be added on these routes and no other", () => {
    const may = routes(APP).map(address).filter((a) => FEEDBACK_PICTURE_SCREENS.includes(feedbackScreen(a)));
    expect(may.sort()).toEqual(["/thing/abc123", "/u1/events", "/u1/trending", "/u1/trending/abc123"]);
  });
});
