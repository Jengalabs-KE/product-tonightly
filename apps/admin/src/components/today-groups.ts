import type { HomeCounts } from "../server/data.ts";

/**
 * The Today screen as groups. Each tile is hidden (its count is undefined) when the role may not
 * see it; a group with no visible tile is dropped, so nobody gets a heading with nothing under it.
 * A group whose visible tiles are all zero shows one calm line instead of a row of zeros.
 */
export interface TodayTile {
  href: string;
  n: number;
  label: string;
  /** Turns the tile red when n is above zero. */
  alert: boolean;
}

export interface TodayGroup {
  id: "checking" | "requests" | "running";
  title: string;
  tiles: TodayTile[];
  /** True when every visible tile is zero. */
  allZero: boolean;
  /** The calm line shown instead of the tiles when allZero. */
  calm: string;
}

interface TileSpec {
  href: string;
  n: number | undefined;
  label: string;
  alert?: boolean;
}

const CALM: Record<TodayGroup["id"], string> = {
  checking: "All clear. Nothing is waiting to be checked.",
  requests: "All clear. No takedowns, reports or appeals are open.",
  running: "All quiet. No booking needs the desk, no breaker has tripped and no pause switch is on.",
};

export function todayGroups(c: HomeCounts): TodayGroup[] {
  const specs: { id: TodayGroup["id"]; title: string; tiles: TileSpec[] }[] = [
    {
      id: "checking",
      title: "Checking and publishing",
      tiles: [
        { href: "/queue", n: c.queueUrgent, label: "Queue items starting within 48 hours", alert: true },
        { href: "/queue", n: c.queueOpen, label: "Queue items open" },
        { href: "/claims", n: c.claimsPending, label: "Venue claims waiting" },
      ],
    },
    {
      id: "requests",
      title: "Requests and reports",
      tiles: [
        { href: "/takedowns", n: c.takedownsOpen?.length, label: "Takedowns open (24-hour clock)", alert: true },
        { href: "/moderation", n: c.reportsOpen, label: "Reports to decide" },
        { href: "/moderation", n: c.appealsOpen, label: "Appeals" },
      ],
    },
    {
      id: "running",
      title: "Running the product",
      tiles: [
        { href: "/bookings", n: c.bookingsStuck, label: "Bookings needing the desk", alert: true },
        { href: "/cost", n: c.breakersTripped, label: "Cost breakers not OK today", alert: true },
        { href: "/agents", n: c.pausesActive, label: "Pause switches on" },
      ],
    },
  ];
  const groups: TodayGroup[] = [];
  for (const s of specs) {
    const tiles = s.tiles.flatMap((t) => (t.n === undefined ? [] : [{ href: t.href, n: t.n, label: t.label, alert: t.alert ?? false }]));
    if (tiles.length === 0) continue;
    groups.push({ id: s.id, title: s.title, tiles, allZero: tiles.every((t) => t.n === 0), calm: CALM[s.id] });
  }
  return groups;
}
