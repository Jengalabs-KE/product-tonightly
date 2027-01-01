/**
 * The re-skin of Me, People, settings, Takes, Seen and Activity (plskin-b2).
 *   1. Every screen renders in light and dark, and the two differ (a snapshot per screen per theme).
 *   2. Every tap target is at least 44 points.
 *   3. These screens draw from the kit only: no hand-written colour, type size, radius or spacing.
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActivityScreen } from "../../activity";
import { SettingsPageView } from "../../settings";
import { resetLowData } from "../../settings/lowData";
import { Composer } from "../../takes/Composer";
import { PlaceTakes } from "../../takes/PlaceTakes";
import { PlanTake } from "../../takes/PlanTake";
import { TakeView } from "../../takes/TakeView";
import { TakesFeed } from "../../takes/Feed";
import { SeenFeedScreen } from "../../seen/Feed";
import { CrewsList, UserProfile } from "../People";
import { MeProfile } from "../Profile";
import { FRIEND, MY_TAKE, PLACE, PLAN, TAKE } from "./b17Fake";
import { describePage, words } from "./describePage";
import { b17Harness } from "./harness";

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

type Theme = "light" | "dark";
const THEMES: Theme[] = ["light", "dark"];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetLowData();
});

/* ---------- 1. every screen, light and dark ---------- */

describe("each screen renders in light and dark", () => {
  const SCREENS: Array<{ name: string; signedIn?: boolean; element: () => ReactNode; ready: () => Promise<unknown> }> = [
    { name: "Me", element: () => <MeProfile />, ready: () => screen.findByTestId("me-name") },
    { name: "Me (signed out)", signedIn: false, element: () => <MeProfile />, ready: () => screen.findByText("On this phone only") },
    { name: "Someone else's profile", element: () => <UserProfile userId={FRIEND} />, ready: () => screen.findAllByText("Wanjiru") },
    { name: "Crews", element: () => <CrewsList />, ready: () => screen.findByText("Crews") },
    { name: "Settings", element: () => <SettingsPageView />, ready: () => screen.findByTestId("settings") },
    { name: "Settings: account", element: () => <SettingsPageView page="account" />, ready: () => screen.findByText("First name") },
    { name: "Settings: notifications", element: () => <SettingsPageView page="notifications" />, ready: () => screen.findByTestId("settings-notifications-page") },
    { name: "Settings: who sees what", element: () => <SettingsPageView page="privacy" />, ready: () => screen.findByText("Who sees what") },
    { name: "Settings: permissions", element: () => <SettingsPageView page="permissions" />, ready: () => screen.findByText("Permissions") },
    { name: "Settings: allergies, diet and faith", element: () => <SettingsPageView page="food" />, ready: () => screen.findByText("Allergies, diet and faith") },
    { name: "Settings: appearance", element: () => <SettingsPageView page="appearance" />, ready: () => screen.findByTestId("theme-system") },
    { name: "Settings: privacy and consents", element: () => <SettingsPageView page="consents" />, ready: () => screen.findByTestId("consent-health") },
    { name: "Settings: health facts back on", element: () => <SettingsPageView page="food-on" />, ready: () => screen.findByTestId("food-consent") },
    { name: "Settings: download my data", element: () => <SettingsPageView page="data" />, ready: () => screen.findByTestId("export-download") },
    { name: "Take (someone's)", element: () => <TakeView takeId={TAKE} />, ready: () => screen.findByTestId("take-view") },
    { name: "Take (mine)", element: () => <TakeView takeId={MY_TAKE} />, ready: () => screen.findByTestId("take-view") },
    { name: "Write a Take", element: () => <Composer target={{ kind: "place", id: PLACE }} />, ready: () => screen.findByText("Anyone can see this Take, with your name and photos.") },
    { name: "Place Takes", element: () => <PlaceTakes target={{ kind: "place", id: PLACE }} />, ready: () => screen.findByRole("tab", { name: "People you follow" }).catch(() => screen.findByRole("tablist")) },
    { name: "Take after a plan", element: () => <PlanTake planId={PLAN} />, ready: () => screen.findByText("Anyone can see this Take, with your name and photos.") },
    { name: "Takes feed", element: () => <TakesFeed />, ready: () => screen.findByTestId(`takes-card-${TAKE}`) },
    { name: "Seen", element: () => <SeenFeedScreen />, ready: () => screen.findByTestId("seen") },
    { name: "Activity", element: () => <ActivityScreen />, ready: () => screen.findByTestId("activity") },
  ];

  for (const s of SCREENS) {
    it(`${s.name}: a snapshot in each theme, and the two differ`, async () => {
      const pages: Record<string, string> = {};
      for (const theme of THEMES) {
        const h = await b17Harness({ signedIn: s.signedIn, theme });
        const { container } = render(h.wrap(s.element()));
        await s.ready();
        // Every read is in before the picture, also the list of who you follow. Until that list is in,
        // or if it is refused, a profile offers "Follow back" for somebody you follow already. The wait
        // keeps that out of the picture, so this test does not check it (docs/OPEN-ITEMS.md).
        await h.answered();
        // Let the slower calls land, so both themes are read at the same point.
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

/* ---------- 2. tap targets ---------- */

describe("tap targets are at least 44 points", () => {
  const px = (v: string) => (v.endsWith("px") ? Number.parseFloat(v) : Number.NaN);
  const own = (el: HTMLElement, a: "height" | "width") => {
    const cs = getComputedStyle(el);
    const min = a === "height" ? cs.minHeight : cs.minWidth;
    return Math.max(px(cs[a]) || 0, px(min) || 0);
  };
  const tall = (el: HTMLElement) => Math.max(own(el, "height"), ...Array.from(el.querySelectorAll<HTMLElement>("*")).map((d) => own(d, "height")));
  const TAPPABLE = '[role="button"], [role="tab"], [role="link"], [role="switch"], [role="checkbox"], [role="radio"]';

  const CHECKED: Array<{ name: string; element: () => ReactNode; ready: () => Promise<unknown>; min: number }> = [
    { name: "Me", element: () => <MeProfile />, ready: () => screen.findByTestId("me-name"), min: 4 },
    { name: "Settings", element: () => <SettingsPageView />, ready: () => screen.findByTestId("settings"), min: 8 },
    { name: "Settings: notifications", element: () => <SettingsPageView page="notifications" />, ready: () => screen.findByTestId("settings-notifications-page"), min: 2 },
    { name: "Write a Take", element: () => <Composer target={{ kind: "place", id: PLACE }} />, ready: () => screen.findByText("How was Saffron Yard?"), min: 4 },
    { name: "Seen", element: () => <SeenFeedScreen />, ready: () => screen.findByTestId("seen"), min: 2 },
    { name: "Activity", element: () => <ActivityScreen />, ready: () => screen.findByTestId("activity"), min: 2 },
  ];
  for (const s of CHECKED) {
    it(`${s.name}: buttons, rows, chips, tabs and switches`, async () => {
      const h = await b17Harness();
      const { container } = render(h.wrap(s.element()));
      await s.ready();
      await waitFor(() => expect(container.querySelector('[role="progressbar"]')).toBeNull());
      // A Take's body is one link over its stars, words and tags: tall by what is inside it, which jsdom cannot measure.
      const targets = Array.from(container.querySelectorAll<HTMLElement>(TAPPABLE)).filter((t) => !(t.getAttribute("data-testid") ?? "").startsWith("take-open-"));
      expect(targets.length).toBeGreaterThanOrEqual(s.min);
      const small = targets.filter((t) => tall(t) < 44).map((t) => t.getAttribute("aria-label") ?? t.textContent);
      expect(small).toEqual([]);
    });
  }
});

/* ---------- 3. kit components and tokens only ---------- */

describe("the re-skinned files draw from the kit only", () => {
  const SRC = join(__dirname, "..", "..", "..");
  const FOLDERS = ["features/me", "features/settings", "features/takes", "features/seen", "features/activity", "features/onboarding"];
  function walk(dir: string): string[] {
    return readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      if (statSync(p).isDirectory()) return n === "__tests__" || n === "dev" ? [] : walk(p);
      return /\.tsx$/.test(n) ? [p] : [];
    });
  }
  const files = FOLDERS.flatMap((f) => walk(join(SRC, f)));
  /** `me/kit.tsx` is the one file that applies the kit's own weight steps; it still writes no colour, size or radius. */
  const KIT = join("features", "me", "kit.tsx");
  const others = files.filter((p) => !p.endsWith(KIT));
  const code = (p: string) => readFileSync(p, "utf8").split("\n").map((l) => l.replace(/\/\/.*$/, "")).join("\n");

  it("covers every screen file", () => {
    const names = files.map((f) => relative(SRC, f));
    for (const must of ["features/me/Profile.tsx", "features/me/People.tsx", "features/me/kit.tsx", "features/settings/Home.tsx", "features/settings/Privacy.tsx", "features/takes/Composer.tsx", "features/takes/TakeView.tsx",
      "features/seen/Feed.tsx", "features/activity/index.tsx", "features/onboarding/screens/Welcome.tsx", "features/onboarding/parts.tsx"]) {
      expect(names).toContain(must);
    }
  });

  it("writes no colour of its own", () => {
    const bad = files.filter((p) => /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(code(p))).map((p) => relative(SRC, p));
    expect(bad).toEqual([]);
  });

  it("writes no type size, weight or font of its own", () => {
    const bad = others.filter((p) => /\b(fontSize|fontWeight|fontFamily|lineHeight|letterSpacing)\s*:/.test(code(p))).map((p) => relative(SRC, p));
    expect(bad).toEqual([]);
    expect(/\b(fontSize|fontFamily|lineHeight|letterSpacing)\s*:/.test(code(join(SRC, KIT)))).toBe(false);
  });

  it("writes no radius of its own (tokens only)", () => {
    const bad = files.filter((p) => /\bborder(Top|Bottom)?(Left|Right)?Radius\s*:\s*[\d(]/.test(code(p))).map((p) => relative(SRC, p));
    expect(bad).toEqual([]);
  });

  it("writes no spacing of its own (the kit's space scale only)", () => {
    const bad = files.filter((p) => /\b(margin|padding|gap|rowGap|columnGap)(Top|Bottom|Left|Right|Horizontal|Vertical)?\s*:\s*-?[1-9]/.test(code(p))).map((p) => relative(SRC, p));
    expect(bad).toEqual([]);
  });

  it("uses no old theme role (line, surface, glow, error-strong)", () => {
    const bad = files.filter((p) => /\bc\.(line|surface)\b|\bc\["(glow[a-z-]*|error-strong|error-soft|warning-soft|on-success|on-accent)"\]/.test(code(p))).map((p) => relative(SRC, p));
    expect(bad).toEqual([]);
  });

  it("imports no old kit component (v1) for drawing", () => {
    // The logo is the Plansy one from `shell/brand`; the old Tonightly Mark and Wordmark are not drawn by these screens.
    const bad = files.filter((p) => /from "@tonightly\/ui-native"/.test(code(p))).map((p) => relative(SRC, p));
    expect(bad).toEqual([]);
  });
});
