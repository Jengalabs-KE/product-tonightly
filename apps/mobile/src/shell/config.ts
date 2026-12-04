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
 * Which "Continue with ..." buttons the welcome screen shows. EXPO_PUBLIC_SIGNIN_PROVIDERS is a comma
 * list of `apple` and `google`, set per build once that provider's sign-in works. Unset or blank: both
 * are hidden, so a first release shows no button that does not work. Anything else in the list is ignored.
 */
export type SignInProviders = { apple: boolean; google: boolean };
export function signInProvidersFrom(value: string | undefined): SignInProviders {
  const listed = new Set((value ?? "").split(",").map((v) => v.trim().toLowerCase()));
  return { apple: listed.has("apple"), google: listed.has("google") };
}
export const SIGNIN_PROVIDERS = signInProvidersFrom(process.env.EXPO_PUBLIC_SIGNIN_PROVIDERS);

/** The privacy notice (docs/legal/01), on the landing site (B05). Set per build. */
export const LOCAL_PRIVACY_URL = "http://127.0.0.1:5184/privacy";
/** Blank counts as unset, the same as the API address. */
export function privacyUrlFrom(value: string | undefined): string {
  return value?.trim() || LOCAL_PRIVACY_URL;
}
export const PRIVACY_URL = privacyUrlFrom(process.env.EXPO_PUBLIC_PRIVACY_URL);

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
