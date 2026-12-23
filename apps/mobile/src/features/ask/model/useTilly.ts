/**
 * Which Tilly the screens talk to.
 * - EXPO_PUBLIC_TILLY=fixture: the made-up Nairobi on the phone (tests, flow F-6, screenshots).
 * - Anything else, or not set: the live Ask route (`POST /ask`, apps/api). The app never shows made-up
 *   places unless EXPO_PUBLIC_TILLY=fixture is set on purpose.
 */
import { fetch as streamingFetch } from "expo/fetch";
import { useMemo } from "react";
import { API_URL } from "@/src/shell/config";
import type { Kv } from "@/src/shell/kv";
import { isStoreBuild } from "@/src/shell/storeBuild";
import { useSession, useShell } from "@/src/shell/Shell";
import world from "../fixture/world.json";
import { fixtureTilly, type World } from "./fixtureTilly";
import { liveTilly } from "./liveTilly";
import type { TillyPort } from "./port";

export type TillyMode = "fixture" | "live";

/** The store build is always live, even with `EXPO_PUBLIC_TILLY=fixture` set (`shell/storeBuild.ts`). */
export function tillyMode(env: string | undefined = process.env.EXPO_PUBLIC_TILLY, store: boolean = isStoreBuild()): TillyMode {
  return env === "fixture" && !store ? "fixture" : "live";
}

/** The company budget breaker, for checking its message in the fixture (EXPO_PUBLIC_TILLY_BREAKER=1). */
const FIXTURE_BREAKER = process.env.EXPO_PUBLIC_TILLY_BREAKER === "1";
/** The model provider down, for flow F-6 (EXPO_PUBLIC_TILLY_DOWN=1). */
const FIXTURE_DOWN = process.env.EXPO_PUBLIC_TILLY_DOWN === "1";

export function makeTilly(o: { mode: TillyMode; kv: Kv; who: () => string; getToken: () => Promise<string | null>; refreshToken?: (stale: string) => Promise<string | null>; deviceId: string }): TillyPort {
  if (o.mode === "live" || isStoreBuild()) return liveTilly({ baseUrl: API_URL, getToken: o.getToken, refreshToken: o.refreshToken, deviceId: o.deviceId, fetch: streamingFetch as unknown as typeof fetch, plainFetch: fetch });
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
  return useMemo(() => makeTilly({ mode: tillyMode(), kv, who: () => who, getToken: () => session.getAccessToken(),
    // The same one retry after a 401 that every other call gets (sessionClient).
    refreshToken: async (stale) => {
      // Someone else signed in since: the question is not theirs to ask.
      if (session.accountId() !== who) return null;
      session.invalidateAccess(stale);
      const fresh = await session.getAccessToken();
      return session.accountId() === who ? fresh : null;
    },
    deviceId }), [kv, session, deviceId, who]);
}
