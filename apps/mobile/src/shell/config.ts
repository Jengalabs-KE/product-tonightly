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

/**
 * Google and Apple sign-in need the founder's developer accounts (plan/00, accounts #15). Until a
 * client ID is set, the buttons say the option is not ready instead of failing.
 */
export const GOOGLE_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ?? "";
export const APPLE_SIGN_IN = process.env.EXPO_PUBLIC_APPLE_SIGN_IN === "1";

/** Analytics can be switched off for a build (store review, tests). */
export const ANALYTICS_ON = process.env.EXPO_PUBLIC_ANALYTICS !== "off";
