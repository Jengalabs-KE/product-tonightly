// The web's nav, made from the decided tab set (decision 41). One list feeds the top bar and the phone tab bar,
// so the two cannot drift, and every label is the kit's own word for that tab.
import { TABS, type IconName, type TabKey } from "@tonightly/ui-web/v2";

export type NavItem = { key: TabKey; label: string; path: string; icon: IconName };

/** Where each tab lives on the web. Activity has no page here yet, so it has no path and is left out. */
const TAB_PATHS: Partial<Record<TabKey, string>> = { today: "/", explore: "/explore", plans: "/plans", me: "/me" };

/** The kit's tabs that have a web page, in the phone's order. */
export const NAV_ITEMS: readonly NavItem[] = TABS.flatMap((tab) => {
  const path = TAB_PATHS[tab.key];
  return path ? [{ key: tab.key, label: tab.label, path, icon: tab.icon }] : [];
});

/** The phone tab bar (390): every nav item. */
export const BOTTOM_TABS: readonly NavItem[] = NAV_ITEMS;

/** The top bar (1440): the same items without Me, which the top bar shows as the avatar or the sign-in button. */
export const TOP_LINKS: readonly NavItem[] = NAV_ITEMS.filter((item) => item.key !== "me");

export const ASK_TILLY_KEY = "ask-tilly";

/** The top bar's Tilly item. Until the Tilly panel is in the layout it links to the Ask page; "/" is its key. */
export const ASK_TILLY = { key: ASK_TILLY_KEY, label: "Ask Tilly", path: "/ask", icon: "sparkle", shortcut: "/" } as const satisfies {
  key: string; label: string; path: string; icon: IconName; shortcut: string;
};

/** First part of a path: "/places/x?y" gives "places", "/" gives "". Null when it is not a path from the root. */
function firstPart(path: string): string | null {
  if (!path.startsWith("/")) return null;
  return path.split(/[?#]/)[0]!.split("/")[1] ?? "";
}

const SECTION_OF: Record<string, TabKey> = {
  "": "today",
  explore: "explore", places: "explore", events: "explore", ask: "explore",
  plans: "plans",
  me: "me", "sign-in": "me",
};

/** The tab a page belongs to, or null when it belongs to none. */
export function section(path: string): TabKey | null {
  const part = firstPart(path);
  return part !== null && Object.hasOwn(SECTION_OF, part) ? SECTION_OF[part]! : null;
}

/** The item the top bar marks as the current page. On the Ask page that is "Ask Tilly", not Explore, so only one item is marked. */
export function topBarCurrent(path: string): TabKey | typeof ASK_TILLY_KEY | null {
  return path.startsWith("/") && firstPart(path) === firstPart(ASK_TILLY.path) ? ASK_TILLY_KEY : section(path);
}
