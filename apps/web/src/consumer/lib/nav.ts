// The web's nav, made from the decided tab set (decision 41). One list feeds the top bar and the phone tab bar,
// so the two cannot drift, and every label is the kit's own word for that tab.
import { ICON_NAMES, type IconName as ShellKitIconName } from "@tonightly/ui-web";
import { TABS, type IconName as TabIconName, type TabKey } from "@tonightly/ui-web/v2";

/**
 * An icon the shell can draw: a name the tab set uses that the kit the shell already loads can draw too.
 * The shell draws with that kit's Icon, so no page pays for the newer kit's whole icon map.
 */
export type NavIconName = Extract<TabIconName, ShellKitIconName>;

const SHELL_ICONS: ReadonlySet<string> = new Set(ICON_NAMES);

/** Checks the name against the icons the shell's kit really has. A tab icon it lacks stops the build; it is never drawn blank. */
function navIcon(name: TabIconName): NavIconName {
  const known = (n: TabIconName): n is NavIconName => SHELL_ICONS.has(n);
  if (!known(name)) throw new Error(`Nav icon "${name}" is not in the shell's icon kit. Add it to packages/ui-web/src/components/Icon.tsx.`);
  return name;
}

export type NavItem = { key: TabKey; label: string; path: string; icon: NavIconName };

/** Where each tab lives on the web. A tab without a path here has no page, and is left out. */
const TAB_PATHS: Partial<Record<TabKey, string>> = { today: "/", explore: "/explore", plans: "/plans", activity: "/activity", me: "/me" };

/** The kit's tabs that have a web page, in the phone's order. */
export const NAV_ITEMS: readonly NavItem[] = TABS.flatMap((tab) => {
  const path = TAB_PATHS[tab.key];
  return path ? [{ key: tab.key, label: tab.label, path, icon: navIcon(tab.icon) }] : [];
});

/** The phone tab bar (390): every nav item. */
export const BOTTOM_TABS: readonly NavItem[] = NAV_ITEMS;

/** The top bar (1440): the same items without Me, which the top bar shows as the avatar or the sign-in button. */
export const TOP_LINKS: readonly NavItem[] = NAV_ITEMS.filter((item) => item.key !== "me");

export const ASK_TILLY_KEY = "ask-tilly";

/** The top bar's Tilly item. Until the Tilly panel is in the layout it links to the Ask page; "/" is its key. */
export const ASK_TILLY = { key: ASK_TILLY_KEY, label: "Ask Tilly", path: "/ask", icon: "sparkle", shortcut: "/" } as const satisfies {
  key: string; label: string; path: string; icon: NavIconName; shortcut: string;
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
  activity: "activity",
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
