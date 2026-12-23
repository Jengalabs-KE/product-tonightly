// pt5: the testers' feedback button. It files into the same `reports` table as "Report a problem".
// Only someone signed in with a tester's invite code (pt1) sees the button or can send.
// What is kept: the person's own words, an optional mood, the screen's name (from the fixed list
// below, never an address, which can hold ids or link codes), the app version, and a picture only if
// the person adds one. Never contacts, location or message text.
import { z } from "zod";
import type { RouteDef } from "./routes";

export const FEEDBACK_SCREENS = {
  today: "Today",
  explore: "Explore",
  map: "Map",
  search: "Search",
  trending: "Trending",
  ask: "Ask Tilly",
  place: "A place",
  events: "Events",
  event: "An event",
  thing: "A thing to do",
  plans: "Plans",
  "plan/new": "New plan",
  plan: "A plan",
  "plan/suggest": "Suggesting a place",
  "plan/vote": "Voting",
  "plan/decided": "It's on",
  "plan/booking": "Booking",
  "plan/night": "The night",
  "plan/bill_split": "Splitting the bill",
  home_safe: "Home safe",
  takes: "Takes",
  "take/new": "Writing a Take",
  party: "Party",
  activity: "Activity",
  saves: "Saved",
  people: "People",
  profile: "Me",
  settings: "Settings",
  privacy: "Privacy",
  plus: "Plansy Plus",
  sign_in: "Sign in",
  other: "Another screen",
} as const;
export type FeedbackScreen = keyof typeof FEEDBACK_SCREENS;
const SCREEN_KEYS = Object.keys(FEEDBACK_SCREENS) as [FeedbackScreen, ...FeedbackScreen[]];

/**
 * The only screens a picture can be added on: public listings, with nobody's name, number, address,
 * money or whereabouts on them. Every other screen has none, a new one included, until someone has
 * checked it on web and phone and put it here. Left out on purpose, though they look public: Today, a
 * place, an event (the phone's Takes tab) and the phone's Explore name friends and where they went;
 * Explore and Search have a map.
 */
export const FEEDBACK_PICTURE_SCREENS: readonly FeedbackScreen[] = ["trending", "events", "thing"];
export const feedbackPictureAllowed = (screen: FeedbackScreen) => FEEDBACK_PICTURE_SCREENS.includes(screen);

export const FEEDBACK_MOODS = [
  { key: "good", label: "Good" },
  { key: "okay", label: "Okay" },
  { key: "bad", label: "Not good" },
] as const;
export const FeedbackMood = z.enum(["good", "okay", "bad"]);
export type FeedbackMood = z.infer<typeof FeedbackMood>;

export const FEEDBACK_NOTE_MAX = 500;
export const FEEDBACK_PER_10_MINUTES = 5;
export const FEEDBACK_PER_DAY = 20;
/** The longest picture taken, as base64 letters (about 150 KB of JPEG). The apps shrink to fit. */
export const FEEDBACK_PICTURE_MAX = 200_000;
/** The long side of a picture, in pixels, before it is shrunk further to fit. */
export const FEEDBACK_PICTURE_SIDE = 1100;

export const FEEDBACK_QUESTION = "What happened?";
export const FEEDBACK_PICTURE_HINT = "Only if you want to. Don't use a picture that shows anyone's name, number, address, messages or where they are.";
/** Who reads it, how long it is kept and how it goes. Shown on the form before sending. */
export const FEEDBACK_KEPT = "Only the Plansy team reads it. We keep it for up to 3 years. If you delete your account, it goes too.";
export const FEEDBACK_SENT = "Thanks. The Plansy team reads every one.";
/** What the form says it adds by itself, shown before sending. */
export const feedbackAdds = (screen: FeedbackScreen, platform: "ios" | "android" | "web", version: string) =>
  `We add the screen (${FEEDBACK_SCREENS[screen]}) and the app version (${platform} ${version}).`;

/** Control characters (a zero character breaks the database) and the marks that re-order text on screen. */
// eslint-disable-next-line no-control-regex -- matching them is the point
const UNSAFE_TEXT = /[\u0000-\u0008\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;

export const FeedbackBody = z.strictObject({
  screen: z.enum(SCREEN_KEYS),
  platform: z.enum(["ios", "android", "web"]),
  version: z.string().regex(/^[0-9A-Za-z][0-9A-Za-z.+_-]{0,39}$/),
  words: z.string().overwrite((s) => s.replace(UNSAFE_TEXT, "")).trim().min(1).max(FEEDBACK_NOTE_MAX),
  mood: FeedbackMood.optional(),
  /** A JPEG as base64, with no "data:" in front. */
  picture: z.string().max(FEEDBACK_PICTURE_MAX).regex(/^[A-Za-z0-9+/]+={0,2}$/).optional(),
});
export type FeedbackBody = z.infer<typeof FeedbackBody>;

/** `repeat`: the same words from this screen had just been sent, so nothing new was filed. */
export const FeedbackResponse = z.object({ received: z.literal(true), repeat: z.boolean() });

const r = <const T extends RouteDef>(def: T): T => def;

export const feedbackRoutes = {
  sendFeedback: r({ method: "POST", path: "/feedback", access: "member", limit: "write", body: FeedbackBody,
    response: FeedbackResponse, status: 201,
    summary: "A tester's feedback about a screen. Testers only. Kept for the team's weekly summary; sent to nobody." }),
} as const;
