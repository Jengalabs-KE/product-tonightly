// pu1: where the full-data screens get their data. Today: the made-up fixture, with a scenario so each
// board state can be reviewed (only when TONIGHTLY_U1=fixtures). Later: the live route, same shape.
import type { DataSource, DataSourceId, TrendRecord } from "@tonightly/contracts";
import { U1_REGISTRY, U1_TRENDS } from "./fixture";

export const U1_SCENARIOS = ["ok", "stale", "error", "tiktok-paused", "trends-paused", "instagram-waiting"] as const;
export type U1Scenario = (typeof U1_SCENARIOS)[number];

export function scenarioOf(v: unknown): U1Scenario {
  return typeof v === "string" && (U1_SCENARIOS as readonly string[]).includes(v) ? (v as U1Scenario) : "ok";
}

export type U1Data =
  | { status: "ready"; registry: DataSource[]; trends: TrendRecord[]; lastRunAt: string | null }
  | { status: "error" };

const PAUSED: Record<U1Scenario, DataSourceId[]> = {
  ok: [],
  stale: [],
  error: [],
  "tiktok-paused": ["tiktok_cc"],
  "trends-paused": ["tiktok_cc", "instagram_public"],
  // Instagram waits for the owner's own login on the server (decisions 46, 51, 52): paused, not zero.
  "instagram-waiting": ["instagram_public"],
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
  return { status: "ready", registry, trends: U1_TRENDS, lastRunAt };
}
