/**
 * The shell on kit v2 (pdes03, ported from plskin's reskin test).
 *   1. No `shell/ui.tsx`, and nothing imports it.
 *   2. The kit-only scan (kitScan.ts) covers src/shell, catches each rule (off-scale spacing included), and is clean.
 *   3. Every shell part renders in light and dark, and the two differ only in colour (a snapshot per part per theme).
 *   4. Error, not found and offline say the agreed words, and their buttons call their handlers.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import type { ReactNode } from "react";
import { Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppTheme } from "../AppTheme";
import { ConsentCard } from "../ConsentCard";
import { ERROR_SCREEN, ErrorScreen } from "../ErrorBoundary";
import { NOT_FOUND, NotFoundScreen } from "../NotFound";
import { OfflineBanner } from "../OfflineBanner";
import { Screen } from "../Screen";
import { StubScreen } from "../StubScreen";
import { SHELL_EXCEPTIONS, SPACING_SCALE, scanFolders, scanSource, scannedFiles } from "./kitScan";
import { router } from "./setup";

const SRC = join(__dirname, "..", "..");
const APP = join(SRC, "..", "app");
const metrics = { frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
type Theme = "light" | "dark";
const wrap = (ui: ReactNode, theme: Theme) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <AppTheme theme={theme} fonts="system">{ui}</AppTheme>
  </SafeAreaProvider>
);
afterEach(() => cleanup());

/* ---------- 1. no shell/ui.tsx ---------- */

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === "node_modules" ? [] : files(p);
    return /\.tsx?$/.test(n) ? [p] : [];
  });
}

describe("the shell's own stand-in kit is gone", () => {
  it("src/shell/ui.tsx does not exist and no file imports it", () => {
    expect(existsSync(join(SRC, "shell", "ui.tsx"))).toBe(false);
    const target = join(SRC, "shell", "ui");
    const importers = [...files(SRC), ...files(APP)]
      .filter((p) => [...readFileSync(p, "utf8").matchAll(/from\s+["']([^"']+)["']/g)].some(([, spec]) =>
        spec === "@/src/shell/ui" || (spec!.startsWith(".") && resolve(dirname(p), spec!) === target)))
      .map((p) => relative(SRC, p));
    expect(importers).toEqual([]);
  });
});

/* ---------- 2. the kit-only scan ---------- */

describe("the kit-only scan", () => {
  it("is a helper: importing it defines no tests", () => {
    const src = readFileSync(join(__dirname, "kitScan.ts"), "utf8");
    expect(src).not.toMatch(/from\s+["']vitest["']/);
    expect(src).not.toMatch(/^\s*(describe|it|test)(\.each)?\(/m);
  });

  it("covers every file in src/shell outside the tests", () => {
    const scanned = scannedFiles(["shell"], SRC);
    for (const must of ["shell/Screen.tsx", "shell/TabsLayout.tsx", "shell/RootLayout.tsx", "shell/ErrorBoundary.tsx", "shell/NotFound.tsx",
      "shell/OfflineBanner.tsx", "shell/ConsentCard.tsx", "shell/StubScreen.tsx", "shell/AppTheme.tsx", "shell/DevKit.tsx", "shell/optimistic.ts", "shell/frame.tsx"]) {
      expect(scanned).toContain(must);
    }
    expect(scanned.some((f) => f.includes("__tests__"))).toBe(false);
  });

  it.each([
    ["paddingHorizontal: 9", "spacing"],
    ["gap: 6", "spacing"],
    ["marginTop: 1", "spacing"],
    ["style={{ padding: 18, margin: 8 }}", "spacing"],
    ["marginBottom: -6", "spacing"],
    ["color: \"#2457F5\"", "hex"],
    ["backgroundColor: 'rgba(0,0,0,0.4)'", "hex"],
    ["fontSize: 15", "font"],
    ["lineHeight: 20", "font"],
    ["borderRadius: 14", "radius"],
    ["borderTopLeftRadius: 8", "radius"],
    ["import { Button } from \"@tonightly/ui-native\";", "v1-import"],
  ])("flags %s as %s", (line, rule) => {
    expect(scanSource(line).map((f) => f.rule)).toContain(rule);
  });

  it.each([
    ...SPACING_SCALE.map((n) => `padding: ${n}`),
    "marginTop: -8",
    "gap: space[3]",
    "paddingBottom: insets.bottom + space[6]",
    "borderRadius: tokens.radius.lg",
    "import { Button } from \"@tonightly/ui-native/v2\";",
    "// paddingHorizontal: 9 in a comment",
    "/* gap: 6 */",
    "const url = \"https://example.test/#abc\";",
  ])("lets %s pass", (line) => {
    expect(scanSource(line)).toEqual([]);
  });

  it("finds nothing in src/shell but the named exceptions, each with its reason", () => {
    const found = scanFolders(["shell"], { root: SRC, exceptions: SHELL_EXCEPTIONS });
    expect(found.map((f) => `${f.file}:${f.line} ${f.rule}: ${f.text}`)).toEqual([]);
    for (const [file, e] of Object.entries(SHELL_EXCEPTIONS)) {
      expect(existsSync(join(SRC, file))).toBe(true);
      expect(e.reason.length).toBeGreaterThan(20);
    }
  });

  it("the Plans tab's route file is clean too", () => {
    expect(scanSource(readFileSync(join(APP, "(tabs)", "plans.tsx"), "utf8"))).toEqual([]);
    expect(scanSource(readFileSync(join(APP, "+html.tsx"), "utf8"))).toEqual([]);
  });
});

/* ---------- 3. light and dark ---------- */

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

/** One line per element that says something: role, test ID, spoken name, text and the colours it paints with. */
function describePage(root: HTMLElement): string {
  const out: string[] = [];
  const walk = (el: Element, depth: number) => {
    const html = el as HTMLElement;
    const own = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent?.trim()).filter(Boolean).join(" ");
    const bits = [
      el.getAttribute("role") ? `role=${el.getAttribute("role")}` : "",
      el.getAttribute("data-testid") ? `id=${el.getAttribute("data-testid")}` : "",
      el.getAttribute("aria-label") ? `name="${el.getAttribute("aria-label")}"` : "",
      html.style?.backgroundColor ? `bg=${html.style.backgroundColor.replace(/\s+/g, "")}` : "",
      html.style?.color ? `ink=${html.style.color.replace(/\s+/g, "")}` : "",
      own ? `"${own}"` : "",
    ].filter(Boolean);
    const spoken = bits.length > 0;
    if (spoken) out.push(`${"  ".repeat(Math.min(depth, 12))}${bits.join(" ")}`.replace(UUID, "<id>"));
    for (const child of Array.from(el.children)) walk(child, spoken ? depth + 1 : depth);
  };
  walk(root, 0);
  return out.join("\n");
}

const WORDS = { type: "location", title: "Use your location?", body: "Plansy shows what's near you.", yes: "Allow", no: "Not now", ifNo: "You can pick an area by hand." } as const;
const SAVED = new Date(2026, 11, 4, 18, 12);

const PARTS: Array<{ name: string; element: () => ReactNode }> = [
  { name: "Not found", element: () => <NotFoundScreen /> },
  { name: "Error", element: () => <ErrorScreen onTryAgain={() => undefined} onToday={() => undefined} /> },
  { name: "Offline (saved time)", element: () => <OfflineBanner offline savedAt={SAVED} onRetry={() => undefined} /> },
  { name: "Offline (no saved time)", element: () => <OfflineBanner offline onRetry={() => undefined} /> },
  { name: "Consent (asking)", element: () => <ConsentCard words={WORDS as never} icon="map-pin" answer={null} onAnswer={() => undefined} /> },
  { name: "Consent (answered)", element: () => <ConsentCard words={WORDS as never} icon="device-mobile" answer onAnswer={() => undefined} /> },
  { name: "Stub", element: () => <StubScreen title="Plans" owner="made-up owner" body="Coming soon" back /> },
  {
    name: "Screen with header",
    element: () => (
      <Screen header={{ title: "Plans", right: [{ icon: "plus", label: "New plan", onPress: () => undefined }, { icon: "magnifying-glass", label: "Search", onPress: () => undefined }] }}>
        <Text>Body</Text>
      </Screen>
    ),
  },
];

describe("each shell part renders in light and dark", () => {
  for (const p of PARTS) {
    it(`${p.name}: a snapshot in each theme, and the two differ only in colour`, () => {
      const pages: Record<string, string> = {};
      for (const theme of ["light", "dark"] as const) {
        const { container } = render(wrap(p.element(), theme));
        pages[theme] = describePage(container);
        expect(pages[theme]).toMatchSnapshot(theme);
        cleanup();
      }
      expect(pages.light).not.toBe(pages.dark);
      const words = (t: string) => t.split("\n").map((l) => l.replace(/(^|\s)(bg|ink)=[^ ]+/g, "").trimEnd());
      expect(words(pages.light!)).toEqual(words(pages.dark!));
    });
  }
});

/* ---------- 4. words and handlers ---------- */

describe("error, not found and offline", () => {
  it("the error screen says the agreed words; Try again and Go to Today call their handlers", () => {
    const tryAgain = vi.fn();
    const today = vi.fn();
    render(wrap(<ErrorScreen onTryAgain={tryAgain} onToday={today} />, "light"));
    expect(screen.getByText("Something went wrong on this screen.")).toBeTruthy();
    expect(screen.getByText("Your plans and votes are safe.")).toBeTruthy();
    expect(ERROR_SCREEN.actions[0]).toBe("Try again");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(tryAgain).toHaveBeenCalledTimes(1);
    expect(today).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Go to Today" }));
    expect(today).toHaveBeenCalledTimes(1);
  });

  it("not found says the agreed words and Go to Today opens the Today tab's route", () => {
    router.replace.mockClear();
    render(wrap(<NotFoundScreen />, "dark"));
    expect(screen.getByText("We can't find that page.")).toBeTruthy();
    expect(screen.getByText("It may have moved or been removed.")).toBeTruthy();
    expect(NOT_FOUND.action).toBe("Go to Today");
    fireEvent.click(screen.getByRole("button", { name: "Go to Today" }));
    expect(router.replace).toHaveBeenCalledWith("/tonight");
  });

  it("offline names the saved time, leaves it out when there is none, and Retry calls its handler", () => {
    const retry = vi.fn();
    render(wrap(<OfflineBanner offline savedAt={SAVED} onRetry={retry} />, "light"));
    expect(screen.getByTestId("offline-banner").textContent).toContain("You're offline. Showing what was saved at 6:12pm.");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(retry).toHaveBeenCalledTimes(1);
    cleanup();
    render(wrap(<OfflineBanner offline onRetry={retry} />, "light"));
    expect(screen.getByTestId("offline-banner").textContent).toContain("You're offline. Showing what was saved.");
    expect(screen.getByTestId("offline-banner").textContent).not.toMatch(/\d:\d\d/);
  });

  it("consent: Yes and No keep their test IDs and equal weight", () => {
    const answer = vi.fn();
    render(wrap(<ConsentCard words={WORDS as never} icon="map-pin" answer={null} onAnswer={answer} />, "light"));
    const yes = screen.getByTestId("consent-location-yes");
    const no = screen.getByTestId("consent-location-no");
    expect(yes.getAttribute("style")).toBe(no.getAttribute("style"));
    fireEvent.click(no);
    expect(answer).toHaveBeenLastCalledWith(false);
    fireEvent.click(yes);
    expect(answer).toHaveBeenLastCalledWith(true);
  });
});
