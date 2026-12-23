import { createAnalytics, httpTransport, type Analytics, type Screen, type Transport } from "@tonightly/analytics";
import { ANALYTICS_ON, API_URL, APP_VERSION, PLATFORM } from "./config";

/**
 * `track()` for the app (packages/analytics). Events go to our own API in batches; nothing goes to
 * an outside analytics tool, and no event can carry free text (names, numbers, allergies).
 */
export function makeAnalytics(getToken: () => Promise<string | null>, transport?: Transport): Analytics {
  return createAnalytics({
    platform: PLATFORM,
    appVersion: APP_VERSION,
    transport: transport ?? httpTransport({ baseUrl: API_URL, getAuthToken: getToken }),
    enabled: ANALYTICS_ON,
    // A bad event is a bug: in development it throws; in a release it is dropped, never sent.
    strict: typeof __DEV__ !== "undefined" && __DEV__,
  });
}

const ID = "[^/]+";
const SCREEN_PATHS: Array<[RegExp, Screen]> = [
  [/^\/first-open$/, "first_open"],
  [/^\/(welcome|phone|sign-in|code|name)$/, "sign_in"],
  [/^\/(taste|moved)$/, "onboarding/taste"],
  [/^\/(needs|food-consent)$/, "onboarding/allergies"],
  [/^\/tonight$/, "tonight"],
  [/^\/explore$/, "explore"],
  [/^\/plans$/, "crews"],
  [/^\/activity$/, "activity"],
  [/^\/me$/, "profile"],
  [/^\/ask$/, "ask"],
  [/^\/settings$/, "settings"],
  [/^\/privacy$/, "privacy"],
  [new RegExp(`^/place/${ID}$`), "place"],
  [new RegExp(`^/event/${ID}$`), "event"],
  [new RegExp(`^/crew/${ID}/new-plan$`), "plan/new"],
  [/^\/plan\/ask$/, "plan/new"],
  [/^\/p\/[A-Za-z0-9_-]+$/, "plan"],
  [new RegExp(`^/plan/${ID}$`), "plan"],
  [new RegExp(`^/plan/${ID}/members$`), "plan"],
  [new RegExp(`^/plan/${ID}/vote$`), "plan/vote"],
  [new RegExp(`^/plan/${ID}/pitch$`), "plan/suggest"],
  [new RegExp(`^/plan/${ID}/result$`), "plan/decided"],
  [new RegExp(`^/plan/${ID}/booking$`), "plan/booking"],
  [new RegExp(`^/plan/${ID}/directions$`), "plan/night"],
  [new RegExp(`^/plan/${ID}/square-up$`), "plan/bill_split"],
  [new RegExp(`^/plan/${ID}/home-safe$`), "home_safe"],
  [new RegExp(`^/plan/${ID}/take$`), "take/new"],
];

/** The tracking plan's screen name for a route (never the path itself: it can hold IDs). */
export function screenFor(pathname: string): Screen | undefined {
  for (const [re, s] of SCREEN_PATHS) if (re.test(pathname)) return s;
  return undefined;
}
