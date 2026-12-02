/**
 * Which Tilly the screens talk to.
 * - EXPO_PUBLIC_TILLY=fixture: the made-up Nairobi on the phone (tests, flow F-6, screenshots).
 * - EXPO_PUBLIC_TILLY=live, or not set: the real Ask routes of apps/api (B28). Never the made-up
 *   Tilly by accident: without a network or a running API the screen shows its offline or error state.
 */
import { fetch as streamingFetch } from "expo/fetch";
import { useMemo } from "react";
import { API_URL } from "@/src/shell/config";
import type { Kv } from "@/src/shell/kv";
import { useSession, useShell } from "@/src/shell/Shell";
import world from "../fixture/world.json";
import { fixtureTilly, type World } from "./fixtureTilly";
import { liveTilly } from "./liveTilly";
import type { TillyPort } from "./port";

export type TillyMode = "fixture" | "live";

export function tillyMode(env: string | undefined = process.env.EXPO_PUBLIC_TILLY): TillyMode {
  // Made-up places are shown only when asked for on purpose (tests, flow F-6, screenshots).
  return env === "fixture" ? "fixture" : "live";
}

/** The company budget breaker, for checking its message in the fixture (EXPO_PUBLIC_TILLY_BREAKER=1). */
const FIXTURE_BREAKER = process.env.EXPO_PUBLIC_TILLY_BREAKER === "1";
/** The model provider down, for flow F-6 (EXPO_PUBLIC_TILLY_DOWN=1). */
const FIXTURE_DOWN = process.env.EXPO_PUBLIC_TILLY_DOWN === "1";

export function makeTilly(o: { mode: TillyMode; kv: Kv; who: () => string; getToken: () => Promise<string | null>; deviceId: string }): TillyPort {
  if (o.mode === "live") return liveTilly({ baseUrl: API_URL, getToken: o.getToken, deviceId: o.deviceId, fetch: streamingFetch as unknown as typeof fetch });
  // EXPO_PUBLIC_TILLY_FAST=1 drops the pauses that make the stream visible (unit tests).
  const fast = process.env.EXPO_PUBLIC_TILLY_FAST === "1";
  return fixtureTilly({ world: world as unknown as World, kv: o.kv, who: o.who, breaker: FIXTURE_BREAKER, down: FIXTURE_DOWN, delays: fast ? { ours: 0, web: 0 } : undefined });
}

/** The account the caps count for; "device" when signed out. */
export function useWho(): string {
  const s = useSession();
  return s.status === "signedIn" ? s.user.id : "device";
}

export function useTilly(): TillyPort {
  const { kv, session, deviceId } = useShell();
  const who = useWho();
  // A new account gets its own Tilly (and its own caps and conversation).
  return useMemo(() => makeTilly({ mode: tillyMode(), kv, who: () => who, getToken: () => session.getAccessToken(), deviceId }), [kv, session, deviceId, who]);
}
