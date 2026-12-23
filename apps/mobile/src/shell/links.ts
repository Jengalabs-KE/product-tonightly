import { readShare } from "@tonightly/contracts";

/**
 * Deep links the app accepts, from notifications (services/notify templates), WhatsApp messages
 * and shared links. Only these shapes open a screen; anything else lands on Tonight, so a crafted
 * link can never reach a screen we did not mean to expose.
 */
export const SCHEME = "tonightly";

const ID = "([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})";

/** Sections of a Plan that a link may open (B24's request to B12). */
export const PLAN_SECTIONS = ["vote", "pitch", "members", "result", "directions", "booking", "square-up", "home-safe", "take"] as const;
export type PlanSection = (typeof PLAN_SECTIONS)[number];

const PATTERNS: Array<[RegExp, (m: RegExpExecArray) => string]> = [
  [new RegExp(`^plan/${ID}(?:/(${PLAN_SECTIONS.join("|")}))?$`), (m) => `/plan/${m[1]!.toLowerCase()}${m[2] ? `/${m[2]}` : ""}`],
  [new RegExp(`^crew/${ID}/new-plan$`), (m) => `/crew/${m[1]!.toLowerCase()}/new-plan`],
  [new RegExp(`^place/${ID}$`), (m) => `/place/${m[1]!.toLowerCase()}`],
  [new RegExp(`^event/${ID}$`), (m) => `/event/${m[1]!.toLowerCase()}`],
  [new RegExp(`^(?:thing|activities)/${ID}$`), (m) => `/thing/${m[1]!.toLowerCase()}`],
  [new RegExp(`^party/(new|${ID})$`), (m) => `/party/${m[1]!.toLowerCase()}`],
  [/^parties$/, () => "/parties"],
  [/^(tonight|explore)$/, (m) => `/${m[1]}`],
  [/^sign-in$/, () => "/sign-in"],
  // A plan's own link (plan/25). An update's link (/u/<version>) opens the same page.
  [/^p\/([A-Za-z0-9_-]{6,16})(?:\/u\/\d{1,9})?$/, (m) => `/p/${m[1]!}`],
];

/** Our own site, as invites write it. Only its plan links open the app; every other web address is refused. */
const SITE = (process.env.EXPO_PUBLIC_WEB_URL?.trim() || "http://127.0.0.1:5180").replace(/\/+$/, "");

export const HOME_PATH = "/tonight";

/**
 * "tonightly://plan/<id>/vote" (or the in-app path "/plan/<id>/vote") → "/plan/<id>/vote".
 * Null when the link is not one we accept. Query strings and fragments are dropped.
 */
export function pathFromLink(link: unknown): string | null {
  if (typeof link !== "string" || link.length > 300) return null;
  let rest: string;
  if (link.startsWith(`${SCHEME}://`)) rest = link.slice(SCHEME.length + 3);
  else if (link.toLowerCase().startsWith(`${SITE.toLowerCase()}/p/`)) rest = link.slice(SITE.length);
  else if (link.startsWith("/")) rest = link;
  else return null;
  // "tonightly:///plan/…" (an empty host) and "/plan/…" are the same link.
  rest = rest.replace(/^\/+/, "");
  rest = rest.split(/[?#]/)[0]!.replace(/\/+$/, "");
  for (const [re, to] of PATTERNS) {
    const m = re.exec(rest);
    if (m) return to(m);
  }
  return null;
}

/**
 * "tonightly://save-link?url=<link>&text=<words>" opens Save from a link. The link is read again here and only a clean
 * TikTok or Instagram link goes on, so a crafted link opens an empty paste box at most. It is never fetched.
 */
export function saveLinkPath(path: string): string | null {
  if (path.length > 2000) return null;
  const bare = path.startsWith(`${SCHEME}://`) ? path.slice(SCHEME.length + 3) : path;
  const m = /^\/*save-link(?:\/)?(?:\?([^#]*))?(?:#.*)?$/.exec(bare);
  if (!m) return null;
  const get = (name: string): string => {
    for (const part of (m[1] ?? "").split("&")) {
      const [k, ...v] = part.split("=");
      if (k === name) {
        try { return decodeURIComponent(v.join("=").replace(/\+/g, " ")); } catch { return ""; }
      }
    }
    return "";
  };
  const read = readShare([get("text"), get("url")].filter(Boolean).join(" "));
  if (!read.ok) return "/save-link";
  const q = [`url=${encodeURIComponent(read.link)}`, read.words ? `text=${encodeURIComponent(read.words)}` : ""].filter(Boolean).join("&");
  return `/save-link?${q}`;
}

/** For expo-router's +native-intent: every incoming system path goes through the allow-list. */
export function safeSystemPath(path: string): string {
  const save = saveLinkPath(path);
  if (save) return save;
  // A launch with no link arrives as "/", "", the scheme alone or "tonightly:///": let the app decide.
  const bare = path.startsWith(`${SCHEME}://`) ? path.slice(SCHEME.length + 3) : path;
  if (bare.replace(/[?#].*$/, "").replace(/\//g, "") === "") return "/";
  return pathFromLink(path) ?? HOME_PATH;
}

export interface NotificationTap {
  path: string | null;
  notificationId: string | null;
}

/** Reads the deep link and our notification ID from a tapped notification's data. */
export function readTap(data: unknown): NotificationTap {
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const id = typeof d.notificationId === "string" && /^[0-9a-f-]{36}$/i.test(d.notificationId) ? d.notificationId : null;
  return { path: pathFromLink(d.url), notificationId: id };
}
