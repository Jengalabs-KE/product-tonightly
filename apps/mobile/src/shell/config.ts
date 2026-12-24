import Constants from "expo-constants";
import { Platform } from "react-native";

export type AppPlatform = "ios" | "android" | "web";

export const PLATFORM: AppPlatform = Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : "web";

/** The local API for a simulator or emulator on this machine (apps/api, port 5185). */
export const LOCAL_API_URL = "http://127.0.0.1:5185";

/**
 * The API's address for a build, from EXPO_PUBLIC_API_URL (read at build time; never a secret).
 * Staging, a laptop on the same Wi-Fi or a tunnel: set the variable when you build (README,
 * "Android test build"). Unset or blank: the local API for a simulator on this machine, and "/api"
 * on the web, where the preview server (port 5181) serves the app and the API from one address.
 * A trailing slash is dropped so paths join cleanly.
 */
export function apiUrlFrom(value: string | undefined, platform: AppPlatform): string {
  const v = value?.trim();
  if (v) return v.replace(/\/+$/, "") || "/";
  return platform === "web" ? "/api" : LOCAL_API_URL;
}

// Read with the full name so Expo inlines it at build time.
export const API_URL = apiUrlFrom(process.env.EXPO_PUBLIC_API_URL, PLATFORM);

export const APP_VERSION: string = Constants.expoConfig?.version ?? "0.0.0";

/** Analytics can be switched off for a build (store review, tests). */
export const ANALYTICS_ON = process.env.EXPO_PUBLIC_ANALYTICS !== "off";

/**
 * The app's privacy notice (docs/legal/01): the landing site's /privacy/app/, or the web app's /privacy. Set per
 * build. Null when unset or blank: a phone has no address of its own to fall back to, and the screens say so.
 */
export function privacyUrlFrom(value: string | undefined): string | null {
  return value?.trim() || null;
}
export const PRIVACY_URL = privacyUrlFrom(process.env.EXPO_PUBLIC_PRIVACY_URL);

/** The version of the terms of use people accept (docs/legal/02 carries `[TOU-1]`). Change it with the terms. */
export const TERMS_VERSION = "TOU-1";
/**
 * The terms of use page: the same site as the privacy notice, path /terms. No separate build setting.
 * (Plain text matching, not `new URL`, so it behaves the same on every phone.)
 */
export function termsUrlFrom(privacyUrl: string | null): string | null {
  const origin = /^https?:\/\/[^/?#\s]+/i.exec(privacyUrl?.trim() ?? "")?.[0];
  return origin ? `${origin}/terms` : null;
}
export const TERMS_URL = termsUrlFrom(PRIVACY_URL);

/**
 * Settings a release build must have (B36 sets them per build profile). Without them the app would
 * talk to this computer's localhost. Listed by RootLayout in release builds, never silently ignored.
 */
export function missingReleaseSettings(env: { EXPO_PUBLIC_API_URL?: string; EXPO_PUBLIC_PRIVACY_URL?: string; EXPO_PUBLIC_WEB_URL?: string }): string[] {
  return [
    ...(env.EXPO_PUBLIC_API_URL?.trim() ? [] : ["EXPO_PUBLIC_API_URL"]),
    ...(env.EXPO_PUBLIC_PRIVACY_URL?.trim() ? [] : ["EXPO_PUBLIC_PRIVACY_URL"]),
    ...(env.EXPO_PUBLIC_WEB_URL?.trim() ? [] : ["EXPO_PUBLIC_WEB_URL"]),
  ];
}
export const MISSING_RELEASE_SETTINGS: string[] = missingReleaseSettings({
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
  EXPO_PUBLIC_PRIVACY_URL: process.env.EXPO_PUBLIC_PRIVACY_URL,
  EXPO_PUBLIC_WEB_URL: process.env.EXPO_PUBLIC_WEB_URL,
});

/**
 * Staging test builds (decision 44, prototype v3 "signup-code"): the staging API takes any 6 digits.
 * Set EXPO_PUBLIC_STAGING_SIGNIN=on for those builds only, so the code screen says so. It changes
 * nothing about sign-in itself; the API decides, and refuses the switch in production.
 */
export function stagingSignInFrom(value: string | undefined): boolean {
  return value?.trim() === "on";
}
export const STAGING_SIGN_IN = stagingSignInFrom(process.env.EXPO_PUBLIC_STAGING_SIGNIN);
