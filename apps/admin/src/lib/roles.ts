import type { StaffRole } from "../contract/admin.ts";

/**
 * Screens X1–X11 (docs/product/11) plus the activity log and staff list, and the roles that may
 * open each. The lists follow the database's read policies (B08), so a screen never opens for a
 * role that could not read its rows anyway. The database stays the authority: these lists only
 * decide what the console shows.
 */
export const SCREENS = {
  home: { path: "/", title: "Today", roles: ["curator", "moderator", "ops", "founder"] },
  queue: { path: "/queue", title: "Verification queue", code: "X1", roles: ["curator", "ops", "founder"] },
  // Trending now (pltrend): new and rising items wait here for a one-tap publish.
  trending: { path: "/trending", title: "Trending now", roles: ["curator", "ops", "founder"] },
  // Editorial lane (ps29): 10 to 20 hand-picked places per area each month, each with a reason.
  editorial: { path: "/editorial", title: "Editorial picks", roles: ["curator", "founder"] },
  // Plansy kinds (ps203): places the sorting job could not be sure about wait here for a person.
  categories: { path: "/categories", title: "Categories", roles: ["curator", "ops", "founder"] },
  places: { path: "/places", title: "Places", code: "X2", roles: ["curator", "ops", "founder"] },
  events: { path: "/events", title: "Events", code: "X3", roles: ["curator", "ops", "founder"] },
  claims: { path: "/claims", title: "Claims", code: "X4", roles: ["curator", "ops", "founder"] },
  moderation: { path: "/moderation", title: "Moderation", code: "X5", roles: ["moderator", "founder"] },
  takedowns: { path: "/takedowns", title: "Takedowns", code: "X6", roles: ["curator", "ops", "founder"] },
  agents: { path: "/agents", title: "Agents", code: "X7", roles: ["ops", "founder"] },
  // Area advisories (ps30): warn or hide an area on given days.
  advisories: { path: "/advisories", title: "Area advisories", roles: ["ops", "founder"] },
  bookings: { path: "/bookings", title: "Bookings desk", code: "X8", roles: ["ops", "founder"] },
  quality: { path: "/quality", title: "Data quality", code: "X9", roles: ["curator", "ops", "founder"] },
  cost: { path: "/cost", title: "Cost", code: "X10", roles: ["ops", "founder"] },
  sources: { path: "/sources", title: "Sources", code: "X11", roles: ["curator", "ops", "founder"] },
  // How the test groups got on, week by week (pt5a). The API holds the same rule.
  weekly: { path: "/weekly", title: "Weekly summary", roles: ["ops", "founder"] },
  activity: { path: "/activity", title: "Activity log", roles: ["ops", "founder"] },
  // Invite codes for the test group (pt1).
  testers: { path: "/testers", title: "Tester codes", roles: ["founder"] },
  staff: { path: "/staff", title: "Staff", roles: ["founder"] },
} as const satisfies Record<string, { path: string; title: string; code?: string; roles: readonly StaffRole[] }>;

export type ScreenId = keyof typeof SCREENS;

export function canOpen(screen: ScreenId, roles: readonly StaffRole[]): boolean {
  const allowed: readonly StaffRole[] = SCREENS[screen].roles;
  return roles.some((r) => allowed.includes(r));
}

export function screensFor(roles: readonly StaffRole[]): ScreenId[] {
  return (Object.keys(SCREENS) as ScreenId[]).filter((s) => canOpen(s, roles));
}

/** Who may run the hourly Trending job by hand ("Run now"): the API's rule for POST /staff/trending/refresh. */
export const TRENDING_RUN_ROLES: readonly StaffRole[] = ["ops", "founder"];

export function canRunTrendingNow(roles: readonly StaffRole[]): boolean {
  return roles.some((r) => TRENDING_RUN_ROLES.includes(r));
}

/** Where a staff member lands after signing in: the first working screen they have. */
export function landingFor(roles: readonly StaffRole[]): string {
  const order: ScreenId[] = ["queue", "moderation", "bookings", "home"];
  const first = order.find((s) => canOpen(s, roles));
  return first ? SCREENS[first].path : "/";
}

export function isStaffRole(v: unknown): v is StaffRole {
  return v === "curator" || v === "moderator" || v === "ops" || v === "founder";
}
