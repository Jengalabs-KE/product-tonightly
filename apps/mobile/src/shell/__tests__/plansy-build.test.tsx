// B36: the app is called Plansy wherever a person sees it, the API address comes from the build's
// environment, the Android test build is set up, and deep links keep the scheme the code uses.
import { render, screen } from "@testing-library/react";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FirstOpenScreen } from "@/src/features/onboarding/screens/FirstOpen";
import { ApiCallError } from "@tonightly/contracts";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { messageFor } from "../api";
import { APP_NAME, PlansyWordmark } from "../brand";
import { webUrlFrom, LOCAL_WEB_URL } from "@/src/features/plan/logic/invite";
import { apiUrlFrom, LOCAL_API_URL, LOCAL_PRIVACY_URL, missingReleaseSettings, privacyUrlFrom } from "../config";
import { pathFromLink, safeSystemPath, SCHEME } from "../links";

const ROOT = process.cwd(); // apps/mobile, where the package tests run
const appJson = JSON.parse(readFileSync(join(ROOT, "app.json"), "utf8")) as AppJson;
const easJson = JSON.parse(readFileSync(join(ROOT, "eas.json"), "utf8")) as EasJson;
const OLD = /tonightly/i;

interface AppJson {
  expo: { name: string; description?: string; scheme: string; ios: { bundleIdentifier: string }; android: { package: string; versionCode?: number; blockedPermissions?: string[] }; plugins: (string | [string, Record<string, unknown>])[] };
}
interface EasProfile {
  extends?: string;
  distribution?: string;
  env?: Record<string, string>;
  android?: { buildType?: string };
}
interface EasJson {
  build: Record<string, EasProfile>;
}
const ID = "3f2b8c1e-5d4a-4e6b-9c7d-1a2b3c4d5e6f";

/** App source files people's screens are built from: no tests, dev tools, walk scripts or flows. */
function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (["__tests__", "dev", "e2e", "maestro", "fixture", "node_modules"].includes(name)) continue;
      out.push(...sourceFiles(p));
    } else if (/\.(ts|tsx)$/.test(name) && !/\.test\./.test(name)) out.push(p);
  }
  return out;
}

/** The code with comments removed (line numbers kept), so notes about the rename do not count as screen text. */
function withoutComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, "")).replace(/(^|[\s;{}(),])\/\/.*$/gm, "$1");
}

/** The rename guards (`.replace(/Tonightly/g, "Plansy")`) turn the old name into the new one; they are allowed. */
const GUARD = /\.replace\(\/(?:\\b)?Tonightly(?:\\b)?\/g, "Plansy"\)/g;

describe("the name people see is Plansy", () => {
  it("home screen and store: app.json name and description say Plansy", () => {
    expect(appJson.expo.name).toBe("Plansy");
    expect(appJson.expo.description).toMatch(/Plansy/);
    expect(appJson.expo.description).not.toMatch(OLD);
    expect(APP_NAME).toBe("Plansy");
  });

  it("no screen text, label or message in the app's code still says Tonightly", () => {
    const hits: string[] = [];
    for (const dir of ["src", "app"]) {
      for (const f of sourceFiles(join(ROOT, dir))) {
        withoutComments(readFileSync(f, "utf8"))
          .split("\n")
          .forEach((line, i) => {
            // Code names (storage keys "tonightly.*", the "tonightly" scheme, the @tonightly packages,
            // the API's `tonightly` ratings field) are not shown to people; only the capitalised name is.
            if (/Tonightly/.test(line.replace(GUARD, ""))) hits.push(`${relative(ROOT, f)}:${i + 1}: ${line.trim()}`);
          });
      }
    }
    expect(hits).toEqual([]);
  });

  it("the first-open screen shows the Plansy wordmark and reads Plansy aloud", () => {
    render(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <FirstOpenScreen holdMs={60_000} />
      </SafeAreaProvider>,
    );
    expect(screen.getByTestId("first-open").getAttribute("aria-label")).toBe("Plansy. Tonight, sorted. Tap to start.");
    expect(screen.getByRole("img", { name: "Plansy" })).toBeTruthy();
    expect(screen.queryByRole("img", { name: OLD })).toBeNull();
    expect(document.body.textContent).not.toMatch(OLD);
  });

  it("the wordmark is drawn, with the name only as its label", () => {
    render(<PlansyWordmark height={20} />);
    expect(screen.getByTestId("plansy-wordmark").getAttribute("aria-label")).toBe("Plansy");
  });

  it("the offline message names Plansy", () => {
    expect(messageFor(new ApiCallError(0, "network", "offline"))).toMatch(/^We can't reach Plansy right now/);
  });
});

describe("the API address comes from the build's environment", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("uses EXPO_PUBLIC_API_URL when it is set (staging, a laptop on Wi-Fi)", () => {
    expect(apiUrlFrom("https://staging-api.example.invalid", "android")).toBe("https://staging-api.example.invalid");
    expect(apiUrlFrom("http://192.168.0.10:5185", "ios")).toBe("http://192.168.0.10:5185");
    expect(apiUrlFrom("https://staging-api.example.invalid/v1/", "android")).toBe("https://staging-api.example.invalid/v1");
    expect(apiUrlFrom("  https://staging-api.example.invalid  ", "android")).toBe("https://staging-api.example.invalid");
  });

  it("falls back to the local API when it is unset or blank", () => {
    for (const v of [undefined, "", "   "]) {
      expect(apiUrlFrom(v, "android")).toBe(LOCAL_API_URL);
      expect(apiUrlFrom(v, "ios")).toBe(LOCAL_API_URL);
      expect(apiUrlFrom(v, "web")).toBe("/api");
    }
  });

  it("the app's API_URL is the value in the environment at build time", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_URL", "https://staging-api.example.invalid/");
    vi.resetModules();
    const fresh = await import("../config");
    expect(fresh.API_URL).toBe("https://staging-api.example.invalid");
    expect(fresh.MISSING_RELEASE_SETTINGS).not.toContain("EXPO_PUBLIC_API_URL");
  });

  it("a release build names the settings it is missing, blank counts as missing", () => {
    const ok = { EXPO_PUBLIC_API_URL: "https://a.example.invalid", EXPO_PUBLIC_PRIVACY_URL: "https://example.invalid/privacy", EXPO_PUBLIC_WEB_URL: "https://example.invalid" };
    expect(missingReleaseSettings({})).toEqual(["EXPO_PUBLIC_API_URL", "EXPO_PUBLIC_PRIVACY_URL", "EXPO_PUBLIC_WEB_URL"]);
    expect(missingReleaseSettings({ ...ok, EXPO_PUBLIC_API_URL: " " })).toEqual(["EXPO_PUBLIC_API_URL"]);
    expect(missingReleaseSettings({ ...ok, EXPO_PUBLIC_WEB_URL: undefined })).toEqual(["EXPO_PUBLIC_WEB_URL"]);
    expect(missingReleaseSettings({ ...ok, EXPO_PUBLIC_WEB_URL: "  " })).toEqual(["EXPO_PUBLIC_WEB_URL"]);
    expect(missingReleaseSettings(ok)).toEqual([]);
  });

  it("a blank privacy address falls back to the local one, not an empty link", () => {
    for (const v of [undefined, "", "   "]) expect(privacyUrlFrom(v)).toBe(LOCAL_PRIVACY_URL);
    expect(privacyUrlFrom(" https://example.invalid/privacy ")).toBe("https://example.invalid/privacy");
  });

  it("the README tells testers to set the web address in the Mac and EAS commands", () => {
    const readme = readFileSync(join(ROOT, "README.md"), "utf8");
    expect(readme).toMatch(/EXPO_PUBLIC_WEB_URL=https:\/\/<site> \\/);
    expect(readme).toMatch(/env:create[^\n]*--name EXPO_PUBLIC_WEB_URL/);
  });
});

describe("the Android test build", () => {
  it("has a free EAS preview profile that makes an installable APK, and an AAB variant", () => {
    expect(easJson.build.preview?.android?.buildType).toBe("apk");
    expect(easJson.build.preview?.distribution).toBe("internal");
    expect(easJson.build["preview-aab"]).toMatchObject({ extends: "preview", android: { buildType: "app-bundle" } });
  });

  it("keeps addresses and keys out of the repo: no env values in eas.json", () => {
    for (const profile of Object.values(easJson.build)) expect(profile.env ?? {}).toEqual({});
    expect(JSON.stringify(easJson)).not.toMatch(/https?:\/\/|key|secret|token|password/i);
  });

  it("asks for no permission the app does not use: contacts read only, no camera, no overlay", () => {
    expect(appJson.expo.android.blockedPermissions).toEqual(
      expect.arrayContaining(["android.permission.WRITE_CONTACTS", "android.permission.CAMERA", "android.permission.SYSTEM_ALERT_WINDOW"]),
    );
    const plugin = (name: string) => {
      const e = appJson.expo.plugins.find((x) => (Array.isArray(x) ? x[0] : x) === name);
      return Array.isArray(e) ? e[1] : undefined;
    };
    expect(plugin("expo-contacts")?.contactsPermission).toMatch(/Plansy/);
    expect(plugin("expo-location")).toMatchObject({ isAndroidBackgroundLocationEnabled: false });
    expect(plugin("expo-location")?.locationWhenInUsePermission).toMatch(/while the app is open/);
    expect(plugin("expo-audio")?.microphonePermission).toMatch(/Hold to talk for up to 60 seconds/);
    expect(plugin("expo-image-picker")).toMatchObject({ cameraPermission: false });
    expect(plugin("expo-image-picker")?.microphonePermission).not.toBe(false);
    expect(plugin("expo-audio")).toMatchObject({ enableBackgroundPlayback: false });
    expect(plugin("expo-location")).toMatchObject({ locationAlwaysPermission: false, locationAlwaysAndWhenInUsePermission: false });
    expect(plugin("expo-image-picker")?.photosPermission).toMatch(/Plansy/);
  });

  it("the resolved manifest keeps the microphone, and asks for no background audio or always-on location", () => {
    const root = join(__dirname, "../../..");
    // Resolve app.json the way a build does: every plugin runs, nothing is installed or sent anywhere.
    const out = JSON.parse(execFileSync(join(root, "node_modules/.bin/expo"), ["config", "--type", "introspect", "--json"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })) as { android: { permissions?: string[]; blockedPermissions?: string[] }; ios: { infoPlist: Record<string, unknown> } };
    const perms: string[] = out.android?.permissions ?? [];
    const blocked: string[] = out.android?.blockedPermissions ?? [];
    expect(perms).toContain("android.permission.RECORD_AUDIO");
    expect(blocked).not.toContain("android.permission.RECORD_AUDIO"); // the old setting stripped it
    expect(perms.filter((x) => x.includes("FOREGROUND_SERVICE"))).toEqual([]);
    const plist = out.ios.infoPlist;
    expect(String(plist.NSMicrophoneUsageDescription)).toMatch(/Hold to talk for up to 60 seconds/);
    expect(plist.UIBackgroundModes).toBeUndefined();
    expect(plist.NSLocationAlwaysUsageDescription).toBeUndefined();
    expect(plist.NSLocationAlwaysAndWhenInUseUsageDescription).toBeUndefined();
  });

  it("keeps the Android package and iOS bundle id that sign-in and the stores already use", () => {
    expect(appJson.expo.android.package).toBe("com.jengalabs.plansy");
    expect(appJson.expo.ios.bundleIdentifier).toBe("com.jengalabs.plansy");
    expect(Number.isInteger(appJson.expo.android.versionCode)).toBe(true);
  });
});

describe("invite web link", () => {
  it("blank or spaces fall back to the local site, never a relative link; a slash is trimmed", () => {
    for (const v of [undefined, "", "   "]) expect(webUrlFrom(v)).toBe(LOCAL_WEB_URL);
    expect(webUrlFrom(" https://example.invalid/ ")).toBe("https://example.invalid");
  });
});

describe("deep links still open the app", () => {
  it("the scheme the phone registers is the one the link reader accepts", () => {
    expect(appJson.expo.scheme).toBe(SCHEME);
    expect(SCHEME).toBe("tonightly");
  });

  it("links from notifications and WhatsApp open their screen", () => {
    expect(pathFromLink(`${appJson.expo.scheme}://plan/${ID}/vote`)).toBe(`/plan/${ID}/vote`);
    expect(pathFromLink(`${appJson.expo.scheme}://sign-in`)).toBe("/welcome");
    expect(safeSystemPath(`${appJson.expo.scheme}://place/${ID}`)).toBe(`/place/${ID}`);
    expect(safeSystemPath(`${appJson.expo.scheme}://`)).toBe("/");
  });
});
