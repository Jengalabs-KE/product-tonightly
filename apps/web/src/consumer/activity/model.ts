// The web Activity page's rules, with no React: where a notification's link opens on the web, the words for times
// and notices, the calls the shared client does not have yet, and marking things read. The groups and icon tiles
// are shared with the phone (@tonightly/contracts, activity-feed.ts).
import { ApiCallError, type Client, type ResponseOf } from "@tonightly/contracts";

export type ActivityItem = ResponseOf<"listActivity">["items"][number];
export type Feed = ResponseOf<"listActivity">;

export const PAGE = 30;

const ID = "([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})";
const PAGES: Array<[RegExp, (m: RegExpExecArray) => string]> = [
  // The night's Square up is the one that reads the shared split: your own part and who paid.
  [new RegExp(`^plan/${ID}/square-up$`), (m) => `/night/${m[1]!.toLowerCase()}/square-up`],
  [new RegExp(`^plan/${ID}/booking$`), (m) => `/plans/${m[1]!.toLowerCase()}/booking`],
  // "We're here" is on the night page.
  [new RegExp(`^plan/${ID}/here$`), (m) => `/night/${m[1]!.toLowerCase()}`],
  // Walk-in places and "help book" have no page of their own yet: the plan.
  [new RegExp(`^plan/${ID}(?:/(?:vote|pitch|members|result|directions|home-safe|take|walk-in|help-book))?$`), (m) => `/plans/${m[1]!.toLowerCase()}`],
  [new RegExp(`^crew/${ID}/new-plan$`), () => "/plans/new"],
  [new RegExp(`^place/${ID}$`), (m) => `/places/${m[1]!.toLowerCase()}`],
  [new RegExp(`^event/${ID}$`), (m) => `/events/${m[1]!.toLowerCase()}`],
  [new RegExp(`^(?:thing|activities)/${ID}$`), (m) => `/activities/${m[1]!.toLowerCase()}`],
  [new RegExp(`^take/${ID}(?:/comments)?$`), (m) => `/takes/${m[1]!.toLowerCase()}`],
  [/^explore$/, () => "/explore"],
  [/^tonight$/, () => "/"],
  [/^sign-in$/, () => "/sign-in"],
];

/**
 * The web page a notification's link opens: the same allow-list as the phone's deep links. Null for anything else
 * (parties have no web page for members yet), so a crafted link leads nowhere.
 */
export function webHref(link: unknown): string | null {
  if (typeof link !== "string" || link.length > 300) return null;
  const scheme = /^(?:tonightly|plansy):\/\//i.exec(link);
  if (!scheme && !link.startsWith("/")) return null;
  const rest = (scheme ? link.slice(scheme[0].length) : link).replace(/^\/+/, "").split(/[?#]/)[0]!.replace(/\/+$/, "");
  for (const [re, to] of PAGES) {
    const m = re.exec(rest);
    if (m) return to(m);
  }
  return null;
}

/** "2h ago", "Yesterday", "3 Dec": the phone's words. */
export function activityAgo(iso: string, now: number = Date.now()): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return "Just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d === 1) return "Yesterday";
  if (d < 7) return `${d} days ago`;
  return new Date(t).toLocaleDateString("en-KE", { day: "numeric", month: "short", timeZone: "Africa/Nairobi" });
}

/** The API's answer for a route it does not have: the page says "opens soon", not "broken". */
export const notServed = (e: unknown): boolean =>
  e instanceof ApiCallError && e.status === 404 && e.code === "not_found" && e.message === "No such endpoint.";

export const setOpened = (feed: Feed, ids: ReadonlySet<string>, opened: boolean): Feed =>
  ({ ...feed, items: feed.items.map((x) => (ids.has(x.id) ? { ...x, opened } : x)) });

/** The next page under the first, never showing one item twice. */
export const addPage = (feed: Feed, next: Feed): Feed =>
  ({ items: [...feed.items, ...next.items.filter((x) => !feed.items.some((y) => y.id === x.id))], nextBefore: next.nextBefore });

/** Marks every unread item. Only what the API took is returned, so a failure stays unread. */
export async function markAllRead(api: Pick<Client, "call">, items: ActivityItem[]): Promise<{ done: Set<string>; failed: number }> {
  const unread = items.filter((i) => !i.opened);
  const done = new Set<string>();
  await Promise.all(unread.map((i) =>
    api.call("markNotificationOpened", { params: { notificationId: i.id } }).then(() => done.add(i.id), () => undefined)));
  return { done, failed: unread.length - done.size };
}

/* Our team's decisions about your posts, and one appeal (docs/product/06 G13). Mirrored from
   apps/api/src/modules/takes/contract.ts, which the shared client does not carry yet (as the phone does). */

export interface ModNotice {
  id: string;
  action: "hide" | "remove" | "warn" | "suspend";
  message: string;
  createdAt: string;
  appeal: { state: "none" | "requested" | "upheld" | "overturned" | "closed"; canAppeal: boolean };
}

export const NOTICE_TITLE: Record<ModNotice["action"], string> = {
  hide: "We hid something you posted",
  remove: "We removed something you posted",
  warn: "A warning about your posts",
  suspend: "Your account is paused",
};

export const appealLine = (a: ModNotice["appeal"]): string | null =>
  a.state === "requested" ? "You appealed. A different person on our team will look again."
  : a.state === "upheld" ? "We looked again and kept our decision."
  : a.state === "closed" ? "This appeal is closed: a later decision replaced this one."
  : a.state === "none" && !a.canAppeal ? "The time to appeal this has passed."
  : null;

export const openNotices = (notices: ModNotice[]): ModNotice[] => notices.filter((n) => n.appeal.state !== "overturned");

export function noticeCalls(base: string, getToken: (refused?: string) => Promise<string | null>, deviceId: string | undefined, f: typeof fetch = fetch) {
  async function call<R>(method: "GET" | "POST", path: string, body?: unknown): Promise<R> {
    const token = await getToken();
    if (!token) throw new ApiCallError(401, "unauthorised", "Sign in first.");
    let res: Response;
    try {
      res = await f(`${base.replace(/\/$/, "")}${path}`, {
        method,
        headers: { accept: "application/json", authorization: `Bearer ${token}`, ...(deviceId ? { "x-device-id": deviceId } : {}), ...(body ? { "content-type": "application/json" } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch {
      throw new ApiCallError(0, "network", "network error");
    }
    const json = (await res.json().catch(() => null)) as (R & { error?: { code?: string; message?: string } }) | null;
    if (json?.error?.code === "session_ended") void getToken(token); // the sign-in is over: the session clears it
    if (!res.ok || !json) throw new ApiCallError(res.status, (json?.error?.code ?? "internal") as never, json?.error?.message ?? "That didn't work on our side. Try again in a moment.");
    return json;
  }
  return {
    list: () => call<{ notices: ModNotice[] }>("GET", "/me/moderation-notices"),
    appeal: (id: string, text: string) => call<{ notice: ModNotice }>("POST", `/me/moderation-notices/${encodeURIComponent(id)}/appeal`, { text }),
  };
}
