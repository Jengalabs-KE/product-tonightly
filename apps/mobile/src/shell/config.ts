import Constants from "expo-constants";
import { Platform } from "react-native";

export type AppPlatform = "ios" | "android" | "web";

export const PLATFORM: AppPlatform = Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : "web";

/**
 * The API's address. Set EXPO_PUBLIC_API_URL per build. Defaults: the local API on 5185 for a
 * simulator on this machine, and "/api" on the web, where the preview server (port 5181) serves
 * the app and the API from one address.
 */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? (PLATFORM === "web" ? "/api" : "http://127.0.0.1:5185");

export const APP_VERSION: string = Constants.expoConfig?.version ?? "0.0.0";

/** Analytics can be switched off for a build (store review, tests). */
export const ANALYTICS_ON = process.env.EXPO_PUBLIC_ANALYTICS !== "off";

/** The privacy notice (docs/legal/01), on the landing site (B05). Set per build. */
export const PRIVACY_URL = process.env.EXPO_PUBLIC_PRIVACY_URL ?? "http://127.0.0.1:5184/privacy";
