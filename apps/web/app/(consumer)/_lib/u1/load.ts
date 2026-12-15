// pu1: where the full-data screens get their data. Today: the made-up fixture, with a scenario so each
// board state can be reviewed (only when TONIGHTLY_U1=fixtures). Later: the live route, same shape.
import type { DataSource, DataSourceId, EventRecord, PlaceRecord, TrendRecord } from "@tonightly/contracts";
import { U1_REGISTRY, U1_TRENDS, nairobiAt, u1Events, u1Places } from "./fixture";

export const U1_SCENARIOS = ["ok", "stale", "error", "tiktok-paused", "trends-paused", "instagram-waiting", "ticket-paused", "quiet-tonight", "offline"] as const;
export type U1Scenario = (typeof U1_SCENARIOS)[number];

export function scenarioOf(v: unknown): U1Scenario {
  return typeof v === "string" && (U1_SCENARIOS as readonly string[]).includes(v) ? (v as U1Scenario) : "ok";
}

export type U1Data =
  | {
      status: "ready";
      registry: DataSource[];
      trends: TrendRecord[];
      lastRunAt: string | null;
      places: PlaceRecord[];
      events: EventRecord[];
      /** When the daily event run last finished. */
      runFinishedAt: string | null;
      /** Offline: when the lists were saved on this device. */
      savedAt?: string;
    }
  | { status: "error" };

const PAUSED: Record<U1Scenario, DataSourceId[]> = {
  ok: [],
  stale: [],
  error: [],
  "tiktok-paused": ["tiktok_cc"],
  "trends-paused": ["tiktok_cc", "instagram_public"],
  // Instagram waits for the owner's own login on the server (decisions 46, 51, 52): paused, not zero.
  "instagram-waiting": ["instagram_public"],
  "ticket-paused": ["ticket_seller"],
  "quiet-tonight": [],
  offline: [],
};

const MINUTE = 60_000;
const CADENCE_MS = { hourly: 60 * MINUTE, daily: 24 * 60 * MINUTE, weekly: 7 * 24 * 60 * MINUTE } as const;

export async function loadU1(scenario: U1Scenario, now: Date = new Date()): Promise<U1Data> {
  if (scenario === "error") return { status: "error" };
  const lastRunAt = new Date(now.getTime() - (scenario === "stale" ? 240 : 20) * MINUTE).toISOString();
  const registry = U1_REGISTRY.map((s) => {
    const paused = PAUSED[scenario].includes(s.id);
    return { ...s, state: paused ? ("paused" as const) : ("on" as const), lastOkAt: paused ? null : new Date(now.getTime() - Math.min(CADENCE_MS[s.cadence], 20 * MINUTE)).toISOString() };
  });
  const today = new Date(nairobiAt(now, 0, 0)).getTime();
  const events = u1Events(now).filter((e) => scenario !== "quiet-tonight" || Date.parse(e.startsAt) >= today + 29 * 60 * MINUTE);
  return {
    status: "ready",
    registry,
    trends: U1_TRENDS,
    lastRunAt,
    places: u1Places(now),
    events,
    runFinishedAt: scenario === "stale" ? nairobiAt(now, -1, 6) : nairobiAt(now, 0, 6),
    ...(scenario === "offline" ? { savedAt: new Date(now.getTime() - 48 * MINUTE).toISOString() } : {}),
  };
}
