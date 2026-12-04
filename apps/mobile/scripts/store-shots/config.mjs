/**
 * What to capture, as data: the device sizes, the screens, the fixed clock and the words a store
 * picture must never show. The runner (run.mjs) reads this; store-shots.test.ts checks it against
 * each store's rules without a browser.
 */

/**
 * The size rules of each store (final PNG pixels, portrait). Pages read on 3 Dec 2026:
 *  - Apple, App Store Connect "Screenshot specifications": iPhone 6.9-inch 1260x2736, 1290x2796 or
 *    1320x2868; iPad 13-inch 2064x2752 or 2048x2732. Read from the page.
 *  - Google Play Console help "Add preview assets": 2 to 8 phone screenshots, PNG or JPEG, up to
 *    8 MB each, each side 320 to 3,840 px. Read from the page. The rule that the long side may be at
 *    most twice the short side comes from the task brief; the page did not state it.
 * If a store changes these, change them here and the test follows.
 */
export const STORE_RULES = {
  "ios-69": { store: "apple", accepted: [[1260, 2736], [1290, 2796], [1320, 2868]] },
  "ios-ipad13": { store: "apple", accepted: [[2048, 2732], [2064, 2752]] },
  "android-phone": { store: "google", minSide: 320, maxSide: 3840, maxRatio: 2, maxBytes: 8 * 1024 * 1024 },
};

/**
 * The devices. Final pixels are viewport x scale. `isMobile` is on for all: the app's layout reads
 * the page like a phone or tablet browser would.
 */
export const DEVICES = [
  { id: "ios-69", label: "iPhone 6.9 inch", viewport: { width: 440, height: 956 }, scale: 3, width: 1320, height: 2868 },
  { id: "ios-ipad13", label: "iPad 13 inch", viewport: { width: 1032, height: 1376 }, scale: 2, width: 2064, height: 2752 },
  { id: "android-phone", label: "Android phone", viewport: { width: 360, height: 640 }, scale: 3, width: 1080, height: 1920 },
];

/**
 * The fixed clock: Friday 11 Dec 2026, 6:30pm in Nairobi (UTC+3). The page's Date, the fake API and
 * the fake Tilly all read it, so two runs show the same days, times and "tonight".
 */
export const CLOCK_ISO = "2026-12-11T15:30:00.000Z";

/** Added to a screen's file name for the dark theme: 03-place-dark.png. */
export const DARK_SUFFIX = "-dark";

/**
 * The screens, in the order of the files. `route` may name made-up things by token:
 *   {plan}            the plan the world seeds
 *   {place:Name}      a place by its exact name
 *   {event:Title}     the next event with this exact title
 * `ready` is the testID of the screen's root; `content` lists testIDs that exist only when real
 * content is on screen (a trailing * matches a prefix). `scrollTo` puts the element with that exact
 * text `top` pixels from the top of the screen, for a screen whose first view is mostly picture.
 * `skipDevices` leaves a screen out on a device where it does not look right: the place page on the
 * iPad has nothing to scroll, so the grey "Illustration: photos coming" badge stays in the picture.
 */
export const SCREENS = [
  { id: "today", file: "01-today", route: "/tonight", ready: "tonight", content: ["live-plan", "tonight-events", "tonight-right-now"] },
  { id: "explore", file: "02-explore", route: "/explore", ready: "explore", content: ["row-events_tonight", "row-new_this_week"] },
  { id: "place", file: "03-place", route: "/place/{place:Ndizi Grill}", ready: "place", content: ["overview-tab", "book"], scrollTo: { text: "Ndizi Grill", top: 6 }, skipDevices: ["ios-ipad13"] },
  { id: "event", file: "04-event", route: "/event/{event:Rooftop house sessions}", ready: "event", content: ["event-about", "get-tickets"] },
  { id: "plan", file: "05-plan-vote", route: "/plan/{plan}/vote", ready: "plan-vote", content: ["vote-card-*", "voters"] },
  {
    id: "ask", file: "06-ask-tilly", route: "/ask?q=Dinner%20for%206%20in%20Westlands%2C%20halal%2C%20under%202k",
    ready: "turn-done", content: ["option-*", "plan-this"],
  },
  { id: "me", file: "07-me", route: "/me", ready: "me", content: ["my-take-*", "open-seen"] },
];

/**
 * Words that mean a screen is empty, loading, broken or unfinished. If any is visible in a picture,
 * the run fails. Matched without regard to case against the text that is on screen.
 */
export const FORBIDDEN_TEXT = [
  /coming soon/i, /comes soon/i, /\bopens? soon\b/i, /\bopening soon\b/i, /photos coming/i,
  /\bloading\b/i, /\bsearching\b/i, /something went wrong/i, /you.re offline/i, /couldn.t load/i, /can.t answer right now/i,
  /nothing on tonight/i, /your feed is quiet/i, /nothing matches/i, /blank slate/i, /nothing found/i, /no table yet/i, /card declined/i,
  /lorem ipsum/i, /\btodo\b/i, /\bfixture\b/i, /made-up/i,
  // The fixtures' own test markers: `.example.test` websites, `fx_` Instagram handles, the `+254 000` fake phone range.
  /example\.test/i, /\bfx_/, /\+?254\s?000/,
];

/** testIDs that mean the app drew an error. */
export const ERROR_TEST_IDS = ["error-boundary", "turn-failed"];

/**
 * Console errors the run lets through, with the reason. Everything else the page logs as an error
 * fails the run.
 */
export const ALLOWED_CONSOLE_ERRORS = [
  // The web build is made without the release settings; the app says so once and carries on.
  /^Release build is missing EXPO_PUBLIC_/,
];

/** The preview server's port range (repo rule 6). */
export const PORT_RANGE = [5180, 5189];
export const DEFAULT_PORT = 5188;

/** The folder the pictures go to, relative to apps/mobile (git ignores it). */
export const DEFAULT_OUT = "store-shots-out";

/** The screens captured on one device (those not skipped for it). */
export function screensFor(device, screens = SCREENS) {
  return screens.filter((s) => !s.skipDevices?.includes(device.id));
}

/** The file name of one screen on one device, for light or dark. */
export function fileName(screen, dark = false) {
  return `${screen.file}${dark ? DARK_SUFFIX : ""}.png`;
}

/** Every file a run must produce: `<device>/<name>.png`, with the size it must have. */
export function expectedFiles({ devices = DEVICES, screens = SCREENS, dark = false } = {}) {
  const out = [];
  for (const d of devices) {
    for (const s of screensFor(d, screens)) {
      for (const isDark of dark ? [false, true] : [false]) {
        out.push({ device: d.id, screen: s.id, path: `${d.id}/${fileName(s, isDark)}`, width: d.width, height: d.height, dark: isDark });
      }
    }
  }
  return out;
}

/**
 * The .png names in one device folder that this run does not expect: pictures left by an earlier run
 * (a dark run before a light one, a renamed or removed screen). The runner deletes them first.
 * @param {string[]} names  file names found in `<out>/<device>/`
 * @param {string} deviceId
 * @param {Array<{ device: string, path: string }>} files  from expectedFiles()
 */
export function stalePngs(names, deviceId, files) {
  const wanted = new Set(files.filter((f) => f.device === deviceId).map((f) => f.path));
  return names.filter((n) => n.toLowerCase().endsWith(".png") && !wanted.has(`${deviceId}/${n}`));
}

/**
 * Fills the tokens in a route.
 * @param {string} route
 * @param {{ plan: string, place: (name: string) => string | null, event: (title: string) => string | null }} ids
 */
export function resolveRoute(route, ids) {
  return route.replace(/\{([a-z]+)(?::([^}]*))?\}/g, (_all, kind, arg) => {
    if (kind === "plan") return ids.plan;
    if (kind === "place" || kind === "event") {
      const id = ids[kind](arg ?? "");
      if (!id) throw new Error(`route ${route}: no ${kind} called "${arg}" in the made-up world`);
      return id;
    }
    throw new Error(`route ${route}: unknown token {${kind}}`);
  });
}

/** The first forbidden pattern found in some on-screen text, or null. */
export function findForbidden(text) {
  const hit = FORBIDDEN_TEXT.find((re) => re.test(text));
  return hit ? hit.source : null;
}
