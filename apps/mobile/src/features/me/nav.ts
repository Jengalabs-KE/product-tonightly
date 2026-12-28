/**
 * Where B17's screens live. The router (`apps/mobile/app/`) is B12's, and it has four routes for
 * B17 today: the Me and Activity tabs, `/seen` and `/settings`. Until B12 adds the routes asked for
 * in STATUS.md, B17's other screens are pages of those two, picked by a query parameter:
 *
 *   /seen?view=feed                                  the Takes feed           (wanted: /takes)
 *   /seen?view=take&id=<takeId>                      a Take, with comments    (wanted: /take/<id>)
 *   /seen?view=write&kind=place&id=<placeId>&name=…  write a Take             (wanted: /take/new?…)
 *   /seen?view=takes&kind=place&id=<placeId>&name=…  Takes on a place/event   (wanted: /place/<id>/takes)
 *   /seen?view=user&id=<userId>                      someone's profile        (wanted: /user/<id>)
 *   /seen?view=crews                                 your Crews               (wanted: /crews)
 *   /seen?view=mine&list=takes|spots|lists           your Takes, saves, lists (opened from Me)
 *   /seen?view=people&list=followers|following       people                   (wanted: /me/people)
 *   /settings?page=<page>                            a settings page          (wanted: /settings/<page>)
 *
 * Every link is built here, so moving to the new routes is a change to this file only.
 */
export type SettingsPage =
  | "account"
  | "interests"
  | "notifications"
  | "language"
  | "privacy"
  | "permissions"
  | "food"
  | "limits"
  | "data"
  | "delete"
  | "blocked"
  | "sessions"
  | "appearance"
  | "consents"
  | "food-on";

/** The three lists that open from Me. */
export type MineList = "takes" | "spots" | "lists";

export type TakeTarget = { kind: "place" | "event"; id: string; name?: string };

const q = (o: Record<string, string | undefined>) =>
  Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${k}=${encodeURIComponent(v!)}`)
    .join("&");

export const nav = {
  seen: () => "/seen",
  /** The v3 Takes feed: Friends, Near you, Yours (pb7). */
  takesFeed: () => "/seen?view=feed",
  take: (takeId: string) => `/seen?${q({ view: "take", id: takeId })}`,
  write: (t: TakeTarget, o: { planId?: string; takeId?: string } = {}) =>
    `/seen?${q({ view: "write", kind: t.kind, id: t.id, name: t.name, plan: o.planId, edit: o.takeId })}`,
  edit: (take: { id: string; target: { kind: "place"; placeId: string } | { kind: "event"; eventId: string } }) =>
    `/seen?${q({ view: "write", kind: take.target.kind, id: take.target.kind === "place" ? take.target.placeId : take.target.eventId, edit: take.id })}`,
  takes: (t: TakeTarget) => `/seen?${q({ view: "takes", kind: t.kind, id: t.id, name: t.name })}`,
  user: (userId: string) => `/seen?${q({ view: "user", id: userId })}`,
  crews: () => "/seen?view=crews",
  mine: (list: MineList) => `/seen?${q({ view: "mine", list })}`,
  people: (list: "followers" | "following") => `/seen?${q({ view: "people", list })}`,
  settings: (page?: SettingsPage) => (page ? `/settings?${q({ page })}` : "/settings"),
  place: (placeId: string) => `/place/${placeId}`,
  event: (eventId: string) => `/event/${eventId}`,
  thing: (activityId: string) => `/thing/${activityId}`,
  /** B14's link (B12's allow-list). */
  crewPlan: (crewId: string) => `/crew/${crewId}/new-plan`,
  me: () => "/me",
  tonight: () => "/tonight",
};

/** Reads one query parameter the way expo-router gives it (a string or a list). */
export function param(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
